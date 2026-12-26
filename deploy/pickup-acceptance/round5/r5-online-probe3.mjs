// 拾音第五轮 · 上线后补测探针（补齐完成标准里 r5-online-probe*.mjs 尚未覆盖的项）
// 真实浏览器打 https://music.xyspace.asia（真实取流、不 mock 音频；仅对切歌慢取流场景延迟 resolve 以观察「正在切换」提示）
// 覆盖：
//   A 首页真实出声（首页「今日热门」快捷卡起播 → audio.currentTime 推进）
//   B 播放页真实出声 + 歌词滚轮上下滑动 + 「回到当前行 ↓」按钮 + 2.6s 自动归位
//   C 歌词偏移三档：+0.1 → −0.1（数值与本地持久化）→ 归零；Esc 只关菜单不关播放页（菜单外再按 Esc 才关播放页）
//   D 切歌预取：「正在切换 →《…》」提示（Dock 歌手行 + 播放页来源行）→ 延迟 resolve 2.6s → 提交新曲并真实出声
//   E 沉浸调节面板三页签真实切换（歌词 / 副字幕 / 背景 各页内容不同）+ 面板开着不隐身
//   F 窄屏 390 / 360：无横向滚动；390 与 360 播放页歌词不叠封面；360 搜索框 328px
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, BASE, audioSnap, skipLoginIfAny } from './round3_lib.mjs';

const OUT5 = 'C:/Users/杨清/trackferry-upgrade/pickup-work/evidence/online/round5';
fs.mkdirSync(OUT5, { recursive: true });
const OUTJSON = process.argv[2] || path.join(OUT5, 'r5-online-probe3.json');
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

// 在搜索结果里找一个能真实出声的行并点击起播
async function playFirstPlayable(page, maxTry = 5) {
  const rows = page.locator('.pk-st-row');
  const n = await rows.count();
  const tried = [];
  for (let i = 0; i < Math.min(n, maxTry); i++) {
    const info = await rows.nth(i).evaluate((el) => ({
      title: el.querySelector('.pk-st-txt')?.textContent?.trim() || '',
      text: el.innerText.replace(/\s+/g, ' ').slice(0, 90),
    }));
    tried.push({ i, ...info });
    await rows.nth(i).click({ force: true });
    for (let k = 0; k < 20; k++) {
      await page.waitForTimeout(700);
      const s = await audioSnap(page);
      if (s && s.srcIsSameOriginTicket && s.readyState >= 3 && s.currentTime > 0.3 && !s.error) {
        return { ok: true, rowIndex: i, ...info, audio: s };
      }
      const vip = await page.evaluate(() => document.querySelector('[data-pk-vip-visible]')?.getAttribute('data-pk-vip-visible'));
      if (vip === '1' && k >= 8) break;
    }
  }
  return { ok: false, tried };
}

async function openPlayerOverlay(page) {
  if (await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'))) return true;
  const btn = page.locator('[data-pk-dock="floating"] button[title="打开普通播放页"]').first();
  if (await btn.count()) await btn.click({ force: true });
  else await page.locator('.pk-bb-meta').first().click({ force: true });
  await page.waitForTimeout(1500);
  return page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'));
}

// ---------- A. 首页真实出声 ----------
try {
  const { ctx, page, h } = await newPage(browser);
  await page.goto(BASE + '/?splash=0', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#pickupStage', { timeout: 30000 });
  await skipLoginIfAny(page);
  // 等首页数据就绪（今日热门卡片有真实歌曲）
  for (let k = 0; k < 30; k++) {
    await page.waitForTimeout(800);
    const ready = await page.evaluate(() => {
      const card = document.querySelector('.pk-quick-card');
      return !!card && !card.innerText.includes('加载中') && !!document.querySelector('.pk-quick-title');
    });
    if (ready && k > 2) break;
  }
  await page.waitForTimeout(1200);
  const quickInfo = await page.evaluate(() => ({
    quickCards: document.querySelectorAll('.pk-quick-card').length,
    firstCard: document.querySelector('.pk-quick-card')?.innerText.replace(/\s+/g, ' ').slice(0, 80) || '',
    homeSource: document.querySelector('[data-pk-page="home"]')?.getAttribute('data-pk-home-source') || '',
    hotRows: document.querySelectorAll('.pk-st-row').length,
  }));
  // 点「今日热门」快捷卡起播
  await page.locator('.pk-quick-card').first().click({ force: true });
  let first = null;
  for (let k = 0; k < 25; k++) {
    await page.waitForTimeout(800);
    const s = await audioSnap(page);
    if (s && s.srcIsSameOriginTicket && s.readyState >= 3 && s.currentTime > 0.3 && !s.error) { first = s; break; }
    const vip = await page.evaluate(() => document.querySelector('[data-pk-vip-visible]')?.getAttribute('data-pk-vip-visible'));
    if (vip === '1' && k >= 10) break;
  }
  const snaps = [];
  for (let k = 0; k < 5 && first; k++) {
    snaps.push({ t: (await audioSnap(page))?.currentTime });
    await page.waitForTimeout(900);
  }
  report.checks.homeAudio = {
    quickInfo, clicked: '今日热门 快捷卡（.pk-quick-card 第 1 个）',
    played: !!first, first, samples: snaps,
    advanced: snaps.length > 1 ? snaps[snaps.length - 1].t > snaps[0].t + 0.5 : false,
    dockText: await page.evaluate(() => document.querySelector('[data-pk-dock="floating"]')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 80) || ''),
    streamResponses: h.streamResponses.slice(0, 4),
    badResponses: h.badResponses.slice(0, 6),
    jsErrors: h.jsErrors.filter((x) => !/Failed to load resource/.test(x)).slice(0, 6),
  };
  await page.screenshot({ path: `${OUT5}/r5-online-home-playing.png` });
  await ctx.close();
} catch (e) { report.errors.push('homeAudio: ' + String(e && e.stack || e).slice(0, 400)); }

// ---------- B. 播放页出声 + 滚轮浏览 + 回到当前行 ----------
try {
  const { ctx, page, h } = await newPage(browser);
  await openSearch(page, '刀马旦');
  const first = await playFirstPlayable(page);
  report.checks.playerAudio = { first: first.ok ? { rowIndex: first.rowIndex, title: first.title } : first };
  if (first.ok) {
    await page.waitForTimeout(1200);
    const opened = await openPlayerOverlay(page);
    await page.waitForTimeout(1400);
    const before = await audioSnap(page);
    await page.waitForTimeout(2200);
    const after = await audioSnap(page);
    report.checks.playerAudio = {
      ...report.checks.playerAudio, overlayOpened: opened,
      before, after, advanced: !!after && after.currentTime > before.currentTime + 1.0,
      readyState4: after?.readyState === 4, paused: after?.paused, error: after?.error || null,
      title: await page.locator('.pk-p-song-title').first().innerText().catch(() => ''),
      lyricLines: await page.locator('.pk-p-lyrics-track .pk-lyric-line').count(),
    };

    // ---- 滚轮 ----
    const vp = page.locator('.pk-p-lyrics-viewport').first();
    const box = await vp.boundingBox();
    const state = () => page.evaluate(() => {
      const v = document.querySelector('.pk-p-lyrics-viewport');
      const tr = document.querySelector('.pk-p-lyrics-track');
      const back = document.querySelector('.pk-back-current');
      return {
        manual: v ? v.getAttribute('data-pk-manual-offset') : null,
        transform: tr ? tr.style.transform : null,
        backShown: back ? back.classList.contains('show') : null,
        backOpacity: back ? getComputedStyle(back).opacity : null,
        backText: back ? back.textContent.trim() : null,
        activeIdx: document.querySelector('.pk-p-lyrics-track .pk-lyric-line.active')?.getAttribute('data-pk-line-index') ?? null,
        winScrollY: window.scrollY,
      };
    });
    const wheelLog = [];
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const s0 = await state();
      wheelLog.push({ step: 'start', ...s0 });
      for (let i = 1; i <= 4; i++) {
        await page.mouse.wheel(0, 120);
        await page.waitForTimeout(160);
        wheelLog.push({ step: 'down' + i, ...(await state()) });
      }
      await page.mouse.wheel(0, -120);
      await page.waitForTimeout(160);
      wheelLog.push({ step: 'up1', ...(await state()) });
      await page.screenshot({ path: `${OUT5}/r5-online-wheel-browsed.png` });
      // 点「回到当前行 ↓」
      const backBtn = page.locator('.pk-back-current').first();
      const backVisible = await backBtn.isVisible().catch(() => false);
      if (backVisible) { await backBtn.click({ force: true }); await page.waitForTimeout(400); }
      const afterClick = await state();
      // 再滚一次并等 3.3s 看自动归位
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(200);
      const wheeledAgain = await state();
      await page.waitForTimeout(3300);
      const afterAuto = await state();
      report.checks.wheel = {
        box, wheelLog, backVisible,
        afterClickBack: afterClick, wheeledAgain, afterAuto,
        manualChanged: wheelLog.length >= 5 && wheelLog[0].manual !== wheelLog[4].manual,
        windowNotScrolled: wheelLog.every((w) => w.winScrollY === 0),
        backButtonShown: wheelLog[4].backShown === true,
        backButtonText: wheelLog[4].backText,
        resetByButton: afterClick.backShown === false && (afterClick.manual === '0' || afterClick.manual === null || afterClick.manual === wheelLog[0].manual),
        autoResumed: afterAuto.backShown === false && (afterAuto.manual === wheelLog[0].manual || afterAuto.manual === '0'),
      };
    }

    // ---- 偏移三档 + Esc ----
    const trig = page.locator('.pk-offset-trigger').first();
    await trig.waitFor({ state: 'visible', timeout: 10000 });
    const txt = async () => (await trig.textContent()).trim();
    const offset = { initial: await txt() };
    await trig.click(); await page.waitForTimeout(450);
    offset.menuOpen = await page.locator('.pk-offset-menu').first().isVisible().catch(() => false);
    await page.locator('[data-pk-offset-action="minus"]').click(); await page.waitForTimeout(400);
    offset.afterMinus = await txt();
    offset.menuStaysOpenAfterPick = await page.locator('.pk-offset-menu').first().isVisible().catch(() => false);
    await page.locator('[data-pk-offset-action="plus"]').click(); await page.waitForTimeout(400);
    offset.afterMinusThenPlus = await txt();
    await page.locator('[data-pk-offset-action="plus"]').click(); await page.waitForTimeout(400);
    offset.afterPlus = await txt();
    offset.menuItems = [...new Set((await page.locator('.pk-offset-menu').first().innerText()).split('\n').map((s) => s.trim()).filter(Boolean))];
    // Esc 只关菜单，不关播放页
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    offset.menuOpenAfterEsc = await page.locator('.pk-offset-menu').first().isVisible().catch(() => false);
    offset.playerStillOpenAfterEsc = await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'));
    offset.focusAfterEsc = await page.evaluate(() => (document.activeElement && document.activeElement.getAttribute('data-pk-offset-trigger')) || document.activeElement?.tagName || '');
    // 菜单已关后，偏移值仍保留；再开菜单点归零
    await trig.click(); await page.waitForTimeout(400);
    await page.locator('[data-pk-offset-action="reset"]').click(); await page.waitForTimeout(400);
    offset.afterReset = await txt();
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    offset.playerStillOpenAfterSecondEsc = await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'));
    // 菜单关着时按 Esc → 关播放页
    await page.keyboard.press('Escape'); await page.waitForTimeout(700);
    offset.playerOpenAfterPlainEsc = await page.evaluate(() => !!document.querySelector('.pk-overlay-page.active'));
    report.checks.offset3 = offset;
    report.checks.playerAudio.jsErrors = h.jsErrors.filter((x) => !/Failed to load resource/.test(x)).slice(0, 6);
  }
  await ctx.close();
} catch (e) { report.errors.push('wheel/offset: ' + String(e && e.stack || e).slice(0, 400)); }

// ---------- D. 切歌预取：「正在切换」提示 + 延迟提交 ----------
try {
  const { ctx, page, h } = await newPage(browser);
  let resolveCount = 0;
  await page.route('**/api/pickup/playback/resolve', async (route) => {
    resolveCount++;
    if (resolveCount >= 2) await sleep(2600);
    await route.continue();
  });
  await openSearch(page, '周杰伦 晴天');
  const first = await playFirstPlayable(page);
  if (first.ok) {
    await page.waitForTimeout(1200);
    await openPlayerOverlay(page);
    await page.waitForTimeout(600);
    const snap = () => page.evaluate(() => {
      const a = document.querySelector('audio[data-pickup-audio="main"]');
      const attr = (el) => el ? { visible: el.getAttribute('data-pk-switching-visible'), pending: el.getAttribute('data-pk-switching-pending'), target: el.getAttribute('data-pk-switching-target'), text: el.getAttribute('data-pk-switching-text') } : null;
      return {
        dockTitle: document.querySelector('.pk-bb-title .pk-ellipsis')?.textContent || document.querySelector('.pk-bb-title')?.innerText || '',
        dockArtist: document.querySelector('.pk-bb-artist')?.innerText || '',
        dock: attr(document.querySelector('[data-pk-switching-hint="dock"]')),
        playerTitle: document.querySelector('.pk-p-song-title')?.textContent || '',
        playerNote: document.querySelector('.pk-p-src-note')?.innerText || '',
        playerSw: attr(document.querySelector('[data-pk-switching-hint="player"]')),
        audio: a ? { t: +a.currentTime.toFixed(2), paused: a.paused, rs: a.readyState, err: a.error ? a.error.code : null } : null,
      };
    });
    const before = await snap();
    // 点第 2 行（resolve 被延迟 2.6s）
    await page.locator('.pk-st-row').nth(1).click({ force: true });
    const tl = [];
    const t0 = Date.now();
    while (Date.now() - t0 < 7000) {
      const s = await snap(); s.dt = Date.now() - t0; tl.push(s);
      await page.waitForTimeout(120);
    }
    const hintFrames = tl.filter((f) => f.dock && f.dock.visible === '1');
    const commitIdx = tl.findIndex((f) => f.dockTitle && f.dockTitle !== before.dockTitle && f.dockTitle !== '点击任意歌曲开始播放');
    const commit = commitIdx >= 0 ? tl[commitIdx] : null;
    const after = tl[tl.length - 1];
    report.checks.switchHint = {
      before, resolveCalls: resolveCount,
      firstHintAtDt: hintFrames[0]?.dt ?? null,
      hintFrames: hintFrames.length,
      hintInDockArtist: hintFrames.some((f) => (f.dockArtist || '').includes('正在切换 →《')),
      hintInPlayerSrcNote: hintFrames.some((f) => (f.playerNote || '').includes('正在切换 →《')),
      hintTexts: [...new Set(hintFrames.map((f) => f.dock?.text))].slice(0, 3),
      titleUnchangedDuringHint: hintFrames.every((f) => f.dockTitle === before.dockTitle),
      playerTitleUnchangedDuringHint: hintFrames.every((f) => f.playerTitle === before.playerTitle),
      oldAudioPlayingDuringHint: hintFrames.length ? hintFrames.every((f) => f.audio && !f.audio.paused) : false,
      pendingDuringHint: hintFrames.every((f) => f.dock && f.dock.pending === '1'),
      commitAtDt: commit?.dt ?? null,
      after: { dockTitle: after.dockTitle, dockArtist: after.dockArtist, dock: after.dock, playerTitle: after.playerTitle, playerSw: after.playerSw, audio: after.audio },
      hintSample: hintFrames.slice(0, 2).map((f) => ({ dt: f.dt, dockTitle: f.dockTitle, dockArtist: f.dockArtist, playerNote: f.playerNote, audio: f.audio })),
      streamResponses: h.streamResponses.slice(0, 4),
      jsErrors: h.jsErrors.filter((x) => !/Failed to load resource/.test(x)).slice(0, 6),
    };
    await page.screenshot({ path: `${OUT5}/r5-online-switch-commit.png` });
  }
  await ctx.close();
} catch (e) { report.errors.push('switchHint: ' + String(e && e.stack || e).slice(0, 400)); }

// ---------- E. 沉浸面板三页签真实切换 + 面板开着不隐身 ----------
try {
  const { ctx, page } = await newPage(browser);
  await openSearch(page, '刀马旦');
  const first = await playFirstPlayable(page);
  if (first.ok) {
    await page.waitForTimeout(1000);
    await openPlayerOverlay(page);
    await page.waitForTimeout(900);
    const entry = page.locator('[data-pk-action="enter-immersive"]').first();
    if (await entry.isVisible().catch(() => false)) await entry.click({ timeout: 8000 });
    else await page.locator('.pk-im-entry-lg, .pk-im-entry').first().click({ timeout: 8000 });
    await page.waitForSelector('.pk-im-page', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const panelBtn = page.locator('[data-pk-action="toggle-immersive-settings"]').first();
    await panelBtn.click({ timeout: 8000 });
    await page.waitForSelector('.pk-im-settings', { timeout: 12000 });
    await page.waitForTimeout(800);
    const tabs = [];
    for (const id of ['lyrics', 'subtitle', 'background']) {
      await page.locator(`[data-pk-panel-tab="${id}"]`).click();
      await page.waitForTimeout(450);
      tabs.push(await page.evaluate((tid) => {
        const panel = document.querySelector('.pk-im-settings');
        const body = panel?.querySelector('.pk-im-tab-body');
        const active = panel?.querySelector('.pk-im-tab.active');
        const rows = [...(body?.querySelectorAll('.pk-im-set-row') || [])].map((r) => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 48));
        const segs = [...(body?.querySelectorAll('.pk-im-seg-btn') || [])].map((b) => b.innerText.trim());
        return {
          tab: tid,
          panelActiveTab: panel?.getAttribute('data-pk-panel-active-tab'),
          activeTabText: active?.innerText.trim(),
          bodyTab: body?.getAttribute('data-pk-panel-body'),
          rowCount: rows.length, rows: rows.slice(0, 10), segButtons: segs.slice(0, 8),
        };
      }, id));
      if (id === 'subtitle') await page.screenshot({ path: `${OUT5}/r5-online-im-panel-subtitle.png` });
      if (id === 'background') await page.screenshot({ path: `${OUT5}/r5-online-im-panel-background.png` });
    }
    // 面板开着：静止 4.2s 不应隐身
    await page.mouse.move(400, 300);
    await page.waitForTimeout(4200);
    const panelOpenIdle = await page.evaluate(() => ({
      panelOpen: !!document.querySelector('.pk-im-settings'),
      cls: document.querySelector('.pk-im-page')?.className || '',
      idleAttr: document.querySelector('.pk-im-page')?.getAttribute('data-pk-im-idle'),
      btnsOpacity: document.querySelector('.pk-im-btns') ? getComputedStyle(document.querySelector('.pk-im-btns')).opacity : null,
    }));
    // 关面板后静止 → 隐身
    await panelBtn.click();
    await page.waitForTimeout(300);
    await page.mouse.move(420, 320);
    await page.waitForTimeout(4400);
    const closedIdle = await page.evaluate(() => ({
      panelOpen: !!document.querySelector('.pk-im-settings'),
      cls: document.querySelector('.pk-im-page')?.className || '',
      idleAttr: document.querySelector('.pk-im-page')?.getAttribute('data-pk-im-idle'),
      btnsOpacity: document.querySelector('.pk-im-btns') ? getComputedStyle(document.querySelector('.pk-im-btns')).opacity : null,
    }));
    report.checks.immersiveTabs = { tabs, panelOpenIdle, closedIdle };
  }
  await ctx.close();
} catch (e) { report.errors.push('immersiveTabs: ' + String(e && e.stack || e).slice(0, 400)); }

// ---------- F. 窄屏 390 与 360：无横向滚动 + 播放页歌词不叠封面 ----------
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
    // 播放页
    await openSearch(page, '刀马旦');
    const first = await playFirstPlayable(page);
    let player = null;
    if (first.ok) {
      await page.waitForTimeout(1800);
      await openPlayerOverlay(page);
      await page.waitForTimeout(1600);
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
          innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
          noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
          vp: vpR, col: r(col), cover: covR,
          lyricsOverlapCover: !!(vpR && covR && vpR.top < covR.bottom - 2),
          gapCoverToLyrics: vpR && covR ? vpR.top - covR.bottom : null,
          overflowingOverlayEls: overlays,
          bodyScrollH: body ? body.scrollHeight : null, vh: window.innerHeight,
          title: document.querySelector('.pk-p-song-title')?.textContent || '',
        };
      });
      await page.screenshot({ path: `${OUT5}/r5-online-m${vw}-player.png` });
    }
    report.checks['mobile' + vw] = { home, player, played: first.ok };
  } catch (e) { report.errors.push('mobile' + vw + ': ' + String(e && e.stack || e).slice(0, 300)); }
  await ctx.close();
}

report.finishedAt = new Date().toISOString();
fs.writeFileSync(OUTJSON, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ checks: Object.keys(report.checks), errors: report.errors }, null, 2));
await browser.close();
