// pickup-log-sanitize.mjs — 预加载日志脱敏钩子（只包装 stdout/stderr 输出流，不触碰业务逻辑与网络请求）
// 用法：node --import /opt/pickup-sanitize/pickup-log-sanitize.mjs <app.js>
// 作用：任何进入容器 stdout/stderr 的字符串，凡含 ?cookie= / &cookie= / token= / MUSIC_U= / qqmusic_session= / vip_token= / accesskey= 等键值，值一律替换为 <redacted>。
const PAIR_RE = /([?&;\s"|]|^)(cookie|vip_token|accesskey|token|session_token|qqmusic_session)(=)([^&\s;"'}\\]+)/gi;
const BARE_RE = /\b(MUSIC_U|MUSIC_A|__csrf|NMTID|token)=(?!\[redacted\]|<redacted>)[^\s;"'&,}\]]+/gi;

function scrub(input) {
  if (typeof input !== 'string' || input.length < 6) return input;
  if (input.indexOf('=') === -1) return input;
  return input
    .replace(PAIR_RE, (_m, pre, key, eq) => `${pre}${key}${eq}<redacted>`)
    .replace(BARE_RE, (_m, key) => `${key}=<redacted>`);
}

function wrapWrite(stream) {
  if (!stream || stream.__pickupSanitizeWrapped) return;
  const orig = stream.write.bind(stream);
  stream.write = function (chunk, encoding, cb) {
    try {
      if (typeof chunk === 'string') chunk = scrub(chunk);
      else if (Buffer.isBuffer(chunk)) chunk = Buffer.from(scrub(chunk.toString('utf8')), 'utf8');
    } catch { /* never break logging */ }
    return orig(chunk, encoding, cb);
  };
  stream.__pickupSanitizeWrapped = true;
}

wrapWrite(process.stdout);
wrapWrite(process.stderr);