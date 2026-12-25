// 本地自检：逐家跑酷狗 / 酷我 / 咪咕的 搜索 → 取流 → 歌词
import { PROVIDERS } from './lib/providers.mjs';

const kw = process.argv[2] || '稻香';

for (const id of ['kugou', 'kuwo', 'migu']) {
  const p = PROVIDERS[id];
  process.stdout.write(`\n=== ${id} (${p.label}) ===\n`);
  let items = [];
  try {
    items = await p.search({ keyword: kw, limit: 5, offset: 0, page: 0 });
    process.stdout.write(`search: ${items.length} 条\n`);
    for (const it of items.slice(0, 3)) {
      process.stdout.write(`  - ${it.title} / ${it.artist} / ${it.durationMs}ms / restricted=${it.restricted} / cover=${it.cover.slice(0, 60)}\n`);
    }
  } catch (e) {
    process.stdout.write(`search FAILED: ${e.message}\n`);
    continue;
  }
  const free = items.find((i) => !i.restricted) || items[0];
  if (!free) continue;
  try {
    const audio = await p.audio(free, 'standard');
    process.stdout.write(`audio: ${audio.url.slice(0, 110)}\n`);
  } catch (e) {
    process.stdout.write(`audio FAILED: ${e.kind || ''} ${e.message}\n`);
  }
  try {
    const lyric = await p.lyric(free);
    process.stdout.write(`lyric: ${lyric ? `${lyric.format} ${lyric.text.length} 字` : 'null'}\n`);
    if (lyric) process.stdout.write(`  ${lyric.text.split('\n').slice(0, 2).join(' | ')}\n`);
  } catch (e) {
    process.stdout.write(`lyric FAILED: ${e.message}\n`);
  }
}
