// src/components/pickup/QueueDrawer.tsx
// PickUp 悬浮玻璃队列抽屉（规范 §7.5 / D12）。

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

    return (
        <>
            <div
                className={`pk-drawer-mask ${open && !immersiveOpen ? 'open' : ''}`}
                onClick={() => setQueueOpen(false)}
            />
            <aside
                className={`pk-queue-drawer ${open && !immersiveOpen ? 'open' : ''}`}
                aria-label="播放队列"
                data-pk-drawer="queue"
                {...(open && !immersiveOpen ? { 'data-folia-sheet': 'true', 'data-folia-keyboard-window': 'true' } : {})}
            >
                <div className="pk-qd-head">
                    <div className="pk-qd-title">播放队列 <span className="pk-num" style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 400 }}>{queue.length}</span></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="pk-icon-btn" onClick={() => { shuffleQueue(); if (queue.length > 1) pushToast('已按随机顺序打乱当前队列'); }} title="随机打乱队列" aria-label="随机打乱队列">
                            <Ic id="shuffle" size={16} />
                        </button>
                        <button type="button" className="pk-icon-btn" onClick={() => setQueueOpen(false)} aria-label="关闭队列">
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
                    <span>队列仅保存在当前浏览器会话</span>
                    <button type="button" style={{ color: 'var(--text-1)', fontWeight: 600 }} onClick={clearQueue}>清空队列</button>
                </div>
            </aside>
        </>
    );
};
