// หน้าต่างลอย จพ. (clinic.html): ยาที่แพทย์ใส่จำนวนมาเอง ไม่ต้องปรับถึงนัด — แพทย์ key 0 = ให้ห้องยาปรับ (ผู้ใช้ขอ 2026-12-04)
// ข้อมูลสมมติ (HN 9999xxx) บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

test('หน้าต่างลอย จพ.: ยาที่แพทย์ใส่จำนวนมาเองไม่ปรับถึงนัด ยาที่ key 0 ปรับตามนัด และ จพ. บันทึกแล้วไม่สลับ', async () => {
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
      const once = 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า';
      let drugs = [
        { icode: '9000001', name: 'AMLODIPINE', strength: '5 mg', units: 'เม็ด', form: 'TAB', qty: 0, usage: once },
        { icode: '9000002', name: 'CETIRIZINE', strength: '10 mg', units: 'เม็ด', form: 'TAB', qty: 10, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
      ];
      tphHosxp.order = async () => ({ vn: '691204999001', drugs });
      const w = window.open('', 'fake-float-drqty');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999001"><input id="fl-days" value="30"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'tech';
      lastBridge = { hn: '9999001' };
      const read = () => [...w.document.querySelectorAll('#fl-result tr[data-key]')].map(tr => ({
        name: tr.querySelector('td.drug').childNodes[0].textContent,
        need: tr.querySelector('td.need').textContent.trim(),
        pd: !!tr.querySelector('.pd'),
        tag: (tr.querySelector('.tag') || {}).textContent || '',
      }));
      const load = async () => { dbOrderAt = 0; dbOrderHn = ''; await loadDbOrder('9999001', '691204999001'); };
      await load();
      const first = read();
      // จพ. ปรับ amlodipine เป็น 31 แล้วกดบันทึก → ฐานข้อมูลมี qty 31 แต่ยังต้องถือว่าห้องยาปรับ (ไม่ใช่แพทย์ใส่มา)
      drugs = drugs.map(d => d.icode === '9000001' ? Object.assign({}, d, { qty: 31 }) : d);
      await load();
      const afterSave = read();
      // bridge ส่งยาตัวเดียวมาเป็น object เดี่ยว (ไม่ใช่ array)
      drugs = drugs[1];
      await load();
      const single = read();
      return { first, afterSave, single };
    });
    const by = (rows, n) => rows.find(x => x.name.includes(n));
    assert.equal(r.first.length, 2);
    assert.equal(by(r.first, 'AMLODIPINE').pd, true);
    assert.match(by(r.first, 'AMLODIPINE').need, /^31/);            // (30+1) วัน × 1
    assert.equal(by(r.first, 'CETIRIZINE').pd, false);
    assert.match(by(r.first, 'CETIRIZINE').tag, /แพทย์ใส่จำนวนมาเอง/);
    assert.match(by(r.first, 'CETIRIZINE').need, /^10.*ตามแพทย์/);
    assert.equal(by(r.afterSave, 'AMLODIPINE').pd, true);           // ไม่สลับเป็น "แพทย์ใส่มาเอง" หลัง จพ. บันทึก
    assert.doesNotMatch(by(r.afterSave, 'AMLODIPINE').tag, /แพทย์ใส่/);
    assert.equal(r.single.length, 1);
    assert.match(by(r.single, 'CETIRIZINE').tag, /แพทย์ใส่จำนวนมาเอง/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
