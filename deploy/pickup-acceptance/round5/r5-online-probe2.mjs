// 拾音第五轮 · 上线外网回归探针 2（聚焦：歌词偏移三档 + 沉浸调节面板三页签 + 3.5s 控件隐身）
import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'https://music.xyspace.asia';
const OUT = 'C:/Users/杨清/trackferry-upgrade/pickup-work/evidence/online/round5';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const report = { checks: {}, errors: [] };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

try {
  await page.goto(`${BASE}/?page=search&kw=${encodeURIComponent('刀马旦')}&splash=0`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  for (let k = 0; k < 25; k++) { if (await page.locator('.pk-st-row').count() > 0) break; await page.waitForTimeout(800); }
  await page.locator('.pk-st-row').first().click({ timeout: 15000 });
  await page.waitForTimeout(2500);

  // 打开播放页 overlay
  const bbMeta = page.locator('.pk-bb-meta').first();
  if (await bbMeta.isVisible().catch(() => false)) { await bbMeta.click(); await page.waitForTimeout(1600); }
  report.checks.playerOverlayOpen = await page.locator('.pk-overlay-page').first().isVisible().catch(() => false);

  // ---------- 歌词偏移三档 ----------
  try {
    const trig = page.locator('.pk-offset-trigger').first();
    await trig.waitFor({ state: 'visible', timeout: 12000 });
    const info = await trig.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { text: el.textContent.trim(), fontSize: cs.fontSize, opacity: cs.opacity, bg: cs.backgroundColor, border: cs.borderTopWidth + ' ' + cs.borderTopStyle };
    });
    await trig.click();
    await page.waitForTimeout(700);
    const menu = page.locator('.pk-offset-menu').first();
    const menuVisible = await menu.isVisible().catch(() => false);
    const items = [...new Set((await menu.innerText().catch(() => '')).split('\n').map((s) => s.trim()).filter(Boolean))];
    const menuRect = await menu.boundingBox().catch(() => null);
    const trigRect = await trig.boundingBox().catch(() => null);
    report.checks.offset = { trigger: info, menuVisible, items, menuAbove: !!(menuRect && trigRect && menuRect.y + menuRect.height <= trigRect.y + 2) };
    await page.screenshot({ path: `${OUT}/r5-online-offset-menu.png` });
    const plus = page.getByText('+0.1', { exact: true }).first();
    if (await plus.isVisible().catch(() => false)) { await plus.click(); await page.waitForTimeout(700); report.checks.offset.afterPlus = (await trig.textContent()).trim(); }
    const zero = page.getByText('归零', { exact: true }).first();
    if (await zero.isVisible().catch(() => false)) { await zero.click(); await page.waitForTimeout(700); report.checks.offset.afterZero = (await trig.textContent()).trim(); }
  } catch (e) { report.errors.push('offset: ' + e.message); }

  // ---------- 沉浸层：调节面板三页签 + 3.5s 隐身 ----------
  try {
    const entry = page.locator('[data-pk-action="enter-immersive"]').first();
    if (await entry.isVisible().catch(() => false)) await entry.click({ timeout: 8000 });
    else await page.locator('.pk-im-entry-lg, .pk-im-entry').first().click({ timeout: 8000 });
    await page.waitForSelector('.pk-im-page', { timeout: 20000 });
    await page.waitForTimeout(1600);
    const panelBtn = page.locator('[title^="歌词调节"]').first();
    await panelBtn.click({ timeout: 10000 });
    await page.waitForSelector('.pk-im-settings', { timeout: 12000 });
    await page.waitForTimeout(900);
    const tabs = (await page.locator('.pk-im-tab').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
    const rows = (await page.locator('.pk-im-set-row').allInnerTexts()).map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
    const seg = (await page.locator('.pk-im-seg-btn').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
    report.checks.immersivePanel = { tabs, rowCount: rows.length, rows: rows.slice(0, 16), segButtons: seg.slice(0, 12) };
    await page.screenshot({ path: `${OUT}/r5-online-immersive-panel.png` });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    const snap = () => page.evaluate(() => {
      const pg = document.querySelector('.pk-im-page');
      const op = {};
      for (const s of ['.pk-im-top-left', '.pk-im-top-right', '.pk-im-bar', '.pk-im-btns']) {
        const el = document.querySelector(s);
        op[s] = el ? getComputedStyle(el).opacity : null;
      }
      return { cls: pg ? pg.className : null, idleAttr: pg ? pg.getAttribute('data-pk-im-idle') : null, op };
    });
    await page.mouse.move(600, 300);
    await page.waitForTimeout(4600);
    const idle = await snap();
    await page.mouse.move(660, 340);
    await page.mouse.move(680, 360);
    await page.waitForTimeout(900);
    const woke = await snap();
    report.checks.immersiveIdle = { idle, woke };
    await page.screenshot({ path: `${OUT}/r5-online-immersive-idle.png` });
  } catch (e) { report.errors.push('immersive: ' + e.message); }
} catch (e) { report.errors.push('main: ' + e.message); }

fs.writeFileSync(`${OUT}/r5-online-probe2.json`, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
await browser.close();
