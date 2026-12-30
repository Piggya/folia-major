// src/components/pickup/QueueDrawer.tsx
// PickUp 悬浮玻璃播放列表抽屉。界面可见文案统一为「列表」（组件名、类名、data 属性与快捷键保持一致）。

import React from 'react';
import { usePickUpStore } from './pickupStore';
import { fmtTime } from './pickupMockData';
import { CoverArt } from './PickUpShared';
import { Ic } from './PickUpIcons';

export const QueueDrawer: React.FC = () => {
    const open = usePickUpStore(s => s.queueOpen);
    const queue = usePickUpStore(s => s.queue);
    const currentIdx = usePickUpStore(s => s.currentQueueIndex);
    const setQueueOpen = usePickUpStore(s => s.setQueueOpen);
    const playFromQueue = usePickUpStore(s => s.playFromQueue);
    const shuffleQueue = usePickUpStore(s => s.shuffleQueue);
    const clearQueue = usePickUpStore(s => s.clearQueue);
    const pushToast = usePickUpStore(s => s.pushToast);
    const immersiveOpen = usePickUpStore(s => s.immersiveOpen);
    const visible = open && !immersiveOpen;
    const drawer = React.useRef<HTMLElement>(null);
    React.useEffect(() => {
        if (!visible) return;
        const previous = document.activeElement;
        drawer.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
        return () => {
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        };
    }, [visible]);
    return (
        <>
            <div
                className={`pk-drawer-mask ${open && !immersiveOpen ? 'open' : ''}`}
                onClick={() => setQueueOpen(false)}
            />
            <aside
                ref={drawer}
                inert={!visible}
                className={`pk-queue-drawer ${open && !immersiveOpen ? 'open' : ''}`}
                aria-label="列表"
                data-pk-drawer="queue"
                {...(open && !immersiveOpen ? { 'data-folia-sheet': 'true', 'data-folia-keyboard-window': 'true' } : {})}
            >
                <div className="pk-qd-head">
                    <div className="pk-qd-title">列表 <span className="pk-num" style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 400 }}>{queue.length}</span></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="pk-icon-btn" onClick={() => { shuffleQueue(); if (queue.length > 1) pushToast('已随机打乱'); }} title="随机打乱列表" aria-label="随机打乱列表">
                            <Ic id="shuffle" size={16} />
                        </button>
                        <button type="button" className="pk-icon-btn" onClick={() => setQueueOpen(false)} aria-label="关闭列表">
                            <Ic id="x" size={17} />
                        </button>
                    </div>
                </div>
                <div className="pk-qd-body">
                    {queue.map((s, i) => (
                        <div
                            key={`${s.id}-${i}`}
                            className={`pk-qd-row ${i === currentIdx ? 'playing' : ''}`}
                            onClick={() => playFromQueue(i)}
                        >
                            <span className="pk-num" style={{ width: 20, fontSize: 11, color: 'var(--text-3)', textAlign: 'center' }}>
                                {i === currentIdx ? '▶' : i + 1}
                            </span>
                            <div style={{ width: 36, height: 36, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>
                                <CoverArt ci={s.cover} label={s.title} srcUrl={s.coverUrl} />
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="pk-ellipsis" style={{ fontWeight: i === currentIdx ? 700 : 500 }}>{s.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-3)' }} className="pk-ellipsis">{s.artist}</div>
                            </div>
                            <span className="pk-num" style={{ fontSize: 11, color: 'var(--text-3)' }}>{fmtTime(s.sec)}</span>
                        </div>
                    ))}
                </div>
                <div className="pk-qd-foot">
                    {/* 底栏仅保留右对齐的「清空列表」按钮，不展示存储机制说明句 */}
                    <button type="button" style={{ color: 'var(--text-1)', fontWeight: 600, marginLeft: 'auto' }} onClick={clearQueue}>清空列表</button>
                </div>
            </aside>
        </>
    );
};
