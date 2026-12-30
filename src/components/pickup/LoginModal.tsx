// src/components/pickup/LoginModal.tsx
// PickUp 平台扫码登录弹层（紧凑面板布局 + 单条凭据安全说明）：
// - 四平台扫码：二维码经 backend /api/pickup/auth/qr/start|check 在服务端内存转发上游；
// - 只有 confirmed 拿到真实 cookie/token 后才写入本浏览器 localStorage（固定键名），服务端不落盘、不共享；
// - 已登录平台显示昵称与「退出登录」，可切换首页内容归属到任一已登录平台；
// - 弹层内仅保留唯一一句凭据说明：「登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢」。

import React, { useEffect, useRef } from 'react';
import i18n from '../../i18n/config';
import { usePickUpStore } from './pickupStore';
import { PLATFORMS, PLATFORM_ORDER } from './pickupMockData';
import type { PlatformId } from './pickupTypes';
import { Ic } from './PickUpIcons';

export const LoginModal: React.FC = () => {
    const open = usePickUpStore(s => s.loginOpen);
    const step = usePickUpStore(s => s.loginStep);
    const preferred = usePickUpStore(s => s.loginPreferred);
    const qrSession = usePickUpStore(s => s.qrSession);
    const verifiedPlatforms = usePickUpStore(s => s.verifiedPlatforms);
    const profiles = usePickUpStore(s => s.profiles);
    const platform = usePickUpStore(s => s.platform);

    const closeLogin = usePickUpStore(s => s.closeLogin);
    const choosePlatformForQr = usePickUpStore(s => s.choosePlatformForQr);
    const backToPlatSelect = usePickUpStore(s => s.backToPlatSelect);
    const skipLogin = usePickUpStore(s => s.skipLogin);
    const previewPlatformContent = usePickUpStore(s => s.previewPlatformContent);
    const logoutOnePlatform = usePickUpStore(s => s.logoutOnePlatform);

    const lastAutoKey = useRef<string>('');
    useEffect(() => {
        if (!open || step !== 2 || !preferred) {
            lastAutoKey.current = '';
            return;
        }
        if (qrSession?.platform === preferred) return;
        const k = `${open}:${preferred}`;
        if (lastAutoKey.current !== k) {
            lastAutoKey.current = k;
            choosePlatformForQr(preferred);
        }
    }, [open, step, preferred, qrSession?.platform, choosePlatformForQr]);

    const dialog = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const previous = document.activeElement;
        const panel = dialog.current;
        if (!panel) return;
        const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled)'))
            .filter((el) => el.getClientRects().length > 0);
        focusable()[0]?.focus({ preventScroll: true });
        const cycle = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            const items = focusable();
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (!panel.contains(active) || active === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus({ preventScroll: true });
            }
        };
        document.addEventListener('keydown', cycle, true);
        return () => {
            document.removeEventListener('keydown', cycle, true);
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        };
    }, [open]);

    if (!open) return null;

    const qrPlatform: PlatformId = preferred || 'netease';
    const qrInfo = PLATFORMS[qrPlatform];
    const curQr = qrSession && qrSession.platform === qrPlatform ? qrSession : null;
    const status = curQr?.status || 'loading';

    const statusLabel = (() => {
        switch (status) {
            case 'loading': return '正在生成二维码…';
            case 'scanned': return '已扫码，请在手机上确认登录';
            case 'expired': return '二维码已过期';
            case 'error': return curQr?.qrImg ? i18n.t('login.caseUnknown') : '二维码获取失败';
            case 'confirmed': return i18n.t('login.rowChecking');
            default: return `请使用${qrInfo.name} App 扫码`;
        }
    })();

    return (
        <div
            ref={dialog}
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
                <button type="button" className="pk-modal-close" onClick={() => closeLogin(true)} title="关闭登录弹层（Esc）" aria-label="关闭登录弹层">
                    <Ic id="x" size={17} />
                </button>

                {step === 1 ? (
                    <div data-pk-login-step="1">
                        <h2 className="pk-modal-title" id="pickupLoginTitle">选择平台，扫码登录</h2>

                        <div className="pk-plat-grid" data-pk-plat-grid="neutral-glass">
                            {PLATFORM_ORDER.map(id => {
                                const p = PLATFORMS[id];
                                const isLogged = verifiedPlatforms.includes(id);
                                const nick = profiles[id]?.nickname;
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
                                            {isLogged && nick && <div className="pk-plat-benefit">{nick}</div>}
                                        </div>
                                        <Ic id="chev-r" size={16} />
                                    </button>
                                );
                            })}
                        </div>

                        {verifiedPlatforms.length > 0 && (
                            <div className="pk-logged-manage" style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {verifiedPlatforms.map((id) => (
                                    <div key={id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px', borderRadius: 12, background: 'var(--glass-panel-bg)', border: '1px solid var(--glass-rim-subtle)' }}>
                                        <span style={{ fontSize: 13, fontWeight: 600 }}>
                                            {PLATFORMS[id].name} · {profiles[id]?.nickname || PLATFORMS[id].user}
                                            {platform === id && <em style={{ fontStyle: 'normal', marginLeft: 8, fontSize: 11, color: 'var(--text-3)' }}>当前</em>}
                                        </span>
                                        <div style={{ display: 'flex', gap: 6 }}>
                                            {platform !== id && (
                                                <button type="button" className="pk-chip-btn" onClick={() => { previewPlatformContent(id); closeLogin(true); }}>切为首页</button>
                                            )}
                                            <button type="button" className="pk-chip-btn" onClick={() => void logoutOnePlatform(id)}>退出</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <p className="pk-privacy-line" data-pk-privacy-note="true">登录状态只保存此设备浏览器 凭据仅在内存短暂过手、即转即丢</p>
                        <button type="button" className="pk-btn-skip" onClick={skipLogin} data-pk-action="skip-login">暂不登录，直接听歌</button>
                    </div>
                ) : (
                    <div data-pk-login-step="2">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <button type="button" className="pk-icon-btn pk-bordered" onClick={backToPlatSelect} aria-label="返回选择平台">
                                <Ic id="chev-l" />
                            </button>
                            <div className="pk-plat-name pk-qr-heading" style={{ fontSize: 16 }}>{qrInfo.name} 扫码登录</div>
                        </div>
                        <div className="pk-qr-view">
                            <div className="pk-qr-frame" data-pk-qr-status={status}>
                                {curQr?.qrImg ? (
                                    <img
                                        src={curQr.qrImg}
                                        alt={`${qrInfo.name} 登录二维码`}
                                        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#555', fontSize: 13, padding: 16, textAlign: 'center' }}>
                                        {status === 'error' ? '二维码加载失败' : '正在加载二维码…'}
                                    </div>
                                )}
                                {(status === 'scanned' || status === 'confirmed') && (
                                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,.88)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#1d7a4f', fontWeight: 700 }}>
                                        <Ic id="check" size={32} />
                                        <span>{status === 'confirmed' ? statusLabel : '已扫码，请在手机确认'}</span>
                                    </div>
                                )}
                                {status === 'expired' && (
                                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#8a4b08', fontWeight: 600, fontSize: 13 }}>
                                        <span>二维码已过期</span>
                                        <button type="button" className="pk-btn-primary" style={{ padding: '6px 16px', fontSize: 12 }} onClick={() => choosePlatformForQr(qrPlatform)}>刷新二维码</button>
                                    </div>
                                )}
                                {status === 'loading' && <div className="pk-qr-scanline" />}
                            </div>
                            <div className="pk-qr-status" data-pk-qr-label={statusLabel}>
                                <span className="pk-status-dot" />
                                <span>{statusLabel}</span>
                            </div>
                            {status === 'error' && curQr?.error && curQr.error !== statusLabel && (
                                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-2)' }}>{curQr.error}</div>
                            )}
                            <div className="pk-modal-foot-note" style={{ marginTop: 4, fontSize: 12 }}>{curQr?.appHint || qrInfo.qrAppHint}</div>
                            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                                <button type="button" className="pk-btn-outline" onClick={backToPlatSelect}>换个平台</button>
                                <button type="button" className="pk-btn-outline" onClick={() => choosePlatformForQr(qrPlatform)}>刷新二维码</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
