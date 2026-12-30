// src/components/pickup/pickupAudioEngine.ts
// PickUp 新壳音频引擎（双 deck + 双 GainNode 交叉淡化切歌）：
// - 两个隐藏 <audio>：data-pickup-audio 标记跟着「活跃 deck」走——活跃 deck 恒为 "main"（兼容外部读取活跃音频元素），
//   standby deck 为 "deck-b"（交换 activeDeck 时同步改写属性，见 syncDeckAttributes）；两个 deck 都只加载同源 /api/pickup/stream?ticket=...；
// - 不触碰 Folia 的 audioSrc / currentSong / playQueue，彻底避免 Folia usePlaybackAudioBridge 与 handleNextTrack 抢播；
// - 唯一真实时钟 = 当前活跃 deck 的 currentTime：通过专属 MotionValue（pickupLyricTime / pickupPlayTime）供 classic 逐词扫光读取；
//   歌词/进度/onTimeUpdate/onEnded 全部只跟 active deck（pickupBridge.ts 读 engine.lyricTime）；
// - WebAudio 链路：每个 deck 各自 MediaElementSource -> 各自 GainNode -> destination，且各自接 AnalyserNode（仅分析不分流）；
//   注意 createMediaElementSource 对同一个 <audio> 只能调用一次（在 ensureGraph 内懒建、每个 deck 仅建一次）；
// - 切歌：standby deck 预载（preloadOnStandby，不发声）→ canplay 后 crossfadeToStandby(ms) 线性斜坡交叉淡化 → 交换 activeDeck；
// - 与 React store 同步：仅通过回调通知（由 pickupStore 注册），自身不 import store，避免循环依赖。

import { motionValue, type MotionValue } from 'framer-motion';
import type { AudioBandSignals } from '../../stores/motionSignals';

export interface PickupAudioEventHandlers {
    onPlayStateChange?: (isPlaying: boolean) => void;
    onTimeUpdate?: (positionSec: number, durationSec: number) => void;
    onLoadedMetadata?: (durationSec: number) => void;
    onEnded?: () => void;
    onError?: (code: number, message: string) => void;
}

export type DeckId = 'a' | 'b';

interface DeckRuntime {
    id: DeckId;
    el: HTMLAudioElement;
    sourceNode: MediaElementAudioSourceNode | null;
    gainNode: GainNode | null;
    /** 该 deck 是否已创建过 MediaElementAudioSourceNode（createMediaElementSource 只能调一次） */
    sourceBound: boolean;
    /** 该 deck 是否被期望播放（canplay 时自动 tryPlay 用） */
    expectPlay: boolean;
}

class PickupAudioEngine {
    /** deck A 物理元素（兼容属性）。注意：业务代码请改用 hasSource()/isPaused()/isEnded()/getCurrentTime() 读「当前活跃 deck」。 */
    readonly el: HTMLAudioElement;
    readonly lyricTime: MotionValue<number> = motionValue(0);
    readonly playTime: MotionValue<number> = motionValue(0);
    readonly audioPower: MotionValue<number> = motionValue(0);
    readonly audioBands: AudioBandSignals = {
        bass: motionValue(0),
        lowMid: motionValue(0),
        mid: motionValue(0),
        vocal: motionValue(0),
        treble: motionValue(0),
        spectrum: motionValue(new Uint8Array(0)),
    };

    private ctx: AudioContext | null = null;
    private analyser: AnalyserNode | null = null;
    private freqData: Uint8Array<ArrayBuffer> | null = null;
    private decks: Record<DeckId, DeckRuntime>;
    private activeDeck: DeckId = 'a';
    /** 交叉淡化进行中（期间拒绝新的 standby 操作，避免两段斜坡叠加） */
    private crossfading = false;
    /** 交叉淡化代次：abortCrossfade / 新一次 crossfade 递增，旧的 finish/play 回调据此作废 */
    private crossfadeGen = 0;
    private playRequest = 0;
    /** 交叉淡化定时器（WebAudio 斜坡结束）与无 WebAudio 退化阶梯定时器 */
    private crossfadeTimer = 0;
    private fallbackFadeTimer = 0;
    /** preload 代次与当前等待中的 preload（取消旧 preload 时只结束它自己的 Promise，不误摘新 preload 的监听） */
    private preloadGen = 0;
    private pendingPreload: { gen: number; cleanup: (() => void) | null } | null = null;
    /** 当前进行中的交叉淡化完成回调（resolve(true)=已交接；resolve(false)=被取消/失败） */
    private crossfadeDone: ((ok: boolean) => void) | null = null;

    private handlers: PickupAudioEventHandlers = {};
    private rafId = 0;
    private lastStoreSyncAt = 0;
    private disposed = false;
    /** 歌词时间轴偏移（秒）：正数 = 歌词更晚出现（lyricTime = 音频时钟 - offsetSec）。 */
    private lyricOffsetSec = 0;
    /** 上一次 onTimeUpdate 上报的位置（仅用于判断是否需要上报，不参与时钟计算） */
    private handlersLastPos = -1;

    constructor() {
        const a = this.createDeckEl();
        const b = this.createDeckEl();
        document.body.appendChild(a);
        document.body.appendChild(b);
        this.el = a;
        this.decks = {
            a: { id: 'a', el: a, sourceNode: null, gainNode: null, sourceBound: false, expectPlay: false },
            b: { id: 'b', el: b, sourceNode: null, gainNode: null, sourceBound: false, expectPlay: false },
        };
        // 关键：data-pickup-audio 标记跟着「活跃 deck」走——活跃 deck 恒为 "main"（兼容外部读取活跃音频元素），
        // standby deck 为 "deck-b"。交换 activeDeck 时同步改写属性（见 syncDeckAttributes）。
        this.syncDeckAttributes();
        this.bindDomEvents('a');
        this.bindDomEvents('b');
        this.startLoop();
    }

    /** 把 data-pickup-audio 属性同步到当前活跃/备用 deck（active → "main"，standby → "deck-b"）。 */
    private syncDeckAttributes(): void {
        const act = this.decks[this.activeDeck];
        const stb = this.decks[this.activeDeck === 'a' ? 'b' : 'a'];
        act.el.setAttribute('data-pickup-audio', 'main');
        stb.el.setAttribute('data-pickup-audio', 'deck-b');
    }

    private createDeckEl(): HTMLAudioElement {
        const el = document.createElement('audio');
        el.setAttribute('data-pickup-audio', 'main');
        el.setAttribute('preload', 'auto');
        el.crossOrigin = 'anonymous';
        el.style.display = 'none';
        el.setAttribute('aria-hidden', 'true');
        return el;
    }

    setHandlers(handlers: PickupAudioEventHandlers): void {
        this.handlers = handlers;
    }

    /** 首次用户手势内初始化 WebAudio（Chrome 自动播放策略要求）。两个 deck 各建一次 source + gain + analyser 连接。 */
    ensureGraph(): void {
        try {
            if (!this.ctx) {
                const host: { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext } = window;
                const Ctx = host.AudioContext ?? host.webkitAudioContext;
                if (!Ctx) return;
                this.ctx = new Ctx();
                this.analyser = this.ctx.createAnalyser();
                this.analyser.fftSize = 256;
                this.analyser.smoothingTimeConstant = 0.78;
                this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
                // 两个 deck 各自建 source + gain（createMediaElementSource 每个 <audio> 只能调用一次，用 sourceBound 守卫）
                for (const id of ['a', 'b'] as DeckId[]) {
                    const d = this.decks[id];
                    if (!d.sourceBound) {
                        d.sourceNode = this.ctx.createMediaElementSource(d.el);
                        d.gainNode = this.ctx.createGain();
                        d.sourceBound = true;
                        // 链路：audio -> gain -> destination（主声音通路） & audio -> analyser（仅分析不分流）
                        d.sourceNode.connect(d.gainNode);
                        d.sourceNode.connect(this.analyser);
                        d.gainNode.connect(this.ctx.destination);
                    }
                }
                this.syncVolume();
            }
            if (this.ctx.state === 'suspended') {
                void this.ctx.resume().catch(() => {});
            }
        } catch {
            // WebAudio 不可用时退化为原生 <audio> 直接播放，不阻断出声
        }
    }

    volume01 = 0.72;

    /** 把主音量应用到两个 deck：active deck = volume，standby deck 静音（0），避免预载出声。
     *  注意：<audio> 一旦接入 MediaElementSource，el.volume 会乘在信号进入 WebAudio 之前 →
     *  有 GainNode 时 el.volume 恒为 1（交给 gain 控制），无 WebAudio 时才用 el.volume 表达主/备。 */
    syncVolume(): void {
        const v = Math.max(0, Math.min(1, this.volume01));
        for (const id of ['a', 'b'] as DeckId[]) {
            const d = this.decks[id];
            const target = id === this.activeDeck ? v : 0;
            if (d.gainNode && this.ctx) {
                try { d.gainNode.gain.cancelScheduledValues(this.ctx.currentTime); } catch { /* ignore */ }
                try { d.gainNode.gain.setValueAtTime(target, this.ctx.currentTime); } catch { /* ignore */ }
                try {
                    d.el.volume = 1;
                    d.el.muted = false;
                } catch { /* ignore */ }
            } else {
                try {
                    d.el.volume = target;
                    d.el.muted = target === 0;
                } catch { /* ignore */ }
            }
        }
    }

    setVolumePercent(percent: number): void {
        this.volume01 = Math.max(0, Math.min(100, percent)) / 100;
        this.syncVolume();
    }

    setLoop(loop: boolean): void {
        // loop 只作用于当前活跃 deck（standby 预载的下一首不应继承单曲循环）
        this.active().el.loop = loop;
    }

    /** 当前活跃 deck 的运行时。 */
    private active(): DeckRuntime {
        return this.decks[this.activeDeck];
    }

    private standby(): DeckRuntime {
        return this.decks[this.activeDeck === 'a' ? 'b' : 'a'];
    }

    getActiveDeckId(): DeckId {
        return this.activeDeck;
    }

    getActiveDeck(): HTMLAudioElement {
        return this.active().el;
    }

    /** 当前活跃 deck 是否已加载音源（替代旧 store 里直接读 engine.el.getAttribute('src')）。 */
    hasSource(): boolean {
        const el = this.active().el;
        return Boolean(el.getAttribute('src') || el.currentSrc);
    }

    isPaused(): boolean {
        return this.active().el.paused;
    }

    isEnded(): boolean {
        return this.active().el.ended;
    }

    isCrossfading(): boolean {
        return this.crossfading;
    }

    getCurrentTime(): number {
        const t = this.active().el.currentTime;
        return Number.isFinite(t) ? t : 0;
    }

    /** 设置歌词偏移（毫秒）：只平移歌词时钟 lyricTime，绝不改音频时钟/进度条/seek 范围。 */
    setLyricOffsetMs(ms: number): void {
        this.lyricOffsetSec = Number.isFinite(ms) ? ms / 1000 : 0;
        // 暂停时 RAF 不刷新 lyricTime，立即同步一次保证暂停调节也实时生效
        this.lyricTime.set(this.getLyricTime());
    }

    /** 当前已平移的歌词时钟秒数（逐词高亮与逐句命中共用同一时钟）。 */
    getLyricTime(): number {
        return this.getCurrentTime() - this.lyricOffsetSec;
    }

    /** 点击原始歌词行时间戳 S 时，换算回应跳转的音频时钟秒数（使 lyricTime = S）。 */
    audioSeekTargetForLyricTime(lyricTimeSec: number): number {
        return lyricTimeSec + this.lyricOffsetSec;
    }

    getDuration(): number {
        const d = this.active().el.duration;
        return Number.isFinite(d) && d > 0 ? d : 0;
    }

    get readyState(): number {
        return this.active().el.readyState;
    }

    /** 首次起播 / 回退 / 同曲换音质：直接把 URL 加载到当前活跃 deck 并播放（不走过渡）。 */
    loadSource(url: string, autoplay: boolean): void {
        if (!url) return;
        const d = this.active();
        this.playRequest++;
        d.expectPlay = autoplay;
        this.lyricTime.set(0);
        this.playTime.set(0);
        if (d.el.getAttribute('src') !== url) {
            d.el.src = url;
            d.el.load();
        }
        if (autoplay) {
            this.ensureGraph();
            void this.tryPlay();
        } else {
            d.el.pause();
        }
    }

    async tryPlay(): Promise<boolean> {
        const request = ++this.playRequest;
        const d = this.active();
        d.expectPlay = true;
        this.ensureGraph();
        try {
            await d.el.play();
            return true;
        } catch {
            if (d !== this.active() || request !== this.playRequest) return false;
            if (d.el.paused) {
                this.handlers.onPlayStateChange?.(false);
            }
            return false;
        }
    }

    pause(): void {
        // 交叉淡化进行中按暂停：先打断淡化（standby 停掉、旧 deck 恢复主音量），再暂停旧 deck，避免新曲继续出声
        if (this.crossfading) this.abortCrossfade();
        this.playRequest++;
        this.active().expectPlay = false;
        this.active().el.pause();
        this.handlers.onPlayStateChange?.(false);
    }

    stopAndClear(): void {
        this.playRequest++;
        for (const id of ['a', 'b'] as DeckId[]) {
            const d = this.decks[id];
            d.expectPlay = false;
            try {
                d.el.pause();
                d.el.removeAttribute('src');
                d.el.load();
            } catch { /* ignore */ }
        }
        this.cancelPreloadListeners();
        this.crossfadeGen++;
        this.clearCrossfadeTimer();
        if (this.fallbackFadeTimer) { window.clearInterval(this.fallbackFadeTimer); this.fallbackFadeTimer = 0; }
        this.crossfading = false;
        const cb = this.crossfadeDone;
        this.crossfadeDone = null;
        cb?.(false);
        this.lyricTime.set(0);
        this.playTime.set(0);
        this.audioPower.set(0);
        this.resetBands();
    }

    seek(sec: number): void {
        const d = this.active();
        if (!d.el.src) return;
        const dur = this.getDuration();
        const target = Math.max(0, Math.min(dur > 0 ? dur : sec, sec));
        try {
            d.el.currentTime = target;
        } catch { /* ignore */ }
        this.playTime.set(target);
        this.lyricTime.set(this.getLyricTime());
        this.handlers.onTimeUpdate?.(target, dur);
    }

    /* ---------------- 双 deck 预载与交叉淡化 ---------------- */

    /** 当前 standby deck 已写入的 src（未预载/已取消返回空串）。 */
    peekStandbySrc(): string {
        return this.standby().el.getAttribute('src') || '';
    }

    /**
     * 把 URL 写到 standby deck 预载（不播放、不发声），等到 canplay（或 loadeddata 兜底）后 resolve。
     * 每次调用递增 gen：旧调用的监听器/超时全部作废（连点时旧 preload 不会把新 preload 的监听摘掉，也不会被旧 error 误判）。
     */
    preloadOnStandby(url: string, matchPlayback = false): Promise<{ ok: boolean }> {
        return new Promise((resolve) => {
            if (!url) { resolve({ ok: false }); return; }
            const d = this.standby();
            const gen = ++this.preloadGen;
            this.cancelPreloadListeners();
            this.pendingPreload = { gen, cleanup: null };
            let settled = false;
            let timer = 0;
            const cleanup = () => {
                window.clearTimeout(timer);
                d.el.removeEventListener('seeked', onReady);
                d.el.removeEventListener('canplay', onReady);
                d.el.removeEventListener('loadeddata', onReady);
                d.el.removeEventListener('error', onErr);
            };
            const done = (ok: boolean) => {
                if (settled) return;
                settled = true;
                cleanup();
                if (this.preloadGen === gen) this.pendingPreload = null;
                resolve({ ok });
            };
            // 同曲换档必须验证当前播放位置的数据也可用，开头可播不代表目标分段可播。
            let alignAttempts = 0;
            const onReady = () => {
                if (this.preloadGen !== gen || settled || d.el.seeking || d.el.readyState < 2) return;
                if (matchPlayback) {
                    const target = this.getCurrentTime();
                    const tolerance = this.isPaused() ? 0.025 : 0.25;
                    if (Math.abs(d.el.currentTime - target) > tolerance) {
                        if (++alignAttempts > 3) { done(false); return; }
                        try { d.el.currentTime = target; } catch { done(false); }
                        return;
                    }
                }
                done(true);
            };
            const onErr = () => { if (this.preloadGen === gen) { d.expectPlay = false; done(false); } };
            // 预载超时（18s）：与后端取流 28s 超时错开，超时即取消 standby，旧曲继续播
            timer = window.setTimeout(() => { if (this.preloadGen === gen) { d.expectPlay = false; done(false); } }, 18000);
            this.pendingPreload = { gen, cleanup: () => { if (!settled) { settled = true; cleanup(); resolve({ ok: false }); } } };
            d.expectPlay = false;
            d.el.addEventListener('seeked', onReady);
            d.el.addEventListener('canplay', onReady);
            d.el.addEventListener('loadeddata', onReady);
            d.el.addEventListener('error', onErr);
            try {
                if (d.el.getAttribute('src') !== url) {
                    d.el.src = url;
                    d.el.load();
                } else if (d.el.readyState >= 2) {
                    onReady();
                } else {
                    d.el.load();
                }
            } catch {
                done(false);
            }
        });
    }

    /** 结束上一个 preload 的等待（旧 token 回来时调用：不让旧 preload 的 Promise 悬空，也不摘掉新 preload 的监听）。 */
    private cancelPreloadListeners(): void {
        const p = this.pendingPreload;
        this.pendingPreload = null;
        if (p && p.cleanup) p.cleanup();
    }

    /**
     * 交叉淡化到已预载的 standby deck：standby.play() 成功 → 两个 GainNode 线性斜坡（active 1→0，standby 0→1），
     * ms 后暂停 active deck、交换 activeDeck，并把主音量重新落到新的 active deck。
     * 返回的 Promise 在「淡化完成并完成 deck 交换」后 resolve(true)；若 standby 未就绪/play() 被拒/
     * 淡化途中被 abortCrossfade() 或新的 crossfade 抢占，则 resolve(false)（旧 deck 已恢复主音量继续播放）。
     */
    crossfadeToStandby(ms = 300, matchPlayback = false): Promise<boolean> {
        if (this.crossfading) return Promise.resolve(false);
        const from = this.active();
        const to = this.standby();
        if (!to.el.getAttribute('src')) return Promise.resolve(false);
        // 同曲换音质只在新流可用后交接。等待加载期间用户仍可改变进度。
        const keepPaused = matchPlayback && from.el.paused;
        if (matchPlayback && (to.el.seeking || to.el.readyState < 2 || to.el.error)) return Promise.resolve(false);
        const gen = ++this.crossfadeGen;
        this.crossfading = true;
        this.ensureGraph();
        return new Promise<boolean>((resolve) => {
            const settle = (ok: boolean) => {
                const cb = this.crossfadeDone;
                this.crossfadeDone = null;
                cb?.(ok);
            };
            this.crossfadeDone = (ok: boolean) => resolve(ok);
            const v = Math.max(0, Math.min(1, this.volume01));
            // 先把 standby 的增益置 0（避免 play() 瞬间以满音量出声），再尝试播放
            if (to.gainNode && this.ctx) {
                try { to.gainNode.gain.cancelScheduledValues(this.ctx.currentTime); } catch { /* ignore */ }
                try { to.gainNode.gain.setValueAtTime(0, this.ctx.currentTime); } catch { /* ignore */ }
                // 有 GainNode 时 el.volume 必须为 1，否则 0 × gain 永远无声
                try { to.el.volume = 1; to.el.muted = false; } catch { /* ignore */ }
            } else {
                try { to.el.volume = 0; to.el.muted = false; } catch { /* ignore */ }
            }
            to.expectPlay = !keepPaused;
            const durationMs = Math.max(0, Math.min(1000, Number.isFinite(ms) ? ms : 300));
            const finish = () => {
                if (this.crossfadeGen !== gen) return;
                if (to.el.error || (matchPlayback && Math.abs(to.el.currentTime - from.el.currentTime) > 0.5)) {
                    this.abortCrossfade();
                    return;
                }
                this.clearCrossfadeTimer();
                // 旧 deck 暂停并清空，避免后台继续出声/占用解码器
                try {
                    from.expectPlay = false;
                    from.el.pause();
                    from.el.removeAttribute('src');
                    from.el.load();
                } catch { /* ignore */ }
                from.el.loop = false;
                // 交换活跃 deck（data-pickup-audio 标记随之改写：新活跃 = "main"，旧活跃清空后变 "deck-b"）
                this.activeDeck = to.id;
                this.crossfading = false;
                this.syncDeckAttributes();
                // 主音量落到新 active deck（standby 归 0）；loop 由上层 commit 后 setLoop 设置
                this.syncVolume();
                // 时钟立即切到新 active deck（提交时刻 = 交叉点后 ms）
                const t = this.getCurrentTime();
                this.playTime.set(t);
                this.lyricTime.set(this.getLyricTime());
                settle(true);
            };
            if (keepPaused) {
                finish();
                return;
            }
            to.el.play().then(() => {
                // play() 等待期间被 abort / 抢占（gen 已变）：本次淡化作废
                if (this.crossfadeGen !== gen) return;
                if (this.ctx && from.gainNode && to.gainNode && durationMs > 0) {
                    try {
                        const now = this.ctx.currentTime;
                        const end = now + durationMs / 1000;
                        // 线性斜坡最稳：active 1→0，standby 0→1
                        from.gainNode.gain.cancelScheduledValues(now);
                        from.gainNode.gain.setValueAtTime(v, now);
                        from.gainNode.gain.linearRampToValueAtTime(0, end);
                        to.gainNode.gain.cancelScheduledValues(now);
                        to.gainNode.gain.setValueAtTime(0, now);
                        to.gainNode.gain.linearRampToValueAtTime(v, end);
                    } catch {
                        // 斜坡调度失败时退化为立刻切换（仍保证不双声）
                    }
                    this.crossfadeTimer = window.setTimeout(finish, durationMs + 20);
                } else if (durationMs > 0 && !this.ctx) {
                    // 无 WebAudio 退化：用 el.volume 阶梯近似
                    try { from.el.volume = v; to.el.volume = 0; } catch { /* ignore */ }
                    const steps = 6;
                    let i = 0;
                    this.fallbackFadeTimer = window.setInterval(() => {
                        if (this.crossfadeGen !== gen) { window.clearInterval(this.fallbackFadeTimer); this.fallbackFadeTimer = 0; return; }
                        i++;
                        const k = i / steps;
                        try { from.el.volume = Math.max(0, v * (1 - k)); to.el.volume = Math.min(v, v * k); } catch { /* ignore */ }
                        if (i >= steps) {
                            window.clearInterval(this.fallbackFadeTimer);
                            this.fallbackFadeTimer = 0;
                            finish();
                        }
                    }, Math.max(16, durationMs / steps));
                } else {
                    finish();
                }
            }).catch(() => {
                if (this.crossfadeGen !== gen) return;
                to.expectPlay = false;
                this.crossfading = false;
                // 恢复 active 的主音量（上面只动了 standby）
                this.syncVolume();
                settle(false);
            });
        });
    }

    /**
     * 打断进行中的交叉淡化（连点/取消/暂停时调用）：把 standby 停掉、增益归零，把旧 active deck 的增益恢复为主音量，
     * 旧声继续播（不中断）；淡化 Promise 以 false 结束（gen 变化使其后续 finish 作废）。
     */
    abortCrossfade(): void {
        if (!this.crossfading) return;
        this.crossfadeGen++;
        this.clearCrossfadeTimer();
        if (this.fallbackFadeTimer) { window.clearInterval(this.fallbackFadeTimer); this.fallbackFadeTimer = 0; }
        const to = this.standby();
        to.expectPlay = false;
        try { to.el.pause(); } catch { /* ignore */ }
        try { to.el.removeAttribute('src'); to.el.load(); } catch { /* ignore */ }
        this.crossfading = false;
        this.syncVolume();
        const cb = this.crossfadeDone;
        this.crossfadeDone = null;
        cb?.(false);
    }

    /** 立即取消 standby（快速连点/取消失败）：清 standby deck 的 src 并 load()，不影响 active deck。 */
    cancelStandby(): void {
        this.cancelPreloadListeners();
        if (this.crossfading) {
            // 淡化进行中取消：打断淡化并恢复旧 deck 主音量，旧声不断
            this.abortCrossfade();
            return;
        }
        const d = this.standby();
        d.expectPlay = false;
        try {
            d.el.pause();
            d.el.removeAttribute('src');
            d.el.load();
        } catch { /* ignore */ }
    }

    private clearCrossfadeTimer(): void {
        if (this.crossfadeTimer) {
            window.clearTimeout(this.crossfadeTimer);
            this.crossfadeTimer = 0;
        }
    }

    private bindDomEvents(id: DeckId): void {
        const d = this.decks[id];
        const isActive = () => this.activeDeck === id;
        d.el.addEventListener('play', () => {
            if (isActive()) this.handlers.onPlayStateChange?.(true);
        });
        d.el.addEventListener('playing', () => {
            if (isActive()) this.handlers.onPlayStateChange?.(true);
        });
        d.el.addEventListener('pause', () => {
            if (!isActive()) return;
            if (!d.expectPlay || d.el.ended) {
                this.handlers.onPlayStateChange?.(false);
            }
        });
        d.el.addEventListener('loadedmetadata', () => {
            if (!isActive()) return;
            const dur = this.getDuration();
            if (dur > 0) this.handlers.onLoadedMetadata?.(dur);
            const t = this.getCurrentTime();
            this.playTime.set(t);
            this.lyricTime.set(this.getLyricTime());
        });
        d.el.addEventListener('canplay', () => {
            if (isActive() && d.expectPlay && d.el.paused) {
                void this.tryPlay();
            }
        });
        d.el.addEventListener('seeked', () => {
            if (!isActive()) return;
            const t = this.getCurrentTime();
            this.playTime.set(t);
            this.lyricTime.set(this.getLyricTime());
        });
        d.el.addEventListener('ended', () => {
            if (!isActive()) return;
            if (!d.el.loop) {
                d.expectPlay = false;
                this.handlers.onPlayStateChange?.(false);
                this.handlers.onEnded?.();
            }
        });
        d.el.addEventListener('error', () => {
            if (!isActive()) return;
            const code = d.el.error?.code || 0;
            if (code === 0 && !d.el.getAttribute('src')) return;
            d.expectPlay = false;
            this.handlers.onPlayStateChange?.(false);
            this.handlers.onError?.(code, d.el.error?.message || '');
        });
    }

    private resetBands(): void {
        this.audioBands.bass.set(0);
        this.audioBands.lowMid.set(0);
        this.audioBands.mid.set(0);
        this.audioBands.vocal.set(0);
        this.audioBands.treble.set(0);
        this.audioBands.spectrum.set(new Uint8Array(new ArrayBuffer(0)));
    }

    private startLoop(): void {
        const tick = (now: number) => {
            if (this.disposed) return;
            const act = this.active();
            const playing = !act.el.paused && !act.el.ended && Boolean(act.el.currentSrc || act.el.src);
            if (playing) {
                const t = this.getCurrentTime();
                this.playTime.set(t);
                this.lyricTime.set(this.getLyricTime());
            }
            const bins = this.freqData;
            if (playing && this.analyser && bins) {
                this.analyser.getByteFrequencyData(bins);
                this.audioBands.spectrum.set(bins);
                const avg = (from: number, to: number): number => {
                    let sum = 0;
                    const a = Math.max(0, from);
                    const b = Math.min(bins.length, to);
                    for (let i = a; i < b; i++) sum += bins[i];
                    return b > a ? sum / (b - a) / 255 : 0;
                };
                const bass = avg(0, 4);
                const lowMid = avg(4, 10);
                const mid = avg(10, 24);
                const vocal = avg(14, 48);
                const treble = avg(48, 100);
                this.audioPower.set(Math.min(1, (bass + lowMid + mid) * 0.45));
                this.audioBands.bass.set(bass);
                this.audioBands.lowMid.set(lowMid);
                this.audioBands.mid.set(mid);
                this.audioBands.vocal.set(vocal);
                this.audioBands.treble.set(treble);
            } else {
                this.audioPower.set(0);
                this.resetBands();
            }
            if (now - this.lastStoreSyncAt >= 200 || !playing) {
                this.lastStoreSyncAt = now;
                const dur = this.getDuration();
                if (act.el.src && (playing || Math.abs(this.getCurrentTime() - this.handlersLastPos) > 0.05)) {
                    this.handlersLastPos = this.getCurrentTime();
                    this.handlers.onTimeUpdate?.(this.handlersLastPos, dur);
                }
            }
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }
}

let instance: PickupAudioEngine | null = null;

export const getPickupAudioEngine = (): PickupAudioEngine => {
    if (!instance) instance = new PickupAudioEngine();
    return instance;
};
