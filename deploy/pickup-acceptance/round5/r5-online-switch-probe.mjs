// 拾音第五轮 · 补测 3：切歌「正在切换」提示（仅此一项，独立输出 r5-online-switch.json）
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, BASE, audioSnap, skipLoginIfAny } from './round3_lib.mjs';

const OUT5 = 'C:/Users/杨清/trackferry-upgrade/pickup-work/evidence/online/round5';
const OUTJSON = process.argv[2] || path.join(OUT5, 'r5-online-switch.json');
const browser = await launch();
const report = { startedAt: new Date().toISOString(), base: BASE, checks: {}, errors: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openSearch(page, kw) {
  await page.goto(BASE + '/?page=search&kw=' + encodeURIComponent(kw) + '&splash=0', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#pickupStage', { timeout: 30000 });
  await skipLoginIfAny(page);
  for (let k = 0; k < 25; k++) {
    await page.waitForTimeout(800);
    if (await page.locator('.pk-st-row').count() > 0) break;
  }
  await page.waitForTimeout(900);
}

try {
  const { ctx, page, h } = await newPage(browser);
  let resolveCount = 0;
  await page.route('**/api/pickup/playback/resolve', async (route) => {
    resolveCount++;
    if (resolveCount >= 2) await sleep(2600);
    await route.continue();
  });
  await openSearch(page, '周杰伦 晴天');
  const rowCount = await page.locator('.pk-st-row').count();
  const rowInfos = [];
  for (let i = 0; i < Math.min(rowCount, 12); i++) {
    rowInfos.push(await page.locator('.pk-st-row').nth(i).evaluate((el, idx) => ({
      i: idx, title: el.querySelector('.pk-st-txt')?.textContent?.trim() || '',
      tag: el.querySelector('.pk-tag')?.textContent?.trim() || '',
      text: el.innerText.replace(/\s+/g, ' ').slice(0, 70),
    }), i));
  }
  let firstIdx = -1;
  for (let i = 0; i < Math.min(rowCount, 10) && firstIdx < 0; i++) {
    await page.evaluate((idx) => { document.querySelectorAll('.pk-st-row')[idx]?.click(); }, i);
    for (let k = 0; k < 14; k++) {
      await page.waitForTimeout(650);
      const s = await audioSnap(page);
      if (s && s.srcIsSameOriginTicket && s.readyState >= 3 && s.currentTime > 0.3 && !s.error) { firstIdx = i; break; }
      const vip = await page.evaluate(() => document.querySelector('[data-pk-vip-visible]')?.getAttribute('data-pk-vip-visible'));
      if (vip === '1' && k >= 6) break;
    }
  }
  const firstOk = firstIdx >= 0;
  report.checks.switchHint = { rowCount, rowInfos: rowInfos.slice(0, 10), firstOk, firstIdx, resolveAfterFirstPlay: resolveCount };

  if (firstOk) {
    await page.waitForTimeout(1200);
    const snap = () => page.evaluate(() => {
      const a = document.querySelector('audio[data-pickup-audio="main"]');
      const attr = (el) => el ? { visible: el.getAttribute('data-pk-switching-visible'), pending: el.getAttribute('data-pk-switching-pending'), target: el.getAttribute('data-pk-switching-target'), text: el.getAttribute('data-pk-switching-text') } : null;
      return {
        dockTitle: document.querySelector('.pk-bb-title .pk-ellipsis')?.textContent || document.querySelector('.pk-bb-title')?.innerText || '',
        dockArtist: document.querySelector('.pk-bb-artist')?.innerText || '',
        dock: attr(document.querySelector('[data-pk-switching-hint="dock"]')),
        pendingRow: document.querySelector('.pk-st-row[data-pk-pending="1"] .pk-st-txt')?.textContent || '',
        playingRow: document.querySelector('.pk-st-row.playing .pk-st-txt')?.textContent || '',
        toast: [...document.querySelectorAll('.pk-toast, [class*="toast"]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2),
        audio: a ? { t: +a.currentTime.toFixed(2), paused: a.paused, rs: a.readyState, err: a.error ? a.error.code : null, src: (a.getAttribute('src') || '').split('ticket=')[1]?.slice(0, 8) || '' } : null,
      };
    });
    const before = await snap();
    const attempts = [];
    const candidates = [8, 1, 2, 3, 9, 4, 5].filter((x) => x !== firstIdx && x < rowCount);
    for (const idx of candidates) {
      if (idx >= rowCount) continue;
      const r0 = resolveCount;
      await page.evaluate((i) => { document.querySelectorAll('.pk-st-row')[i]?.click(); }, idx);
      const tl = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 7200) {
        const s = await snap(); s.dt = Date.now() - t0; tl.push(s);
        await page.waitForTimeout(110);
      }
      const hintFrames = tl.filter((f) => f.dock && f.dock.visible === '1');
      const commitIdx = tl.findIndex((f) => f.dockTitle && f.dockTitle !== before.dockTitle && f.dockTitle !== '点击任意歌曲开始播放');
      const commit = commitIdx >= 0 ? tl[commitIdx] : null;
      const last = tl[tl.length - 1];
      const attempt = {
        idx, row: rowInfos[idx], resolveCallsDuring: resolveCount - r0,
        firstHintAtDt: hintFrames[0]?.dt ?? null,
        hintFrames: hintFrames.length,
        hintInDockArtist: hintFrames.some((f) => (f.dockArtist || '').includes('正在切换 →《')),
        hintTexts: [...new Set(hintFrames.map((f) => f.dock?.text))].slice(0, 3),
        titleUnchangedDuringHint: hintFrames.every((f) => f.dockTitle === before.dockTitle),
        oldAudioPlayingDuringHint: hintFrames.length ? hintFrames.every((f) => f.audio && !f.audio.paused) : false,
        pendingDuringHint: hintFrames.every((f) => f.dock && f.dock.pending === '1'),
        pendingRowSeen: [...new Set(tl.map((f) => f.pendingRow).filter(Boolean))].slice(0, 2),
        toasts: [...new Set(tl.flatMap((f) => f.toast))].slice(0, 3),
        commitAtDt: commit?.dt ?? null,
        commitFrame: commit ? { dockTitle: commit.dockTitle, dockArtist: commit.dockArtist, audio: commit.audio, toast: commit.toast } : null,
        final: { dockTitle: last.dockTitle, dockArtist: last.dockArtist, audio: last.audio, playingRow: last.playingRow, dock: last.dock },
        hintSample: hintFrames.slice(0, 2).map((f) => ({ dt: f.dt, dockTitle: f.dockTitle, dockArtist: f.dockArtist, pendingRow: f.pendingRow, audio: f.audio })),
      };
      attempts.push(attempt);
      if (commit) break;
      await page.waitForTimeout(400);
    }
    const win = attempts.find((a) => a.commitAtDt !== null) || attempts[0];
    report.checks.switchHint = { ...report.checks.switchHint, before, attempts, win, streamResponses: h.streamResponses.slice(0, 4), jsErrors: h.jsErrors.filter((x) => !/Failed to load resource/.test(x)).slice(0, 6) };
    await page.screenshot({ path: `${OUT5}/r5-online-switch-after.png` });
  }
  await ctx.close();
} catch (e) { report.errors.push('switchHint: ' + String(e && e.stack || e).slice(0, 500)); }

report.finishedAt = new Date().toISOString();
fs.writeFileSync(OUTJSON, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ errors: report.errors, win: report.checks.switchHint?.win ? { idx: report.checks.switchHint.win.idx, firstHintAtDt: report.checks.switchHint.win.firstHintAtDt, hintFrames: report.checks.switchHint.win.hintFrames, hintInDockArtist: report.checks.switchHint.win.hintInDockArtist, commitAtDt: report.checks.switchHint.win.commitAtDt, final: report.checks.switchHint.win.final } : null }, null, 2));
await browser.close();
