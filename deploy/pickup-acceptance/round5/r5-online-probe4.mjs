// 拾音第五轮 · 补测 2：切歌「正在切换」提示（JS click 确保触发） + 窄屏 390/360 播放页几何（点 Dock 歌曲信息区打开播放页）
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, BASE, audioSnap, skipLoginIfAny } from './round3_lib.mjs';

const OUT5 = 'C:/Users/杨清/trackferry-upgrade/pickup-work/evidence/online/round5';
const OUTJSON = process.argv[2] || path.join(OUT5, 'r5-online-probe4.json');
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

// ---------- D. 切歌预取：「正在切换」提示 + 延迟提交（不打开播放页，直接 JS 点行，避免遮罩吞点击） ----------
try {
  const { ctx, page, h } = await newPage(browser);
  let resolveCount = 0;
  const resolveLog = [];
  await page.route('**/api/pickup/playback/resolve', async (route) => {
    resolveCount++;
    const n = resolveCount;
    let delayed = false;
    if (n >= 2) { delayed = true; await sleep(2600); }
    resolveLog.push({ n, at: Date.now(), delayed });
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
  // 首曲：JS 点第 0 行
  await page.evaluate(() => { document.querySelectorAll('.pk-st-row')[0]?.click(); });
  let firstOk = false;
  for (let k = 0; k < 25; k++) {
    await page.waitForTimeout(700);
    const s = await audioSnap(page);
    if (s && s.srcIsSameOriginTicket && s.readyState >= 3 && s.currentTime > 0.3 && !s.error) { firstOk = true; break; }
    const vip = await page.evaluate(() => document.querySelector('[data-pk-vip-visible]')?.getAttribute('data-pk-vip-visible'));
    if (vip === '1' && k >= 10) break;
  }
  report.checks.switchHint = { rowCount, rowInfos: rowInfos.slice(0, 10), firstOk, resolveAfterFirstPlay: resolveCount };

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
    // 依次尝试第 1、8 行（第 8 行第四轮验证过能 commit），哪行先 commit 用哪行
    const attempts = [];
    for (const idx of [1, 8, 2]) {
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
} catch (e) { report.errors.push('switchHint: ' + String(e && e.stack || e).slice(0, 400)); }

// ---------- F. 窄屏 390 与 360：首页无横向滚动 + 播放页歌词不叠封面 ----------
for (const vw of [390, 360]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vw === 390 ? 844 : 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  await ctx.addInitScript(() => { try { localStorage.setItem('folia_login_prompt_seen', '1'); } catch {} });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + '/?splash=0', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#pickupStage', { timeout: 30000 });
    await page.waitForTimeout(2800);
    await skipLoginIfAny(page);
    const home = await page.evaluate(() => {
      const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right) }; };
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth,
        noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
        search: r('.pk-search-box'), topbar: r('.pk-topbar'), dock: r('.pk-bottombar'), tabbar: r('.pk-tabbar'),
        searchInputFont: (() => { const i = document.querySelector('.pk-search-box input'); return i ? getComputedStyle(i).fontSize : null; })(),
        brandVisible: !!document.querySelector('.pk-m-brand') && getComputedStyle(document.querySelector('.pk-m-brand')).display !== 'none',
      };
    });
    await page.screenshot({ path: `${OUT5}/r5-online-m${vw}-home.png` });
    await openSearch(page, '刀马旦');
    const rows = page.locator('.pk-st-row');
    const n = await rows.count();
    let played = null;
    for (let i = 0; i < Math.min(n, 5); i++) {
      await rows.nth(i).click({ force: true });
      let ok = false;
      for (let k = 0; k < 18; k++) {
        await page.waitForTimeout(700);
        const s = await audioSnap(page);
        if (s && s.srcIsSameOriginTicket && s.readyState >= 3 && s.currentTime > 0.3 && !s.error) { ok = true; break; }
        const vip = await page.evaluate(() => document.querySelector('[data-pk-vip-visible]')?.getAttribute('data-pk-vip-visible'));
        if (vip === '1' && k >= 8) break;
      }
      if (ok) { played = i; break; }
    }
    let player = null;
    if (played !== null) {
      await page.waitForTimeout(1500);
      // 移动端打开播放页：点 Dock 的歌曲信息区（.pk-bb-meta）
      const meta = page.locator('.pk-bb-meta').first();
      if (await meta.count()) await meta.click({ force: true }).catch(() => {});
      await page.waitForTimeout(500);
      let open = await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'));
      if (!open) { await page.evaluate(() => { document.querySelector('.pk-bb-meta')?.click(); }); await page.waitForTimeout(1200); open = await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active')); }
      await page.waitForTimeout(1400);
      player = await page.evaluate(() => {
        const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right) }; };
        const body = document.querySelector('.pk-player-body');
        const vp = document.querySelector('.pk-p-lyrics-viewport');
        const col = document.querySelector('.pk-p-lyrics-col');
        const cover = body ? body.firstElementChild : null;
        const vpR = r(vp), covR = r(cover);
        const overlays = [...document.querySelectorAll('.pk-overlay-page.active *')].filter((el) => {
          const b = el.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) return false;
          return b.right > window.innerWidth + 1 || b.left < -1;
        }).slice(0, 6).map((el) => ({ tag: el.tagName, cls: String(el.className || '').slice(0, 60), left: Math.round(el.getBoundingClientRect().left), right: Math.round(el.getBoundingClientRect().right) }));
        return {
          overlayOpen: !!document.querySelector('.pk-overlay-page.active'),
          innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
          noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
          vp: vpR, col: r(col), cover: covR,
          lyricsOverlapCover: !!(vpR && covR && vpR.top < covR.bottom - 2),
          gapCoverToLyrics: vpR && covR ? vpR.top - covR.bottom : null,
          overflowingOverlayEls: overlays,
          bodyScrollH: body ? body.scrollHeight : null, vh: window.innerHeight,
          title: document.querySelector('.pk-p-song-title')?.textContent || '',
          lyricLines: document.querySelectorAll('.pk-p-lyrics-track .pk-lyric-line').length,
        };
      });
      await page.screenshot({ path: `${OUT5}/r5-online-m${vw}-player.png` });
    }
    report.checks['mobile' + vw] = { home, playedRow: played, player };
  } catch (e) { report.errors.push('mobile' + vw + ': ' + String(e && e.stack || e).slice(0, 300)); }
  await ctx.close();
}

report.finishedAt = new Date().toISOString();
fs.writeFileSync(OUTJSON, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ checks: Object.keys(report.checks), errors: report.errors }, null, 2));
await browser.close();
