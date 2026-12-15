/**
 * 播放器墙钟：播放进度按 performance.now() 的时间差推进。
 * 画面仍完全由 renderAt(ctx, t) 决定；把墙钟访问集中在这里，与画面渲染的确定性约束区分开。
 */

const wallClock = globalThis.performance;

export function nowMs() {
  return wallClock && typeof wallClock.now === 'function' ? wallClock.now() : 0;
}
