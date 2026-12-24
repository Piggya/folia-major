// src/components/pickup/LoginModal.tsx
// PickUp 首次进入平台扫码登录弹层（规范 §7.5 / D13 / D27）：
// - 四个平台（网易云音乐 / QQ音乐 / 酷狗音乐 / 波点音乐）或「暂不登录，直接听歌」；
// - 平台字母方块与卡片全部使用中性液态玻璃（无品牌色块），辨识度由字符与平台全名承担；
// - 隐私说明框明确「令牌与 Cookie 只存浏览器 localStorage，服务端内存转发即转即丢，不落盘/不共享」。
// 第一段说明：第二步二维码为界面占位预览（不请求真实扫码接口、不写真实平台 Cookie），真实扫码状态机在第二段接入。

import React from 'react';
import { usePickUpStore } from './pickupStore';
import { PLATFORMS, PLATFORM_ORDER } from './pickupMockData';
import type { PlatformId } from './pickupTypes';
import { Ic } from './PickUpIcons';

// 本地确定性矢量二维码占位图（纯前端生成矩阵图案，零网络请求；正式扫码码由第二段接口返回）
const PlaceholderQr: React.FC<{ seed: string }> = ({ seed }) => {
    const n = 25;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    const cells: boolean[][] = [];
    const finder = (r: number, c: number) => (
        (r >= 1 && r <= 7 && c >= 1 && c <= 7) ||
        (r >= 1 && r <= 7 && c >= n - 8 && c <= n - 2) ||
        (r >= n - 8 && r <= n - 2 && c >= 1 && c <= 7)
    );
    const inFinderBox = (r: number, c: number, ox: number, oy: number) => {
        const rr = r - oy, cc = c - ox;
        if (rr < 0 || rr > 6 || cc < 0 || cc > 6) return false;
        if (rr === 0 || rr === 6 || cc === 0 || cc === 6) return true;
        return rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4;
    };
    for (let r = 0; r < n; r++) {
        const row: boolean[] = [];
        for (let c = 0; c < n; c++) {
            if (finder(r, c) && (inFinderBox(r, c, 1, 1) || inFinderBox(r, c, n - 8, 1) || inFinderBox(r, c, 1, n - 8))) {
                row.push(true);
            } else if ((r <= 8 && c <= 8) || (r <= 8 && c >= n - 9) || (r >= n - 9 && c <= 8)) {
                row.push(false);
            } else {
                h = (h * 1664525 + 1013904223 + r * 31 + c) >>> 0;
                row.push((h & 7) < 3 || (r % 6 === 0 && c % 2 === 0));
            }
        }
        cells.push(row);
    }
    const rects: React.ReactNode[] = [];
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (cells[r][c]) rects.push(<rect key={`${r}-${c}`} x={c * 8} y={r * 8} width={8} height={8} fill="#191b21" />);
        }
    }
    return <svg viewBox="0 0 200 200" shapeRendering="crispEdges" role="img" aria-label="扫码登录二维码预览">{rects}</svg>;
};

export const LoginModal: React.FC = () => {
    const open = usePickUpStore(s => s.loginOpen);
    const step = usePickUpStore(s => s.loginStep);
    const preferred = usePickUpStore(s => s.loginPreferred);
    const closeLogin = usePickUpStore(s => s.closeLogin);
    const choosePlatformForQr = usePickUpStore(s => s.choosePlatformForQr);
    const backToPlatSelect = usePickUpStore(s => s.backToPlatSelect);
    const skipLogin = usePickUpStore(s => s.skipLogin);
    const confirmPreviewLogin = usePickUpStore(s => s.confirmPreviewLogin);

    if (!open) return null;

    const qrPlatform: PlatformId = preferred || 'netease';
    const qrInfo = PLATFORMS[qrPlatform];

    return (
        <div
            className="pk-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pickupLoginTitle"
            data-folia-sheet="true"
            data-folia-keyboard-window="true"
            data-pk-modal="login"
            onClick={(e) => { if (e.target === e.currentTarget) closeLogin(true); }}
        >
            <div className="pk-modal">
                <div className="pk-modal-hero-glow" />
                <button type="button" className="pk-modal-close" onClick={() => closeLogin(true)} title="暂不登录，直接听歌（Esc）" aria-label="关闭登录弹层">
                    <Ic id="x" size={17} />
                </button>

                {step === 1 ? (
                    <div data-pk-login-step="1">
                        <div className="pk-modal-badge"><Ic id="music" size={12} />欢迎来到拾音</div>
                        <h2 className="pk-modal-title" id="pickupLoginTitle" style={{ marginTop: 14 }}>选择平台，扫码登录</h2>
                        <p className="pk-modal-sub">同步你在该平台账号下的歌单、收藏与每日推荐，使用你的会员权益听完整歌曲。各平台账号相互独立。</p>

                        <div className="pk-plat-grid" data-pk-plat-grid="neutral-glass">
                            {PLATFORM_ORDER.map(id => {
                                const p = PLATFORMS[id];
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        className={`pk-plat-card ${preferred === id ? 'active' : ''}`}
                                        data-pk-platform={id}
                                        onClick={() => choosePlatformForQr(id)}
                                    >
                                        <div className="pk-plat-mark">{p.mark}</div>
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div className="pk-plat-name">{p.name}</div>
                                            <div className="pk-plat-benefit">{p.benefit}</div>
                                        </div>
                                        <Ic id="chev-r" size={16} />
                                    </button>
                                );
                            })}
                        </div>

                        <div className="pk-privacy-box">
                            <Ic id="shield" size={18} />
                            <div>
                                <b>登录状态只保存在这台设备的浏览器里。</b>令牌与 Cookie 存于本机 localStorage，歌单缓存存于本机 IndexedDB；跨域请求经服务端转发时，凭据<b>仅在内存短暂过手、即转即丢</b>——服务端不落盘、不入库、不写日志、不进备份，也不做全站共享账号或多设备同步。
                            </div>
                        </div>

                        <div className="pk-modal-divider">或者</div>
                        <button type="button" className="pk-btn-skip" onClick={skipLogin} data-pk-action="skip-login">暂不登录，直接听歌</button>
                        <div className="pk-modal-foot-note">仅首次进入时提醒一次 · 随时点右上角登录</div>
                    </div>
                ) : (
                    <div data-pk-login-step="2">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <button type="button" className="pk-icon-btn pk-bordered" onClick={backToPlatSelect} aria-label="返回选择平台">
                                <Ic id="chev-l" />
                            </button>
                            <div>
                                <div className="pk-plat-name" style={{ fontSize: 19 }}>{qrInfo.name} 扫码登录</div>
                                <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3 }}>仅对当前浏览器生效 · 不绑定全站共享账号</div>
                            </div>
                        </div>
                        <div className="pk-qr-view">
                            <div className="pk-qr-frame">
                                <PlaceholderQr seed={`pickup-preview-qr:${qrPlatform}`} />
                                <div className="pk-qr-scanline" />
                            </div>
                            <div className="pk-qr-status"><span className="pk-status-dot" /><span>请使用{qrInfo.name} App 扫码</span></div>
                            <div className="pk-modal-foot-note" style={{ marginTop: 6, fontSize: 13 }}>{qrInfo.qrAppHint}</div>
                            <div style={{ display: 'flex', gap: 12, marginTop: 22, flexWrap: 'wrap', justifyContent: 'center' }}>
                                <button type="button" className="pk-btn-outline" onClick={backToPlatSelect}>换个平台</button>
                                <button type="button" className="pk-btn-primary" onClick={() => confirmPreviewLogin(qrPlatform)} title="第一段界面预览按钮；第二段接入真实扫码状态回调">
                                    <Ic id="check" size={16} />模拟扫码成功（预览）
                                </button>
                            </div>
                            <div className="pk-privacy-box" style={{ marginTop: 20, textAlign: 'left', width: '100%' }}>
                                <Ic id="shield" size={18} />
                                <div>扫码确认后，令牌仅写入<b>本机浏览器存储</b>；服务端转发时仅经内存，不落盘、不记日志。随时可在「我的 → 清除本地登录态」彻底抹除。</div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
