// แท็บ 🧪 ผสมสารน้ำเฉพาะราย (2026-12-18) — พิมพ์ order แล้วแสดงวิธีผสมที่แนะนำ + ทางเลือกอื่น
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('ผสมสารน้ำ: order D10S → D5S ดึงออก 111 + 50%D 111 ml', async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
  try {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'rx-sticker.html')).href + '#iv'); await page.waitForTimeout(500);
    assert.ok(await page.locator('#view-iv').isVisible());
    await page.fill('#iv-order', 'D10S');
    const best = await page.locator('.iv-best').innerText();
    assert.match(best, /D-5-S/);
    assert.match(best, /ดึงสารน้ำออก 111 ml/);
    assert.match(best, /50% Dextrose 111 ml/);
    assert.equal(await page.locator('.iv-tbl tr').count(), 3);   // หัวตาราง + D5S + NSS
    // กดแถว NSS → วิธีผสมเปลี่ยน
    await page.locator('.iv-tbl tr').nth(2).click();
    assert.match(await page.locator('.iv-best').innerText(), /50% Dextrose 200 ml/);
    // ชดเชย NaCl → มีคอลัมน์ 3% NaCl
    await page.check('#iv-nafix');
    assert.match(await page.locator('.iv-tbl').innerText(), /3% NaCl/);
    await page.fill('#iv-order', 'D10 LRS');
    assert.match(await page.locator('#iv-parse').innerText(), /อ่านชนิดสารน้ำ/);
    if (process.env.SHOT) { await page.fill('#iv-order', 'D12%NSS'); await page.uncheck('#iv-nafix'); await page.locator('#view-iv').screenshot({ path: process.env.SHOT }); }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
