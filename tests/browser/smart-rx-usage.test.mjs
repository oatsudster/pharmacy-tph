// Smart Pharmacy (lib/smart-rx.js): วิธีใช้ที่เขียนต่างกันแต่ความหมายเท่ากัน ไม่ขึ้น 🔁 เปลี่ยนวิธีใช้
// ผู้ใช้แจ้ง 2026-12-09: omeprazole ขึ้น "เปลี่ยนวิธีใช้ 1 x 1 ac→1 x 1 ac" หลายรายในวันเดียว — HOSxP มีรหัสวิธีใช้
//   "รับประทานครั้ง 1 เม็ด วันละ 1 เวลา  ก่อนอาหาร เช้า" (ขาด "ละ") กับ "รับประทาน 1 เม็ด วันละ 1 ครั้ง ก่อนอาหารเช้า"
// ข้อมูลสมมติ บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('Smart Pharmacy: "รับประทานครั้ง 1 เม็ด วันละ 1 เวลา" = "รับประทาน 1 เม็ด วันละ 1 ครั้ง" ไม่นับเปลี่ยนวิธีใช้ · เปลี่ยนจริงยังจับได้', async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'clinic.html')).href); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const om = usage => ({ icode: '1000223', name: 'OMEPRAZOLE(losec/miracid)', strength: '20 mg.', units: 'เม็ด', form: 'CAPSULE', qty: 113, usage });
      const am = usage => ({ icode: '1490004', name: 'Amlodipine', strength: '5 mg.', units: 'เม็ด', form: 'TABLETS', qty: 113, usage });
      const run = (todayUse, prevUse, mk = om) => tphSmartRx.analyze({ today: [mk(todayUse)],
        visits: [{ vn: '690819000001', date: '2026-08-19', drugs: [mk(prevUse)] }] }).changes.map(c => c.type);
      return {
        newToOld: run('รับประทาน 1 เม็ด วันละ 1 ครั้ง ก่อนอาหารเช้า', 'รับประทานครั้ง 1 เม็ด วันละ 1 เวลา  ก่อนอาหาร เช้า'),
        oldToNew: run('รับประทานครั้ง 1 เม็ด วันละ 1 เวลา  ก่อนอาหาร เช้า', 'รับประทาน 1 เม็ด วันละ 1 ครั้ง ก่อนอาหารเช้า'),
        realUp: run('รับประทาน 1 เม็ด วันละ 2 ครั้ง ก่อนอาหารเช้า เย็น', 'รับประทานครั้ง 1 เม็ด วันละ 1 เวลา  ก่อนอาหาร เช้า'),
        realUsage: run('รับประทาน 1 เม็ด วันละ 1 ครั้ง ก่อนนอน', 'รับประทาน 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า', am),
      };
    });
    assert.deepEqual(r.newToOld, []);
    assert.deepEqual(r.oldToNew, []);
    assert.deepEqual(r.realUp, ['up']);
    assert.deepEqual(r.realUsage, ['usage']);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
