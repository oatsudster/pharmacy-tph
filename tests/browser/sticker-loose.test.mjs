// วิธีใช้ยาวจนต้องขึ้นบรรทัดสอง (ผู้ใช้แจ้ง 2026-12-03) — ข้อมูลสมมติ บล็อกเน็ตทั้งหมด ไม่สั่งพิมพ์จริง
//   ยากลับบ้าน: ทั้งดวงต้องไม่ค้างที่ 7pt + จำนวน "30 แค็บซูล" ต้องไม่ล้นขอบขวา
//   สรุปรายการยา OPD: 7 รายการ + ยาหยอดตาวิธีใช้ยาว = ดวงเดียว (เคยแยก 4+3)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('วิธีใช้ยาว: ยากลับบ้านตัวอักษรไม่เล็กทั้งดวง จำนวนไม่ล้น · สรุปยา OPD 7 รายการลงดวงเดียว', async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => { localStorage.setItem('tph_auth_v1', '1'); window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(ROOT, 'rx-sticker.html')).href); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const it = (k, name, strength, units, qty, l1, l2) => ({ icode: 'x' + k, guid: 'g' + k, name, strength, units, qty, line1: l1, line2: l2, line3: '' });
      const o = { an: '1', hn: '9999001', name: 'ด.ช.ทดสอบ ระบบ', orderNo: '1', type: 'HMe', date: '2026-12-03', time: '10:00', dchdate: '2026-12-03', ward: 'ผู้ป่วยใน', bed: '08', items: [
        it(1, 'Paracetamol', '500 mg', 'เม็ด', 20, 'รับประทานครั้งละ 1 เม็ด', 'ทุก 4-6 ชั่วโมง เวลาปวดหรือมีไข้'),
        it(2, 'Guaifenesin', '100 mg', 'เม็ด', 20, 'รับประทานครั้งละ 1 เม็ด', 'วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น'),
        it(3, 'ORS(รสส้ม)', '75', 'ซอง', 5, '1 ซอง ละลายน้ำต้มสุกที่ตั้งไว้เย็น 1 แก้ว', 'จิบบ่อยๆ แทนน้ำ ระหว่างวันจนหมด ห้ามละลายในน้ำผลไม้'),
        it(4, 'Amoxicillin', '500 mg', 'แค็บซูล', 30, 'รับประทานครั้งละ 1 แค็บซูล', 'วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น'),
        it(5, 'มะขามป้อม MKP 120 ml.', '', 'ขวด', 1, 'จิบเมื่อมีอาการไอ', '')] };
      HME.push(o);
      printHme([hmeKey(o)]);
      const s = document.querySelector('#print-area .hmestk'), bd = s.querySelector('.bd');
      const qOver = [...s.querySelectorAll('td.q')].some(q => q.getBoundingClientRect().right > bd.getBoundingClientRect().right + 0.5);
      const fs = [...s.querySelectorAll('tr')].map(tr => parseFloat(getComputedStyle(tr).fontSize));
      const hme = { n: document.querySelectorAll('#print-area .hmestk').length, qOver, minPx: Math.min(...fs) };

      const items = [it(1, 'Amlodipine', '5 mg', 'เม็ด', 254, 'รับประทานครั้งละ 2 เม็ด', 'วันละ 1 ครั้ง หลังอาหารเช้า'),
        it(2, 'Simvastatin', '20 mg', 'เม็ด', 64, 'รับประทานครั้งละ ครึ่งเม็ด', 'วันละ 1 ครั้ง หลังอาหารเย็น'),
        it(3, 'Calcium carbonate', '600 mg', 'เม็ด', 127, 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหารเช้า'),
        it(4, 'Folic acid', '5 mg', 'เม็ด', 127, 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหารเช้า'),
        it(5, 'VITAMIN B 1/6/12', '', 'เม็ด', 127, 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหารเช้า'),
        it(6, 'Glipizide', '5 mg', 'เม็ด', 64, 'รับประทานครั้งละ ครึ่งเม็ด', 'วันละ 1 ครั้ง ก่อนอาหารเช้า'),
        it(7, 'HISTA OPH (opsil A)', '', 'ขวด', 1, 'หยอดตาข้างที่เป็นครั้งละ1-2 หยด วันละ 4 ครั้ง', 'เช้า-เที่ยง-เย็น-ก่อนนอน')];
      CUR = { hn: '9999002', now: '2026-12-03 10:00:00', visits: [{ vn: '691203', date: '2026-12-03', nextDate: '2027-04-08', time: '10:00', queue: '5', name: 'นางทดสอบ ระบบ', items }] };
      items.forEach(x => { CHECK[x.guid] = true; COPIES[x.guid] = 1; });
      render();
      printOpdSum('691203');
      const st = [...document.querySelectorAll('#print-area .hmestk')];
      const ors = hmeDrug({ icode: '1000219', name: 'ORS(รสส้ม)', line1: '1 ซอง ละลายน้ำต้มสุกที่ตั้งไว้เย็น 1 แก้ว', line2: 'จิบบ่อย ๆ แทนน้ำ' });
      return { hme, opd: st.map(x => x.querySelectorAll('tr').length), ors };
    });
    assert.equal(r.hme.n, 1);
    assert.equal(r.hme.qOver, false, 'จำนวนล้นขอบขวา');
    assert.ok(r.hme.minPx >= 8 * 96 / 72, 'ตัวอักษร ' + (r.hme.minPx * 72 / 96).toFixed(2) + 'pt');
    assert.deepEqual(r.opd, [7]);
    assert.deepEqual(r.ors, { name: 'ORS', use: '1 ซอง ละลายน้ำสุก 1 แก้ว จิบแทนน้ำ' });   // ใบสรุปใช้วิธีใช้แบบสั้น (ผู้ใช้เลือก 2026-12-03)
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
