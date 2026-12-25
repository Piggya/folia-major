// src/components/pickup/pickupAudioEngine.ts
// PickUp 新壳专用真实音频引擎（独立于 Folia 原双 deck <audio>）：
// - 单一隐藏 <audio data-pickup-audio="main" crossorigin="anonymous">，src 只来自后端同源 /api/pickup/stream?ticket=...；
// - 不触碰 Folia 的 audioSrc / currentSong / playQueue，彻底避免 Folia usePlaybackAudioBridge 与 handleNextTrack 抢播；
// - 唯一真实时钟 = 该 <audio>.currentTime：通过专属 MotionValue（pickupLyricTime / pickupPlayTime）供 classic 逐词扫光读取，
//   避免 Folia usePlaybackVisualizerBridge 的呼吸节律覆盖 audioPower / audioBands；
// - WebAudio 链路：MediaElementSource -> AnalyserNode -> GainNode -> AudioContext.destination（保证接入频谱分析后扬声器正常出声）；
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

class PickupAudioEngine {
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
    private sourceNode: MediaElementAudioSourceNode | null = null;
    private gainNode: GainNode | null = null;

    private handlers: PickupAudioEventHandlers = {};
    private rafId = 0;
    private lastStoreSyncAt = 0;
    private expectPlay = false;
    private disposed = false;
    /** 歌词时间轴偏移（秒）：正数 = 歌词更晚出现（lyricTime = 音频时钟 - offsetSec）。 */
    private lyricOffsetSec = 0;

    constructor() {
        this.el = document.createElement('audio');
        this.el.setAttribute('data-pickup-audio', 'main');
        this.el.setAttribute('preload', 'auto');
        this.el.crossOrigin = 'anonymous';
        this.el.style.display = 'none';
        this.el.setAttribute('aria-hidden', 'true');
        document.body.appendChild(this.el);
        this.bindDomEvents();
        this.startLoop();
    }

    setHandlers(handlers: PickupAudioEventHandlers): void {
        this.handlers = handlers;
    }

    /** 首次用户手势内初始化 WebAudio（Chrome 自动播放策略要求）。 */
    ensureGraph(): void {
        try {
            if (!this.ctx) {
                const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                if (!Ctx) return;
                this.ctx = new Ctx();
                this.analyser = this.ctx.createAnalyser();
                this.analyser.fftSize = 256;
                this.analyser.smoothingTimeConstant = 0.78;
                this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
                this.sourceNode = this.ctx.createMediaElementSource(this.el);
                this.gainNode = this.ctx.createGain();
                // 链路：audio -> analyser（仅分析不分流） & audio -> gain -> destination（主声音通路）
                this.sourceNode.connect(this.gainNode);
                this.sourceNode.connect(this.analyser);
                this.gainNode.connect(this.ctx.destination);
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

    syncVolume(): void {
        const v = Math.max(0, Math.min(1, this.volume01));
        this.el.volume = v;
        this.el.muted = v === 0;
    }

    setVolumePercent(percent: number): void {
        this.volume01 = Math.max(0, Math.min(100, percent)) / 100;
        this.syncVolume();
    }

    setLoop(loop: boolean): void {
        this.el.loop = loop;
    }

    getCurrentTime(): number {
        return Number.isFinite(this.el.currentTime) ? this.el.currentTime : 0;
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
        return Number.isFinite(this.el.duration) && this.el.duration > 0 ? this.el.duration : 0;
    }

    get readyState(): number {
        return this.el.readyState;
    }

    loadSource(url: string, autoplay: boolean): void {
        if (!url) return;
        this.expectPlay = autoplay;
        this.lyricTime.set(0);
        this.playTime.set(0);
        if (this.el.getAttribute('src') !== url) {
            this.el.src = url;
            this.el.load();
        }
        if (autoplay) {
            this.ensureGraph();
            void this.tryPlay();
        } else {
            this.el.pause();
        }
    }

    async tryPlay(): Promise<boolean> {
        this.expectPlay = true;
        this.ensureGraph();
        try {
            await this.el.play();
            return true;
        } catch {
            if (this.el.paused) {
                this.handlers.onPlayStateChange?.(false);
            }
            return false;
        }
    }

    pause(): void {
        this.expectPlay = false;
        this.el.pause();
        this.handlers.onPlayStateChange?.(false);
    }

    stopAndClear(): void {
        this.expectPlay = false;
        try {
            this.el.pause();
            this.el.removeAttribute('src');
            this.el.load();
        } catch { /* ignore */ }
        this.lyricTime.set(0);
        this.playTime.set(0);
        this.audioPower.set(0);
        this.resetBands();
    }

    seek(sec: number): void {
        if (!this.el.src) return;
        const dur = this.getDuration();
        const target = Math.max(0, Math.min(dur > 0 ? dur : sec, sec));
        try {
            this.el.currentTime = target;
        } catch { /* ignore */ }
        this.playTime.set(target);
        this.lyricTime.set(this.getLyricTime());
        this.handlers.onTimeUpdate?.(target, dur);
    }

    private bindDomEvents(): void {
        this.el.addEventListener('play', () => {
            this.handlers.onPlayStateChange?.(true);
        });
        this.el.addEventListener('playing', () => {
            this.handlers.onPlayStateChange?.(true);
        });
        this.el.addEventListener('pause', () => {
            if (!this.expectPlay || this.el.ended) {
                this.handlers.onPlayStateChange?.(false);
            }
        });
        this.el.addEventListener('loadedmetadata', () => {
            const dur = this.getDuration();
            if (dur > 0) this.handlers.onLoadedMetadata?.(dur);
            const t = this.getCurrentTime();
            this.playTime.set(t);
            this.lyricTime.set(this.getLyricTime());
        });
        this.el.addEventListener('canplay', () => {
            if (this.expectPlay && this.el.paused) {
                void this.tryPlay();
            }
        });
        this.el.addEventListener('seeked', () => {
            const t = this.getCurrentTime();
            this.playTime.set(t);
            this.lyricTime.set(this.getLyricTime());
        });
        this.el.addEventListener('ended', () => {
            if (!this.el.loop) {
                this.expectPlay = false;
                this.handlers.onPlayStateChange?.(false);
                this.handlers.onEnded?.();
            }
        });
        this.el.addEventListener('error', () => {
            const code = this.el.error?.code || 0;
            if (code === 0 && !this.el.getAttribute('src')) return;
            this.expectPlay = false;
            this.handlers.onPlayStateChange?.(false);
            this.handlers.onError?.(code, this.el.error?.message || '');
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
            const playing = !this.el.paused && !this.el.ended && Boolean(this.el.currentSrc || this.el.src);
            if (playing) {
                const t = this.getCurrentTime();
                this.playTime.set(t);
                this.lyricTime.set(this.getLyricTime());
            }
            if (playing && this.analyser && this.freqData) {
                this.analyser.getByteFrequencyData(this.freqData);
                this.audioBands.spectrum.set(this.freqData);
                const avg = (from: number, to: number): number => {
                    let sum = 0;
                    const a = Math.max(0, from);
                    const b = Math.min(this.freqData!.length, to);
                    for (let i = a; i < b; i++) sum += this.freqData![i];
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
                if (this.el.src && (playing || Math.abs(this.getCurrentTime() - this.handlersLastPos) > 0.05)) {
                    this.handlersLastPos = this.getCurrentTime();
                    this.handlers.onTimeUpdate?.(this.handlersLastPos, dur);
                }
            }
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    private handlersLastPos = -1;
}

let instance: PickupAudioEngine | null = null;

export const getPickupAudioEngine = (): PickupAudioEngine => {
    if (!instance) instance = new PickupAudioEngine();
    return instance;
};
