// 主进程兜底护栏（4A，2026-12-25，PK-P41）：
// 第三方 LX 脚本在 vm 沙箱内发起的 Promise 拒绝 / 异步异常一旦未被脚本自身捕获，Node 默认会终止整个进程。
// 这里在进程级兜底捕获并记录「脱敏、限频」的日志（绝不打印 Cookie/Authorization/URL query/token，也不写文件），
// 保证单个脚本的异常只影响该次调用，不会把 lx-api 主进程打崩。
// AGPL-3.0（与 Folia 同许可）。

const MAX_MSG = 160;
const RATE_WINDOW_MS = 10_000;
const MAX_LOGS_PER_WINDOW = 12;

/** 脱敏：抹掉 URL query、cookie/token/authorization/password 赋值，以及超长十六进制/base64 串，截断长度。 */
export function sanitizeErrorMessage(input) {
  let s = String(input?.message ?? input ?? 'unknown error');
  s = s.replace(/([?&](?:token|accesskey|key|cookie|auth|sign|session|userid|dfid)=)[^&\s]+/gi, '$1<redacted>');
  s = s.replace(/\b(token|cookie|authorization|password|passwd|secret|session|music_u)\b\s*[:=]\s*[^\s,;]+/gi, '$1=<redacted>');
  s = s.replace(/https?:\/\/[^\s"'<>]+/gi, (u) => {
    try { const parsed = new URL(u); return `${parsed.origin}${parsed.pathname}`; } catch { return '<url>'; }
  });
  s = s.replace(/[A-Za-z0-9+/=_-]{32,}/g, '<redacted>');
  s = s.replace(/[\r\n]+/g, ' ').trim();
  return s.slice(0, MAX_MSG);
}

export function installProcessGuards({ logger = console } = {}) {
  const state = {
    unhandledRejection: 0,
    uncaughtException: 0,
    windowStart: Date.now(),
    windowLogs: 0,
    lastError: null,
  };

  const record = (kind, reason) => {
    state[kind] += 1;
    const now = Date.now();
    if (now - state.windowStart > RATE_WINDOW_MS) {
      state.windowStart = now;
      state.windowLogs = 0;
    }
    const msg = sanitizeErrorMessage(reason);
    state.lastError = { kind, message: msg, at: now };
    if (state.windowLogs < MAX_LOGS_PER_WINDOW) {
      state.windowLogs += 1;
      try {
        logger.error(`[lx-guard] caught ${kind} (not exiting): ${msg}`);
      } catch { /* 日志失败也不能抛 */ }
    }
  };

  const onUnhandledRejection = (reason) => record('unhandledRejection', reason);
  const onUncaughtException = (err) => record('uncaughtException', err);

  process.on('unhandledRejection', onUnhandledRejection);
  process.on('uncaughtException', onUncaughtException);

  return {
    state,
    uninstall() {
      process.off('unhandledRejection', onUnhandledRejection);
      process.off('uncaughtException', onUncaughtException);
    },
  };
}
