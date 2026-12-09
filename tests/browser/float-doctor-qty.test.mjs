// หน้าต่างลอย (clinic.html): ทุกยาเม็ดคำนวณจากวันนัด − ยาเหลือ ไม่สนจำนวนที่แพทย์ key มาเอง
// ประวัติ: 2026-12-04 เคยให้ "แพทย์ใส่จำนวนมาเอง = ไม่ปรับถึงนัด" → 2026-12-09 ผู้ใช้ขอยกเลิก (แพทย์ key เกินนัด/ไม่ตรงนัด
//   หน้าต่างลอยกลับบอกว่าไม่ต้องแก้ ทั้งที่ต้องปรับตามวันนัดคนไข้) — เทสต์เดิมของกฎนั้นถูกแทนด้วยเทสต์ล่างสุด
// ข้อมูลสมมติ (HN 9999xxx) บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';


// หน้าต่างเภสัชกรจ่ายยา: จำนวนในใบสั่งเป็นของ จพ. ที่ปรับมาแล้ว (ไม่ใช่ของแพทย์) → คำนวณ + แยก prepack ซอง/ขวด เหมือนเดิม (ผู้ใช้ขอ 2026-12-04)
test('หน้าต่างเภสัชกร: ยาที่มีจำนวนมาแล้วยังคำนวณควรได้ + แยก prepack (Sodamint/Ferrous) เหมือนเดิม', async () => {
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
      const drugs = [
        { icode: '9000011', name: 'SODAMINT (Sodium bicarbonate)', strength: '300 mg', units: 'เม็ด', form: 'TAB', qty: 186, usage: 'รับประทานครั้งละ 2 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น' },
        { icode: '9000012', name: 'FERROUS FUMARATE', strength: '200 mg', units: 'เม็ด', form: 'TAB', qty: 31, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า' },
      ];
      tphHosxp.order = async () => ({ vn: '691204999002', drugs });
      const w = window.open('', 'fake-float-rph');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999002"><input id="fl-days" value="30"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'rph';
      lastBridge = { hn: '9999002' };
      dbOrderAt = 0; dbOrderHn = '';
      await loadDbOrder('9999002', '691204999002');
      return [...w.document.querySelectorAll('#fl-result tr[data-key]')].map(tr => ({
        name: tr.querySelector('td.drug').childNodes[0].textContent,
        need: tr.querySelector('td.need').textContent.trim(),
        pd: !!tr.querySelector('.pd'),
        tag: (tr.querySelector('.tag') || {}).textContent || '',
      }));
    });
    const by = n => r.find(x => x.name.includes(n));
    assert.equal(r.length, 2);
    assert.equal(by('SODAMINT').pd, true);
    assert.doesNotMatch(by('SODAMINT').tag, /แพทย์ใส่/);
    assert.match(by('SODAMINT').need, /1 ขวด \+ 2 ซอง \+ 20 เม็ด/);   // 30×6 = 180 = 100 + 2×30 + 20 (นัดลงท้าย 0 ไม่ +1 ผู้ใช้ขอ 2026-12-08 เดิม 186)
    assert.equal(by('FERROUS').pd, true);
    assert.match(by('FERROUS').need, /^1 ซอง(?! \+)/);               // 30 = 1 ซอง (นัดลงท้าย 0 ไม่ +1 ผู้ใช้ขอ 2026-12-08 เดิม 31)
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// HN จริง 2026-12-09 (ข้อมูลสมมติแทน): losec เหลือ 20 เม็ด แพทย์ key 113 มาเองตามนัด → ต้องปรับ ไม่ใช่ "ตามแพทย์"
//   นัด 113 วัน → คิด 115 วัน (ปัดเต็มเลข 5 ถ้าห่าง ≤ 2 วัน) − เหลือ 20 = 95 · แพทย์ key เกินนัด (amlodipine 200) ก็ปรับลง
//   cetirizine 10 ที่แพทย์ใส่มา ก็คำนวณตามนัดเหมือนยาเม็ดอื่น (มีช่องใช้/วัน ให้ จพ. ลบ/แก้เองได้)
for (const mode of ['tech', 'rph']) {
  test(`หน้าต่างลอย ${mode}: ยาที่แพทย์ key จำนวนมาเองคำนวณตามนัด − ยาเหลือ (ยกเลิกกฎ "ตามแพทย์" 2026-12-09)`, async () => {
    const browser = await chromium.launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
      await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
      await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(pathToFileURL(path.join(ROOT, 'clinic.html')).href); await page.waitForTimeout(500);
      const r = await page.evaluate(async mode => {
        const once = 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนอาหารเช้า';
        const drugs = [
          { icode: '9000031', name: 'LOSEC (Omeprazole)', strength: '20 mg', units: 'เม็ด', form: 'CAP', qty: 113, byPharm: 0, usage: once },
          { icode: '9000032', name: 'AMLODIPINE', strength: '5 mg', units: 'เม็ด', form: 'TAB', qty: 200, byPharm: 0, usage: once },
          { icode: '9000033', name: 'CETIRIZINE', strength: '10 mg', units: 'เม็ด', form: 'TAB', qty: 10, byPharm: 0, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
        ];
        tphHosxp.order = async () => ({ vn: '691209999001', drugs });
        visitRecords.push({ hn: '9999031', name: 'ทดสอบ สมมติ', date: thToISO(todayTH()), created: Date.now(), clinic: 'DM',
          leftovers: [{ drug: 'Losec 20 mg', qty: 20, unit: 'เม็ด' }] });
        const w = window.open('', 'fake-float-' + mode);
        w.document.body.innerHTML = '<input id="fl-hn" value="9999031"><input id="fl-days" value="113"><div id="fl-sum"></div><div id="fl-result"></div>';
        floatWin = w; floatMode = mode;
        lastBridge = { hn: '9999031' };
        dbOrderAt = 0; dbOrderHn = '';
        await loadDbOrder('9999031', '691209999001');
        return [...w.document.querySelectorAll('#fl-result tr[data-key]')].map(tr => ({
          name: tr.querySelector('td.drug').childNodes[0].textContent,
          need: tr.querySelector('td.need').textContent.trim(),
          pd: !!tr.querySelector('.pd'),
          tag: (tr.querySelector('.tag') || {}).textContent || '',
        }));
      }, mode);
      const by = n => r.find(x => x.name.toUpperCase().includes(n));
      assert.equal(r.length, 3);
      for (const x of r) { assert.equal(x.pd, true, x.name); assert.doesNotMatch(x.tag + x.need, /แพทย์|ตามแพทย์/, x.name); }
      assert.match(by('LOSEC').need, /^95/);        // 115 − 20 (เดิมกฎ 2026-12-09 เช้า: 113 − 20 = 93 "ตามแพทย์")
      assert.match(by('AMLODIPINE').need, /^115/);  // แพทย์ key 200 เกินนัด → ปรับลงตามนัด
      assert.match(by('CETIRIZINE').need, /^115/);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
