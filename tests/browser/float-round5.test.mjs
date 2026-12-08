// หน้าต่างลอย (clinic.html): วันที่ใช้คำนวณ = วันถึงนัด +1 แต่ถ้าห่างจากเลข 5 ถัดไปไม่เกิน 2 วันให้ปัดเต็ม 5 (ผู้ใช้ขอ 2026-12-08)
// 113→115 · 114→115 · 118→120 · 168→170 · 112→113 ตามเดิม · ลงท้าย 5/0 ไม่บวกเพิ่ม 115→115 30→30 (2026-12-08) — ข้อมูลสมมติ (HN 9999xxx) บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('หน้าต่างลอย: ปัดจำนวนวันขึ้นเต็มเลข 5 เมื่อห่างไม่เกิน 2 วัน', async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'clinic.html')).href); await page.waitForTimeout(500);
    const r = await page.evaluate(async () => {
      const w = window.open('', 'fake-float-round5');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999005"><input id="fl-days" value="0"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'tech';
      const calc = {};
      for (const d of [0, 28, 29, 30, 56, 84, 112, 113, 114, 115, 118, 119, 168]) {
        w.document.getElementById('fl-days').value = d; calc[d] = floatCalcDays();
      }
      // คำนวณจริงในตาราง: amlodipine วันละ 1 เม็ด แพทย์ key 0 นัด 113 วัน → ต้องจ่าย 115
      const drugs = [{ icode: '9000001', name: 'AMLODIPINE', strength: '5 mg', units: 'เม็ด', form: 'TAB', qty: 0,
        usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า' }];
      tphHosxp.order = async () => ({ vn: '691208999005', drugs });
      const need = async (d, hn) => {
        w.document.getElementById('fl-days').value = d;
        w.document.getElementById('fl-hn').value = hn; lastBridge = { hn };
        dbOrderAt = 0; dbOrderHn = ''; await loadDbOrder(hn, '691208' + hn.slice(1));
        const tr = w.document.querySelector('#fl-result tr[data-key]');
        return tr ? tr.querySelector('td.need').textContent.trim() : '(no row)';
      };
      return { calc, n113: await need(113, '9999005'), n112: await need(112, '9999006') };
    });
    assert.deepEqual(r.calc, { 0: 0, 28: 30, 29: 30, 30: 30, 56: 57, 84: 85, 112: 113, 113: 115, 114: 115, 115: 115, 118: 120, 119: 120, 168: 170 });
    assert.match(r.n113, /^115\b/, 'นัด 113 วัน วันละ 1 เม็ด ต้องจ่าย 115');
    assert.match(r.n112, /^113\b/, 'นัด 112 วัน ยังจ่าย 113 ตามเดิม');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
