// src/components/pickup/QueueDrawer.tsx
// PickUp 悬浮玻璃列表抽屉（规范 §7.5 / D12）。第四轮 ⑦：可见文案统一为「列表」（组件名/类名/data 属性/快捷键不变）。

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
                    {/* 第五轮 ④：删掉「列表仅保存在当前浏览器会话」（解释存储机制的说明句），底栏只留「清空列表」并右对齐 */}
                    <button type="button" style={{ color: 'var(--text-1)', fontWeight: 600, marginLeft: 'auto' }} onClick={clearQueue}>清空列表</button>
                </div>
            </aside>
        </>
    );
};
