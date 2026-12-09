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
    assert.match(by(r.first, 'AMLODIPINE').need, /^30/);            // นัด 30 วัน ลงท้าย 0 = ใช้ 30 วันพอดี ไม่ +1 (ผู้ใช้ขอ 2026-12-08 เดิม 31)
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

// เคสจริง 2026-12-04 (ข้อมูลสมมติแทน): แพทย์สั่ง cetirizine 10 เม็ด แต่หน้าต่างเภสัชกรขึ้นควรได้ 113 ตามนัด
// จพ. ปรับแค่ simvastatin/amlodipine — bridge ส่ง byPharm (staff ของแถวเป็นเภสัชกร/จพ.) มาแยกให้
test('หน้าต่างเภสัชกร: byPharm=0 (แพทย์ใส่จำนวนเอง) ไม่ปรับถึงนัด · byPharm=1 (จพ. ปรับ) คำนวณ · prepack ของแพทย์ยังแยกซอง', async () => {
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
      const drugs = [
        { icode: '9000021', name: 'SIMVASTATIN', strength: '20 mg', units: 'เม็ด', form: 'TAB', qty: 57, byPharm: 1, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
        { icode: '9000022', name: 'AMLODIPINE', strength: '5 mg', units: 'เม็ด', form: 'TAB', qty: 57, byPharm: 1, usage: once },
        { icode: '9000023', name: 'CETIRIZINE', strength: '10 mg', units: 'เม็ด', form: 'TAB', qty: 10, byPharm: 0, usage: 'รับประทานครั้งละ 2 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
        { icode: '9000024', name: 'SODAMINT (Sodium bicarbonate)', strength: '300 mg', units: 'เม็ด', form: 'TAB', qty: 60, byPharm: 0, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น' },
      ];
      tphHosxp.order = async () => ({ vn: '691204999003', drugs });
      const w = window.open('', 'fake-float-rph2');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999003"><input id="fl-days" value="56"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'rph';
      lastBridge = { hn: '9999003' };
      dbOrderAt = 0; dbOrderHn = '';
      await loadDbOrder('9999003', '691204999003');
      return [...w.document.querySelectorAll('#fl-result tr[data-key]')].map(tr => ({
        name: tr.querySelector('td.drug').childNodes[0].textContent,
        need: tr.querySelector('td.need').textContent.trim(),
        pd: !!tr.querySelector('.pd'),
        tag: (tr.querySelector('.tag') || {}).textContent || '',
      }));
    });
    const by = n => r.find(x => x.name.includes(n));
    assert.equal(r.length, 4);
    assert.equal(by('CETIRIZINE').pd, false);
    assert.match(by('CETIRIZINE').tag, /แพทย์ใส่จำนวนมาเอง/);
    assert.match(by('CETIRIZINE').need, /^10.*ตามแพทย์/);              // ไม่ใช่ (56+1)×2 = 114
    assert.equal(by('SIMVASTATIN').pd, true);
    assert.match(by('SIMVASTATIN').need, /^57/);                        // (56+1)×1
    assert.equal(by('AMLODIPINE').pd, true);
    assert.equal(by('SODAMINT').pd, false);
    assert.match(by('SODAMINT').need, /^2 ซอง.*รวม 60/);                // ตามแพทย์ แต่ยังแยกซองให้นับ
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// HN จริง 2026-12-09 (ข้อมูลสมมติแทน): losec เหลือ 20 เม็ด แพทย์ key 113 ตามนัด 113 วัน → จพ. ต้องแก้เป็น 93
// แพทย์ใส่จำนวนถึงนัดเอง + มียาเหลือ = แสดงจำนวนหลังหักยาเหลือ · จำนวนสั้นๆ (cetirizine 10) ยังให้ตามแพทย์ไม่หัก
test('หน้าต่างลอย จพ.: แพทย์ใส่จำนวนถึงนัดมาเองแต่มียาเหลือ → แสดงจำนวนหลังหักยาเหลือ (113 − 20 = 93)', async () => {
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
      const once = 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนอาหารเช้า';
      const drugs = [
        { icode: '9000031', name: 'LOSEC (Omeprazole)', strength: '20 mg', units: 'เม็ด', form: 'CAP', qty: 113, byPharm: 0, usage: once },
        { icode: '9000032', name: 'CETIRIZINE', strength: '10 mg', units: 'เม็ด', form: 'TAB', qty: 10, byPharm: 0, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
        { icode: '9000033', name: 'SIMVASTATIN', strength: '20 mg', units: 'เม็ด', form: 'TAB', qty: 120, byPharm: 0, usage: 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง ก่อนนอน' },
      ];
      tphHosxp.order = async () => ({ vn: '691209999001', drugs });
      visitRecords.push({ hn: '9999031', name: 'ทดสอบ สมมติ', date: thToISO(todayTH()), created: Date.now(), clinic: 'DM',
        leftovers: [{ drug: 'Losec 20 mg', qty: 20, unit: 'เม็ด' }, { drug: 'Cetirizine 10 mg', qty: 5, unit: 'เม็ด' }, { drug: 'Simvastatin 20 mg', qty: 130, unit: 'เม็ด' }] });
      const w = window.open('', 'fake-float-doclo');
      w.document.body.innerHTML = '<input id="fl-hn" value="9999031"><input id="fl-days" value="113"><div id="fl-sum"></div><div id="fl-result"></div>';
      floatWin = w; floatMode = 'tech';
      lastBridge = { hn: '9999031' };
      dbOrderAt = 0; dbOrderHn = '';
      await loadDbOrder('9999031', '691209999001');
      return [...w.document.querySelectorAll('#fl-result tr[data-key]')].map(tr => ({
        name: tr.querySelector('td.drug').childNodes[0].textContent,
        need: tr.querySelector('td.need').textContent.trim(),
        tag: (tr.querySelector('.tag') || {}).textContent || '',
      }));
    });
    const by = n => r.find(x => x.name.toUpperCase().includes(n));
    assert.equal(r.length, 3);
    assert.match(by('LOSEC').need, /^93.*แพทย์ 113 − เหลือ 20/);
    assert.match(by('LOSEC').tag, /หักยาเหลือ 20/);
    assert.match(by('CETIRIZINE').need, /^10.*ตามแพทย์/);            // ไม่ถึงนัด = ตั้งใจให้ 10 ไม่หัก
    assert.match(by('SIMVASTATIN').need, /^ไม่ต้องจ่าย.*แพทย์ 120 − เหลือ 130/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
