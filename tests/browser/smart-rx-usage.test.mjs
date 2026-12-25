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

// ผู้ใช้แจ้ง 2026-12-25: SeRoflo MDI ขึ้น "เปลี่ยนวิธีใช้ 2 puff bid→2 puff bid" — HOSxP มีรหัสวิธีใช้ 2 puff bid สองข้อความ
//   วิธีใช้ที่ย่อได้ตัวย่อเดียวกัน = วิธีใช้เดิม (ทุกยา ไม่ใช่แค่ยาพ่น) · ย่อไม่ได้ = เทียบข้อความเหมือนเดิม
test('Smart Pharmacy: ตัวย่อวิธีใช้เหมือนกัน (2 puff bid→2 puff bid) ไม่นับเปลี่ยนวิธีใช้ · จำนวนพ่น/มื้อ/หมายเหตุเปลี่ยนยังจับได้', async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
    for (const file of ['clinic.html', 'rx-sticker.html']) {
      const page = await ctx.newPage();
      await page.goto(pathToFileURL(path.join(ROOT, file)).href); await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        const D = {
          sero: { icode: '1540011', name: 'SeRoflo   (MDI)', strength: '25/125 mcg./dose', units: 'หลอด', form: 'INHALER', qty: 1 },
          caco: { icode: '1000060', name: 'calcium carbonate', strength: '1 gm.', units: 'เม็ด', form: 'TABLETS', qty: 90 },
          mixt: { icode: '1000190', name: 'Mixtard (ขวด)', strength: '100 iu/ml', units: 'ขวด', form: 'INJECTION', qty: 1 },
        };
        const run = (k, prevUse, todayUse) => tphSmartRx.analyze({ today: [{ ...D[k], usage: todayUse }],
          visits: [{ vn: '690819000001', date: '2026-08-19', drugs: [{ ...D[k], usage: prevUse }] }] }).changes.map(c => c.type);
        const A = 'กดพ่นยาทางปาก  2 ที แต่ละครั้งเว้นช่วงห่าง 3 นาที วันละ 2 เวลา เช้า-เย็น', B = 'พ่นทางปาก 2 ที วันละ 2 ครั้ง เช้า เย็น';
        return {
          same: [run('sero', A, B), run('sero', B, A),
            run('sero', 'สูดลมหายใจเข้าทางปากพร้อมกดยา 1 ครั้ง วันละ 2 เวลา เช้า-เย็น', 'พ่นทางปาก 1 ที วันละ 2 ครั้ง เช้า เย็น'),
            run('caco', 'รับประทาน ครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น', 'รับประทาน 1 เม็ด วันละ 3 ครั้ง หลังอาหารเช้า กลางวัน เย็น'),
            run('mixt', 'ฉีดเข้าใต้ผิวหนัง ก่อนอาหาร เช้า 20 ยูนิต เย็น 12 ยูนิต', 'ฉีดเข้าใต้ผิวหนัง 20 ยูนิต ก่อนอาหารเช้า 12 ยูนิต ก่อนอาหารเย็น')],
          changed: [run('sero', A, 'พ่นทางปาก 1 ที วันละ 2 ครั้ง เช้า เย็น'),
            run('sero', 'พ่นทางปาก 1 ที วันละ 2 ครั้ง เช้า เย็น', 'พ่นทางปาก 1 ที วันละ 1 ครั้ง ก่อนนอน'),
            run('sero', A, A + ' Via Spacer'),
            run('mixt', 'ฉีดเข้าใต้ผิวหนัง ก่อนอาหาร เช้า 20 ยูนิต เย็น 12 ยูนิต', 'ฉีดเข้าใต้ผิวหนัง 20 ยูนิต ก่อนอาหารเช้า 14 ยูนิต ก่อนอาหารเย็น')].map(x => x.length),
        };
      });
      assert.deepEqual(r.same, [[], [], [], [], []], file);
      assert.deepEqual(r.changed, [1, 1, 1, 1], file);
      await page.close();
    }
  } finally { await browser.close(); }
});

// พบตอนตรวจ 2026-12-25 (ผู้ใช้ยืนยันให้แก้): ยาพ่นแก้หอบ "เวลาเหนื่อย, หอบ" = ใช้เมื่อมีอาการ เหมือน "เวลามีอาการหอบ" — เดิมขึ้น 🆕 ยาใหม่
//   แก้เฉพาะการเทียบกับ visit ก่อน — isChronic เดิม (ติ๊กสติกเกอร์ยาเดิม MR / บอท /med) ต้องไม่เปลี่ยน
test('Smart Pharmacy: ยาพ่นแก้หอบ "เวลาเหนื่อย, หอบ" ไม่ขึ้นยาใหม่/หยุดยา · ยาพ่นใช้ประจำที่เพิ่มใหม่ยังขึ้น', async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(path.join(ROOT, 'clinic.html')).href); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const amlo = { icode: '1490004', name: 'Amlodipine', strength: '5 mg.', units: 'เม็ด', form: 'TABLETS', qty: 113, usage: 'รับประทาน 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า' };
      const bero = usage => ({ icode: '1540099', name: 'BERODUAL ( MDI ) inh', strength: '', units: 'หลอด', form: 'INHALER', qty: 1, usage });
      const run = (prev, today) => tphSmartRx.analyze({ today: [amlo, ...today], visits: [{ vn: '690819000001', date: '2026-08-19', drugs: [amlo, ...prev] }] }).changes.map(c => c.type);
      const P1 = 'สูดลมหายใจเข้าทางปากพร้อมกดยา 1 ครั้ง ทุก 4 ชั่วโมง เวลามีอาการหอบ', P2 = 'พ่นทางปาก 1 ที ทุก 4 ชั่วโมง เวลาเหนื่อย, หอบ';
      return {
        toNew: run([bero(P1)], [bero(P2)]), toOld: run([bero(P2)], [bero(P1)]),
        regular: run([], [bero('พ่นทางปาก 1 ที วันละ 2 ครั้ง เช้า เย็น')]),
        chronic: tphSmartRx.isChronic(bero(P2)),
      };
    });
    assert.deepEqual(r, { toNew: [], toOld: [], regular: ['new'], chronic: true });
  } finally { await browser.close(); }
});
