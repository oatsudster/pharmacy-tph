// หน้าต่างลอย (clinic.html): วันที่ใช้คำนวณ = วันถึงนัด +1 เสมอ ไม่ปัดเป็นเลขลงท้าย 5/0 แล้ว (ผู้ใช้ขอ 2026-12-24 ยกเลิกกติกาปัดของ 2026-12-08)
// 133→134 · 113→114 · 115→116 · 30→31 — ข้อมูลสมมติ (HN 9999xxx) บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('หน้าต่างลอย: จำนวนวันที่ใช้คำนวณ = วันถึงนัด +1 เสมอ ไม่ปัดเลข 5', async () => {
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
      const w = window.open('', 'fake-float-plus1');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999005"><input id="fl-days" value="0"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'tech';
      const calc = {};
      for (const d of [0, 28, 29, 30, 56, 84, 112, 113, 114, 115, 118, 119, 133, 168]) {
        w.document.getElementById('fl-days').value = d; calc[d] = floatCalcDays();
      }
      // คำนวณจริงในตาราง: amlodipine วันละ 1 เม็ด แพทย์ key 0 นัด 133 วัน → ต้องจ่าย 134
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
      return { calc, n133: await need(133, '9999005'), n115: await need(115, '9999006'), note: w.document.querySelector('.calc-note').textContent };
    });
    assert.deepEqual(r.calc, { 0: 0, 28: 29, 29: 30, 30: 31, 56: 57, 84: 85, 112: 113, 113: 114, 114: 115, 115: 116, 118: 119, 119: 120, 133: 134, 168: 169 });
    assert.match(r.n133, /^134\b/, 'นัด 133 วัน วันละ 1 เม็ด ต้องจ่าย 134 ไม่ใช่ 135');
    assert.match(r.n115, /^116\b/, 'นัด 115 วัน ลงท้าย 5 ก็ +1 = 116');
    assert.doesNotMatch(r.note, /เลข 5|5\/0/, 'คำอธิบายใต้ตารางต้องตรงกับกติกาใหม่');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
