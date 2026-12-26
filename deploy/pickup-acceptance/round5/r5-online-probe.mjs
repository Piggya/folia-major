// 拾音第五轮 · 上线外网回归探针（真实浏览器，headless Chrome + --mute-audio）
// 目标：https://music.xyspace.asia  —— 验收以真实出声为准（读 audio.currentTime 是否推进），不以接口 200 代替出声。
// 覆盖：真实出声 / Dock 拟态玻璃(Q2=B) / 歌词偏移三档(Q5/Q6) / 沉浸三页签与 3.5s 隐身(Q8/Q9) /
//       窄屏 390 搜索框与 mini 条(QM1/QM2) 与 M-01 歌词不叠封面 / 明暗双主题。
import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'https://music.xyspace.asia';
const OUT = 'C:/Users/杨清/trackferry-upgrade/pickup-work/evidence/online/round5';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { startedAt: new Date().toISOString(), base: BASE, checks: {}, errors: [] };
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});

async function dismissLogin(page) {
  await sleep(2500);
  try {
    const modal = page.locator('.pk-login-modal, .pk-login-wrap, [data-pk-login]').first();
    if (await modal.isVisible().catch(() => false)) {
      await page.keyboard.press('Escape');
      await sleep(600);
      const skip = page.getByText(/跳过|稍后|关闭|关闭登录/).first();
      if (await skip.isVisible().catch(() => false)) await skip.click().catch(() => {});
      await sleep(600);
      report.checks.loginModalDismissed = true;
    } else {
      report.checks.loginModalDismissed = false;
    }
  } catch (e) { report.errors.push('dismissLogin: ' + e.message); }
}

async function setTheme(page, theme) {
  await page.evaluate((t) => { try { localStorage.setItem('pickup_theme_mode', t); } catch (e) {} }, theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
}

async function gotoSearch(page, kw) {
  await page.goto(`${BASE}/?page=search&kw=${encodeURIComponent(kw)}&splash=0`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#pickupStage', { timeout: 30000 }).catch(() => {});
  await dismissLogin(page);
  for (let k = 0; k < 25; k++) {
    if (await page.locator('.pk-st-row').count() > 0) break;
    await page.waitForTimeout(800);
  }
  await page.waitForTimeout(800);
}

// ---------- A. 真实出声 ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const apiCalls = [];
  page.on('response', (r) => { if (r.url().includes('/api/pickup/playback/')) apiCalls.push({ url: r.url().replace(BASE, ''), status: r.status() }); });
  try {
    await gotoSearch(page, '刀马旦');
    const rows = await page.locator('.pk-st-row').count();
    report.checks.searchRows = rows;
    await page.locator('.pk-st-row').first().click({ timeout: 15000 });
    await page.waitForTimeout(1200);
    try {
      const audio = page.locator('audio[data-pickup-audio="main"], audio').first();
      await audio.waitFor({ state: 'attached', timeout: 20000 });
      const snaps = [];
      for (let i = 0; i < 6; i++) {
        const s = await page.evaluate(() => {
          const list = Array.from(document.querySelectorAll('audio'));
          const a = document.querySelector('audio[data-pickup-audio="main"]') || list.find((x) => !x.paused && x.currentTime > 0) || list[0];
          return a ? { t: a.currentTime, paused: a.paused, rs: a.readyState, src: a.currentSrc, deck: a.getAttribute('data-pickup-audio') || a.getAttribute('data-playback-deck'), err: a.error ? a.error.code : null, audioCount: list.length } : null;
        });
        snaps.push(s);
        await page.waitForTimeout(900);
      }
      const ok = snaps.filter(Boolean);
      report.checks.audio = {
        samples: ok.length, advanced: ok.length > 1 ? ok[ok.length - 1].t > ok[0].t + 0.5 : false,
        firstT: ok.length ? ok[0].t : null, lastT: ok.length ? ok[ok.length - 1].t : null,
        readyState: ok.length ? ok[ok.length - 1].rs : null, paused: ok.length ? ok[ok.length - 1].paused : null,
        deck: ok.length ? ok[ok.length - 1].deck : null, err: ok.length ? ok[ok.length - 1].err : null,
        audioCount: ok.length ? ok[ok.length - 1].audioCount : null,
        src: ok.length ? (ok[ok.length - 1].src || '').slice(0, 120) : null, apiCalls: apiCalls.slice(0, 6),
      };
    } catch (e) { report.errors.push('audio: ' + e.message); }
    // ---------- C. 歌词偏移三档 ----------
    try {
      const trig = page.locator('.pk-offset-trigger').first();
      await trig.waitFor({ timeout: 15000 });
      const trigInfo = await trig.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { text: el.textContent.trim(), fontSize: cs.fontSize, opacity: cs.opacity, bg: cs.backgroundColor, border: cs.borderTopWidth, borderStyle: cs.borderTopStyle };
      });
      await trig.click();
      await page.waitForTimeout(500);
      const menu = page.locator('.pk-offset-menu').first();
      const menuVisible = await menu.isVisible().catch(() => false);
      const items = await page.locator('.pk-offset-opt, .pk-offset-menu button, .pk-offset-menu *').allInnerTexts();
      const uniq = [...new Set(items.map((s) => s.trim()).filter(Boolean))].filter((s) => s.length < 12);
      const menuRect = await menu.boundingBox().catch(() => null);
      const trigRect = await trig.boundingBox().catch(() => null);
      report.checks.offset = {
        trigger: trigInfo, menuVisible, items: uniq,
        menuAbove: !!(menuRect && trigRect && menuRect.y + menuRect.height <= trigRect.y + 2),
        menuRect, trigRect,
      };
      const plus = page.getByText('+0.1', { exact: true }).first();
      if (await plus.isVisible().catch(() => false)) {
        await plus.click();
        await page.waitForTimeout(500);
        report.checks.offset.afterPlus = (await trig.textContent()).trim();
        const zero = page.getByText('归零', { exact: true }).first();
        if (await zero.isVisible().catch(() => false)) { await zero.click(); await page.waitForTimeout(400); }
        report.checks.offset.afterZero = (await trig.textContent()).trim();
      }
    } catch (e) { report.errors.push('offset: ' + e.message); }
    // ---------- D. 沉浸层：三页签 + 6 项调项 + 3.5s 隐身 ----------
    try {
      const entry = page.locator('[data-pk-action="enter-immersive"], .pk-im-entry, .pk-im-entry-lg').first();
      await entry.click({ timeout: 10000 });
      await page.waitForSelector('.pk-im-page', { timeout: 20000 });
      await page.waitForTimeout(1500);
      const tabs = await page.locator('.pk-im-tabs .pk-im-tab, .pk-im-tab').allInnerTexts();
      const rows = await page.locator('.pk-im-set-row').allInnerTexts();
      const segBtns = await page.locator('.pk-im-seg-btn').allInnerTexts();
      report.checks.immersive = { tabs: tabs.map((t) => t.trim()).filter(Boolean), setRows: rows.map((t) => t.trim()).filter(Boolean).slice(0, 12), segButtons: segBtns.map((t) => t.trim()).filter(Boolean).slice(0, 12) };
      await page.screenshot({ path: `${OUT}/r5-online-immersive-dark.png` });
      const bottom = page.locator('.pk-im-bottom').first();
      const idleBefore = await bottom.evaluate((el) => getComputedStyle(el).opacity).catch(() => null);
      await page.waitForTimeout(4500);
      const idleAfter = await bottom.evaluate((el) => getComputedStyle(el).opacity).catch(() => null);
      await page.mouse.move(700, 400);
      await page.mouse.move(720, 420);
      await page.waitForTimeout(700);
      const wake = await bottom.evaluate((el) => getComputedStyle(el).opacity).catch(() => null);
      report.checks.immersiveIdle = { before: idleBefore, afterIdle: idleAfter, afterWake: wake, hidden: idleAfter !== null && Number(idleAfter) < 0.2, woke: wake !== null && Number(wake) > 0.5 };
      await page.screenshot({ path: `${OUT}/r5-online-immersive-wake.png` });
    } catch (e) { report.errors.push('immersive: ' + e.message); }
    // ---------- B. Dock 拟态玻璃（Q2=B）----------
    try {
      const dock = await page.locator('.pk-bottombar').first().evaluate((el) => {
        const cs = getComputedStyle(el);
        const before = getComputedStyle(el, '::before');
        return { bg: cs.backgroundColor, backdrop: cs.backdropFilter, webkitBackdrop: cs.webkitBackdropFilter, sheenBg: before.backgroundImage.slice(0, 160), sheenOpacity: before.opacity };
      });
      report.checks.dockDark = dock;
    } catch (e) { report.errors.push('dock: ' + e.message); }
    await page.screenshot({ path: `${OUT}/r5-online-player-dark.png` });
    await ctx.close();
  } catch (e) { report.errors.push('main: ' + e.message); }
}

// ---------- E/F. 明暗主题 + 窄屏 390 ----------
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  try {
    await page.goto(`${BASE}/?splash=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await dismissLogin(page);
    await setTheme(page, theme);
    await page.waitForTimeout(1500);
    const dock = await page.locator('.pk-bottombar').first().evaluate((el) => {
      const cs = getComputedStyle(el);
      const before = getComputedStyle(el, '::before');
      return { bg: cs.backgroundColor, backdrop: cs.backdropFilter, sheenOpacity: before.opacity, sheenBg: before.backgroundImage.slice(0, 140) };
    }).catch(() => null);
    report.checks['dock_' + theme] = dock;
    await page.screenshot({ path: `${OUT}/r5-online-home-${theme}.png` });
  } catch (e) { report.errors.push('theme' + theme + ': ' + e.message); }
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  try {
    await page.goto(`${BASE}/?splash=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    await dismissLogin(page);
    const scroll = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    const sb = await page.locator('.pk-search-box').first().boundingBox().catch(() => null);
    const topbar = await page.locator('.pk-topbar').first().boundingBox().catch(() => null);
    const mini = await page.locator('.pk-bottombar').first().boundingBox().catch(() => null);
    report.checks.mobile = {
      scrollW: scroll.scrollW, innerW: scroll.innerW, noHScroll: scroll.scrollW <= scroll.innerW + 1,
      searchBox: sb, topbar, dock: mini, searchH: sb ? sb.height : null, searchW: sb ? sb.width : null,
      dockH: mini ? mini.height : null, brandVisible: await page.locator('.pk-m-brand').first().isVisible().catch(() => null),
    };
    await page.screenshot({ path: `${OUT}/r5-online-m390-home.png` });
    // 打开播放页测 M-01：歌词视口不得溢出叠封面
    try {
      await page.goto(`${BASE}/?page=search&kw=刀马旦&splash=0`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2500);
      await dismissLogin(page);
      for (let k = 0; k < 20; k++) { if (await page.locator('.pk-st-row').count() > 0) break; await page.waitForTimeout(800); }
      await page.locator('.pk-st-row').first().click({ timeout: 12000 });
      await page.waitForTimeout(2500);
      const geo = await page.evaluate(() => {
        const body = document.querySelector('.pk-player-body');
        const vp = document.querySelector('.pk-p-lyrics-viewport');
        const col = document.querySelector('.pk-p-lyrics-col');
        const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width) }; };
        const cover = body ? r(body.firstElementChild) : null;
        return { vp: r(vp), col: r(col), cover, bodyScrollH: body ? body.scrollHeight : null, vh: window.innerHeight };
      });
      const overlap = !!(geo.vp && geo.cover && geo.vp.top < geo.cover.bottom - 2);
      report.checks.mobilePlayer = { ...geo, lyricsOverlapCover: overlap };
      await page.screenshot({ path: `${OUT}/r5-online-m390-player.png` });
    } catch (e) { report.errors.push('mobilePlayer: ' + e.message); }
  } catch (e) { report.errors.push('mobile: ' + e.message); }
  await ctx.close();
}

report.finishedAt = new Date().toISOString();
fs.writeFileSync(`${OUT}/r5-online-probe.json`, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ checks: report.checks, errors: report.errors }, null, 2));
await browser.close();
