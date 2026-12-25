// สติกเกอร์ยาเดิมใบ MR: แก้ชื่อ/ความแรง/วิธีใช้ + บันทึกรายการที่พิมพ์ตาม HN — ข้อมูลสมมติ (HN 9999001)
// บล็อกเน็ตทั้งหมด: bridge (tphHosxp) และ Firestore (mdHistRef) แทนด้วยของปลอมในหน้า ไม่สั่งพิมพ์จริง
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

async function openPage() {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('tph_auth_v1', '1'); localStorage.setItem('rx_sticker_view', 'ipd'); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(ROOT, 'rx-sticker.html')).href);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.print = () => { window.__printed = (window.__printed || 0) + 1; };
    const drug = (icode, name, strength, usage) => ({ icode, name, strength, units: 'tab', form: 'TAB', qty: '90', usage, vn: '6910010001', date: '2026-10-01', dep: 'นัด คลินิก HT' });
    tphHosxp.mrMeds = async () => ({ ok: true, chronic: true, regdate: '2026-10-31', items: [
      drug('1001', 'Amlodipine', '5 mg', 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหาร เช้า'),
      drug('1002', 'Metformin', '500 mg', 'รับประทานครั้งละ 1 เม็ด วันละ 2 ครั้ง หลังอาหาร เช้า-เย็น'),
    ] });
    tphHosxp.mrDict = async () => null;
    // Firestore ปลอม: เก็บใน window.__fs ตามชื่อเอกสาร (set merge แบบตื้นพอสำหรับ { data: { h<HN>: … } })
    window.__fs = {};
    mdHistRef = hn => {
      const id = 'mr_meds_' + String(hn).slice(-2).padStart(2, '0');
      return {
        id,
        get: async () => ({ exists: !!window.__fs[id], data: () => JSON.parse(JSON.stringify(window.__fs[id])) }),
        set: async v => {   // merge 2 ชั้น (data / ext → h<HN>) + FieldValue.delete()
          const d = window.__fs[id] || (window.__fs[id] = {}), DEL = firebase.firestore.FieldValue.delete();
          for (const [f, m] of Object.entries(v)) {
            d[f] = d[f] || {};
            for (const [k, val] of Object.entries(m)) {
              if (val && typeof val.isEqual === 'function' && val.isEqual(DEL)) delete d[f][k];
              else d[f][k] = JSON.parse(JSON.stringify(val));
            }
          }
        },
      };
    };
    IPD = [{ an: '690000001', hn: '9999001', name: 'นายทดสอบ ระบบ', regdate: '2026-10-31', bed: '1' },
           { an: '690000099', hn: '9999001', name: 'นายทดสอบ ระบบ', regdate: '2026-12-20', bed: '2' }];
  });
  return { ctx, page, errors };
}
const rows = page => page.$$eval('#md-list .md-row', rs => rs.map(r => ({ on: r.querySelector('input[type=checkbox]').checked, text: r.innerText.replace(/\s+/g, ' ') })));
const printed = page => page.$$eval('#print-area .mdstk .row.bx', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));

test('แก้ชื่อ/ความแรง/วิธีใช้ → สติกเกอร์พิมพ์ค่าที่แก้ · กดพิมพ์ = บันทึกรายการที่ติ๊กตาม HN', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => openMd('690000001'));
  await page.waitForSelector('#md-list .md-row');
  assert.equal((await rows(page)).length, 2);

  // ✏️ แถว Metformin: ความแรง 500 → 850 mg, วิธีใช้รหัสพิมพ์เอง
  const i = await page.evaluate(() => MD.items.findIndex(d => d.icode === '1002'));
  await page.click(`#md-list .md-row:nth-child(${i + 1}) .eb`);
  const ed = page.locator('#md-list .md-row.ed');
  assert.equal(await ed.locator('input.mdx-in').nth(0).inputValue(), 'Metformin');
  assert.equal(await ed.locator('input.mdx-in').nth(1).inputValue(), '500 mg');
  await ed.locator('input.mdx-in').nth(1).fill('850 mg');
  await ed.locator('input.mdx-in').nth(1).dispatchEvent('change');
  await ed.locator('input.mdx-in').nth(2).fill('1 x 1 pc เย็น');
  await ed.locator('input.mdx-in').nth(2).dispatchEvent('change');
  await ed.locator('button[title="เสร็จ"]').click();
  const r1 = await rows(page);
  assert.match(r1[i].text, /Metformin 850 mg\s*แก้แล้ว/);
  assert.match(r1[i].text, /เดิม: Metformin 500 mg/);

  // ไม่ติ๊ก Amlodipine แล้วพิมพ์
  const j = await page.evaluate(() => MD.items.findIndex(d => d.icode === '1001'));
  await page.click(`#md-list .md-row:nth-child(${j + 1}) input[type=checkbox]`);
  await page.click('#md-print');
  await page.waitForTimeout(200);
  const p = await printed(page);
  assert.equal(p.length, 2);                          // 1 ยา × 2 ชุด
  assert.match(p[0], /1\. Metformin 850 mg\s*1 x 1 pc เย็น/);
  const saved = await page.evaluate(() => window.__fs.mr_meds_01.data.h9999001);
  assert.equal(saved.an, '690000001');
  assert.deepEqual(saved.items.map(s => [s.name, s.use, s.icode]), [['Metformin 850 mg', '1 x 1 pc เย็น', '1002']]);
  assert.match(await page.textContent('#md-hist'), /บันทึกแล้ว/);

  // เปิด AN เดิมอีกครั้ง → โหลดรายการที่พิมพ์ไว้: Metformin (แก้แล้ว) ติ๊ก, Amlodipine ไม่ติ๊ก
  await page.evaluate(() => openMd('690000001'));
  await page.waitForFunction(() => MD && document.querySelectorAll('#md-list .md-row').length === 2);
  const r2 = await rows(page);
  assert.equal(r2[0].on, true);
  assert.match(r2[0].text, /Metformin 850 mg/);
  assert.equal(r2[1].on, false);
  assert.match(await page.textContent('#md-hist'), /รายการที่พิมพ์ไว้แล้ว/);

  // admit ครั้งใหม่ (AN อื่น) → ไม่เปลี่ยนรายการเอง มีแถบ "ใช้รายการนี้"
  await page.evaluate(() => openMd('690000099'));
  await page.waitForFunction(() => MD && MD.x.an === '690000099' && document.querySelectorAll('#md-list .md-row').length === 2);
  assert.deepEqual((await rows(page)).map(r => r.on), [true, true]);
  assert.match(await page.textContent('#md-hist'), /ครั้งก่อน.*Metformin 850 mg/s);
  await page.click('#md-hist button');
  const r3 = await rows(page);
  assert.deepEqual(r3.map(r => r.on), [true, false]);
  assert.match(r3[0].text, /Metformin 850 mg/);

  // ↺ กลับเป็นค่าจาก HOSxP
  await page.click('#md-list .md-row:nth-child(1) .eb');
  await page.click('#md-list .md-row.ed button[title="กลับเป็นค่าจาก HOSxP"]');
  assert.match((await rows(page))[0].text, /Metformin 500 mg/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// "ยาเดิม......" คีย์ชื่อ+วิธีใช้ภาษาอังกฤษล้วน (2026-11-02: เดิมทั้งข้อความไปอยู่ช่องชื่อ ช่องวิธีใช้ว่าง ชื่อยาวตกขอบตอนพิมพ์)
test('ยาเดิม......: แยกชื่อ/วิธีใช้ภาษาอังกฤษล้วน + ภาษาไทยในวงเล็บ — พิมพ์วิธีใช้ครบ', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    const old = (icode, usage) => ({ icode, name: 'ยาเดิม.............................', strength: 'mg.', units: '', form: '', qty: '0', usage, vn: '6910010001', date: '2026-10-01', dep: 'นัด คลินิก HT' });
    tphHosxp.mrMeds = async () => ({ ok: true, chronic: true, regdate: '2026-10-31', items: [
      old('3001', 'Ertapenem 1 g + NSS 50 ml IV 1 g OD'),
      old('3002', 'Semaglutide inj./pen 1 mg SC weekly .'),
      old('3003', 'Lactulose 20g/30ml (100 ml/ขวด) รับประทานครั้งละ 30 ซีซี วันละ 1 ครั้ง ก่อนนอน'),
      old('3004', '. . .'),
    ] });
    openMd('690000001');
  });
  await page.waitForSelector('#md-list .md-row');
  await page.evaluate(() => { MD.items.forEach(d => d.on = true); renderMd(); });
  await page.click('#md-print');
  await page.waitForTimeout(200);
  const p = (await printed(page)).slice(0, 4).join(' | ');
  assert.match(p, /Ertapenem 1 g \+ NSS 50 ml\s*IV 1 g OD/);
  assert.match(p, /Semaglutide inj\.\/pen 1 mg\s*SC weekly/);
  assert.match(p, /Lactulose 20g\/30ml \(100 ml\/ขวด\)\s*30 ml po hs/);   // ยาน้ำมี po ตั้งแต่ 3172413
  assert.doesNotMatch(p, /\.\.\.\.|mg\.\s/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ยาที่ดึงจาก visit อื่นเพิ่มเอง แก้ชื่อ/ความแรง/วิธีใช้ได้ และพิมพ์ + บันทึกค่าที่แก้', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    tphHosxp.mrVisits = async () => ({ ok: true, visits: [{ vn: '6905050001', date: '2026-05-05', dep: 'ER', pdx: 'J20', items: [
      { icode: '2001', name: 'Omeprazole', strength: '20 mg', units: 'cap', form: 'CAP', qty: '30', usage: 'รับประทานครั้งละ 1 แคปซูล วันละ 1 ครั้ง ก่อนอาหาร เช้า', vn: '6905050001', date: '2026-05-05', dep: 'ER' },
    ] }] });
    openMd('690000001');
  });
  await page.waitForSelector('#md-list .md-row');
  await page.click('#mdv summary');
  await page.click('#mdv-list button');
  const i = await page.evaluate(() => MD.items.findIndex(d => d.icode === '2001'));
  assert.ok(i >= 0);
  await page.click(`#md-list .md-row:nth-child(${i + 1}) .eb`);
  const ed = page.locator('#md-list .md-row.ed');
  await ed.locator('input.mdx-in').nth(1).fill('40 mg');
  await ed.locator('input.mdx-in').nth(1).dispatchEvent('change');
  await ed.locator('button[title="เสร็จ"]').click();
  assert.match((await rows(page))[i].text, /Omeprazole 40 mg\s*แก้แล้ว/);
  await page.evaluate(() => MD.items.forEach(d => d.on = d.icode === '2001'));
  await page.click('#md-print');
  await page.waitForTimeout(200);
  assert.match((await printed(page))[0], /1\. Omeprazole 40 mg\s*1 x 1 ac/);
  const saved = await page.evaluate(() => window.__fs.mr_meds_01.data.h9999001.items);
  assert.deepEqual(saved.map(s => s.name), ['Omeprazole 40 mg']);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ยาเดิม รพ.อื่น: คีย์ครั้งเดียว → admit ครั้งหน้าขึ้นให้ทุกเครื่อง + เทียบวันนัด รพ.อื่น + ป้ายในรายชื่อผู้ป่วยใน', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    IPD.push({ an: '690000150', hn: '9999001', name: 'นายทดสอบ ระบบ', regdate: '2027-03-10', bed: '3' });
    tphHosxp.ipdList = async () => ({ items: IPD.slice(1) });
    openMd('690000001');
  });
  await page.waitForSelector('#md-list .md-row');
  // admit ครั้งแรก: คีย์ยาจาก รพ.อื่น + วันนัดครั้งถัดไป
  await page.fill('#mdx-src', 'รพ.สกลนคร');
  await page.fill('#mdx-name', 'Clopidogrel 75 mg');
  await page.fill('#mdx-usage', '1 x 1 pc');
  await page.fill('#mdx-inext-be', '15012570'); await page.dispatchEvent('#mdx-inext-be', 'change');   // พิมพ์ติดกัน ไม่มี / ก็ได้
  await page.click('.mdx-add button.btn-primary');
  await page.waitForFunction(() => window.__fs.mr_meds_01 && window.__fs.mr_meds_01.ext && window.__fs.mr_meds_01.ext.h9999001);
  const rec = await page.evaluate(() => window.__fs.mr_meds_01.ext.h9999001);
  assert.deepEqual(rec.items, [{ name: 'Clopidogrel 75 mg', usage: '1 x 1 pc', src: 'รพ.สกลนคร', got: '', next: '2027-01-15' }]);
  assert.equal(rec.next, '2027-01-15'); assert.equal(rec.nextSrc, 'รพ.สกลนคร');

  // อีกเครื่อง (ไม่มี localStorage) admit ใหม่ 20 ธ.ค. — ก่อนนัด → ขึ้นให้ ติ๊กไว้ + ✅
  await page.evaluate(() => { localStorage.removeItem('mr_ext_meds'); openMd('690000099'); });
  await page.waitForFunction(() => MD && MD.x.an === '690000099' && MD.items.some(d => d.ext));
  const ext = await page.evaluate(() => MD.items.filter(d => d.ext).map(d => [d.namePrint, d.on]));
  assert.deepEqual(ext, [['Clopidogrel 75 mg', true]]);
  assert.match(await page.textContent('#mdx-rec'), /ยาเดิม รพ\.อื่น 1 รายการ — ทำไว้แล้ว.*admit ก่อนนัด รพ\.สกลนคร 15 ม\.ค\. 70/s);
  assert.equal(await page.evaluate(() => MD.items.find(d => d.ext).next), '2027-01-15');
  // เปิดดูเฉย ๆ ไม่ถือว่ายืนยัน — วันที่ทำไว้ไม่เปลี่ยน
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => window.__fs.mr_meds_01.ext.h9999001.an), '690000001');

  // admit 10 มี.ค. 70 — เลยนัด → ⚠️
  await page.evaluate(() => openMd('690000150'));
  await page.waitForFunction(() => MD && MD.x.an === '690000150' && MD.items.some(d => d.ext));
  assert.match(await page.textContent('#mdx-rec'), /เลยนัด รพ\.สกลนคร 15 ม\.ค\. 70 แล้ว/);

  // รายชื่อผู้ป่วยใน: ป้ายตามวันนัด
  await page.evaluate(() => loadIpd());
  await page.waitForSelector('#mdp-list .xb.ok');   // ป้ายอยู่ในแท็บ MR + ยาเดิม เท่านั้น (แท็บหัวสติกเกอร์ไม่มีแล้ว)
  assert.equal(await page.locator('#ipd-list .xb').count(), 0);
  const badges = await page.$$eval('#mdp-list .ipd-row', rs => rs.map(r => [...r.querySelectorAll('.xb')].map(b => b.className + ' ' + b.textContent).join(' | ')));
  assert.match(badges[0], /xb ok 🏥 ยาเดิม รพ\.อื่น 1 รายการ · ก่อนนัด 15 ม\.ค\. 70/);
  assert.match(badges[1], /xb warn 🏥 ยาเดิม รพ\.อื่น 1 รายการ · เลยนัด 15 ม\.ค\. 70/);

  // พิมพ์ = ยืนยัน → วันที่ทำไว้ + AN อัปเดต
  await page.click('#md-print');
  await page.waitForFunction(() => window.__fs.mr_meds_01.ext.h9999001.an === '690000150');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ยาเดิม รพ.อื่น: วันที่ได้รับยาล่าสุด + นัดครั้งถัดไปของแต่ละยา → บันทึกขึ้นระบบกลาง + เติมวันนัด รพ.อื่น + แก้ในแถวได้', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => openMd('690000001'));
  await page.waitForSelector('#md-list .md-row');
  await page.fill('#mdx-src', 'รพ.สกลนคร');
  await page.fill('#mdx-name', 'Clopidogrel 75 mg');
  await page.fill('#mdx-usage', '1 x 1 pc');
  await page.fill('#mdx-got-be', '01/09/2569'); await page.dispatchEvent('#mdx-got-be', 'change');
  await page.fill('#mdx-inext-be', '1/12/69'); await page.dispatchEvent('#mdx-inext-be', 'change');
  await page.click('.mdx-add button.btn-primary');
  await page.waitForFunction(() => { const r = window.__fs.mr_meds_01 && window.__fs.mr_meds_01.ext && window.__fs.mr_meds_01.ext.h9999001; return r && r.items.length; });
  const rec = await page.evaluate(() => window.__fs.mr_meds_01.ext.h9999001);
  assert.deepEqual(rec.items, [{ name: 'Clopidogrel 75 mg', usage: '1 x 1 pc', src: 'รพ.สกลนคร', got: '2026-09-01', next: '2026-12-01' }]);
  assert.equal(rec.next, '2026-12-01'); assert.equal(rec.nextSrc, 'รพ.สกลนคร');   // นัดรวม (ทำป้าย) = นัดเร็วสุดของยารายตัว
  assert.deepEqual(await page.$$eval('#md-list .md-row.ext .be-txt', a => a.map(e => e.value)), ['01/09/2569', '01/12/2569']);
  assert.match(await page.textContent('#md-list .md-row.ext .src'), /ได้ยา \d+ วันก่อน admit/);
  // พิมพ์ผิด → ขอบแดง ค่าเดิมไม่เปลี่ยน
  await page.locator('#md-list .md-row.ext .be-txt').first().fill('31/02/2569');
  await page.locator('#md-list .md-row.ext .be-txt').first().dispatchEvent('change');
  assert.equal(await page.locator('#md-list .md-row.ext .be-txt.bad').count(), 1);
  assert.equal(await page.evaluate(() => MD.items.find(d => d.ext).got), '2026-09-01');
  // แก้วันได้รับยาในแถว → บันทึกตาม
  const dt = page.locator('#md-list .md-row.ext .be-txt').first();
  await dt.fill('01/10/2569'); await dt.dispatchEvent('change');
  await page.waitForFunction(() => window.__fs.mr_meds_01.ext.h9999001.items[0].got === '2026-10-01');
  // พิมพ์ → ประวัติที่พิมพ์มีวันที่ติดไปด้วย
  await page.click('#md-print');
  await page.waitForFunction(() => { const h = window.__fs.mr_meds_01 && window.__fs.mr_meds_01.data && window.__fs.mr_meds_01.data.h9999001; return h && h.items.some(i => i.ext); });
  const hi = await page.evaluate(() => window.__fs.mr_meds_01.data.h9999001.items.find(i => i.ext));
  assert.equal(hi.got, '2026-10-01'); assert.equal(hi.next, '2026-12-01');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ยาเดิม รพ.อื่น: บันทึกเก่าที่มีแต่นัดรวม → ใส่เป็นนัดของยาที่ได้จาก รพ. นั้น · หลายตัว = นัดเร็วสุดเป็นนัดรวม', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    window.__fs.mr_meds_01 = { ext: { h9999001: { at: '2026-10-01T00:00:00Z', an: '680000001', regdate: '2026-09-30', next: '2027-01-15', nextSrc: 'รพ.สกลนคร',
      items: [{ name: 'Clopidogrel 75 mg', usage: '1 x 1 pc', src: 'รพ.สกลนคร' }, { name: 'Lercanidipine 20 mg', usage: '1 x 1 pc', src: 'คลินิก ก' }] } } };
    localStorage.removeItem('mr_ext_meds'); openMd('690000001');
  });
  await page.waitForFunction(() => MD && MD.items.some(d => d.ext));
  assert.deepEqual(await page.evaluate(() => MD.items.filter(d => d.ext).map(d => d.next)), ['2027-01-15', '']);
  assert.equal(await page.$('#mdx-next'), null);
  const dt = page.locator('#md-list .md-row.ext').nth(1).locator('.be-txt').nth(1);
  await dt.fill('20/12/2569'); await dt.dispatchEvent('change');
  await page.waitForFunction(() => window.__fs.mr_meds_01.ext.h9999001.next === '2026-12-20');
  assert.equal(await page.evaluate(() => window.__fs.mr_meds_01.ext.h9999001.nextSrc), 'คลินิก ก');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ชื่อยาที่ไม่มีใน HOSxP ที่พิมพ์เอง → จำไว้ทุกเครื่อง ขึ้นในรายการครั้งหน้า + ใส่วิธีใช้ล่าสุดให้', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => { tphHosxp.mrDict = async () => ({ drugs: [{ name: 'Amlodipine', strength: '5 mg' }], usages: [] }); openMd('690000001'); });
  await page.waitForSelector('#md-list .md-row');
  await page.waitForFunction(() => document.querySelectorAll('#mdx-drugs option').length === 1);
  await page.fill('#mdx-name', 'Calciferol 20000 unit');
  await page.fill('#mdx-usage', '1 cap สัปดาห์ละครั้ง');
  await page.click('.mdx-add button.btn-primary');
  // ชื่อที่มีใน HOSxP ไม่ต้องจำ
  await page.fill('#mdx-name', 'Amlodipine 5 mg'); await page.fill('#mdx-usage', '1 x 1 pc');
  await page.click('.mdx-add button.btn-primary');
  await page.waitForFunction(() => window.__fs.mr_meds_00 && window.__fs.mr_meds_00.xdrugs);
  assert.deepEqual(Object.keys(await page.evaluate(() => window.__fs.mr_meds_00.xdrugs)), ['Calciferol 20000 unit']);
  assert.equal(await page.evaluate(() => window.__fs.mr_meds_00.xdrugs['Calciferol 20000 unit'].u), '1 cap สัปดาห์ละครั้ง');
  // อีกเครื่อง (localStorage ว่าง) → รายการให้เลือกมีชื่อนี้ และเลือกแล้วได้วิธีใช้
  await page.evaluate(() => { localStorage.removeItem('mr_ext_drugs'); MD_X = null; mdXLoad(); });
  await page.waitForFunction(() => [...document.querySelectorAll('#mdx-drugs option')].some(o => o.value === 'Calciferol 20000 unit'));
  await page.fill('#mdx-name', 'Calciferol 20000 unit'); await page.fill('#mdx-usage', '');
  await page.dispatchEvent('#mdx-name', 'change');
  assert.equal(await page.inputValue('#mdx-usage'), '1 cap สัปดาห์ละครั้ง');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('แท็บ MR + ยาเดิม: ปุ่ม 📋 หัว MR ท้ายชื่อ = พิมพ์หัว MR คนนั้นทันที ไม่เปิดยาเดิม', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-area').innerHTML; }; tphHosxp.ipdList = async () => ({ items: IPD.slice() }); setView('md'); });
  await page.waitForSelector('#mdp-list .mdp-row');
  await page.locator('#mdp-list .mdp-row').first().getByText('📋 หัว MR').click();
  await page.waitForFunction(() => window.__printed);
  assert.equal(await page.evaluate(() => (window.__printed.match(/class="mrstk"/g) || []).length), 1);
  assert.match(await page.evaluate(() => window.__printed), /9999001/);
  assert.equal(await page.isVisible('#md-card'), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('รายชื่อผู้ป่วยใน (หัวสติกเกอร์ / MR + ยาเดิม) และยากลับบ้าน เรียงตามวัน-เวลา admit ไม่ใช่เตียง', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    tphHosxp.ipdList = async () => ({ items: [
      { an: 'A3', hn: '1', name: 'ค', regdate: '2026-11-02', regtime: '08:05', bed: '1', ward: '1', wardName: 'หญิง' },
      { an: 'A1', hn: '2', name: 'ก', regdate: '2026-10-30', regtime: '23:10', bed: '9', ward: '2', wardName: 'ชาย' },
      { an: 'A2', hn: '3', name: 'ข', regdate: '2026-11-02', regtime: '7:40', bed: '3', ward: '1', wardName: 'หญิง' },
    ] });
    tphHosxp.hme = async () => ({ now: '2026-11-03 10:00:00', station: false, orders: [
      { an: 'A3', orderNo: '2', hn: '1', name: 'ค', regdate: '2026-11-02', regtime: '08:05', date: '2026-11-03', time: '09:00', items: [] },
      { an: 'A1', orderNo: '1', hn: '2', name: 'ก', regdate: '2026-10-30', regtime: '23:10', date: '2026-11-03', time: '08:00', items: [] },
    ] });
  });
  await page.evaluate(() => loadIpd());
  await page.waitForFunction(() => IPD.length === 3);
  assert.deepEqual(await page.evaluate(() => IPD.map(x => x.an)), ['A1', 'A2', 'A3']);
  assert.deepEqual(await page.$$eval('#mdp-list .mdp-row .nm', a => a.map(e => e.textContent)), ['ก', 'ข', 'ค']);
  await page.evaluate(() => loadHme());
  await page.waitForFunction(() => HME.length === 2);
  assert.deepEqual(await page.evaluate(() => HME.map(o => o.an)), ['A1', 'A3']);
  assert.match(await page.textContent('#hme-list'), /admit 30 ต\.ค\. 69 23:10 น\./);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ยังไม่ admit: พิมพ์หัว MR ฟอร์มเดิมได้ — เตียง/AN/วัน admit เว้นว่าง · แพ้ยา/โรคประจำตัว bridge เก่าไม่ส่งมา = ว่าง', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    PRE = [{ an: '', vn: '6911300001', hn: '9999001', name: 'นายทดสอบ ระบบ', regdate: '2026-11-30', regtime: '09:12', dep: 'ER', ageY: 67, bw: null, pmh: '' }];
    window.__shot = () => document.getElementById('print-area').innerHTML;
    stkPrint = (h, fits) => { window.__mr = h; };
  });
  await page.evaluate(() => openMd('v6911300001'));
  await page.waitForFunction(() => MD && MD.items.length);
  assert.equal(await page.isDisabled('#mr-print'), false);
  assert.equal(await page.isDisabled('#mrmd-print'), false);
  await page.click('#mr-print');
  const txt = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__mr; return d.innerText.replace(/\s+/g, ' '); });
  assert.match(txt, /Medication Reconciliation · ตัวจริง/);
  assert.match(txt, /HN 9999001 · AN · Admit/);
  assert.match(txt, /อายุ 67 ปี · น้ำหนัก กก\./);
  assert.doesNotMatch(txt, /ไม่มีประวัติในระบบ|ไม่มีข้อมูลในระบบ|undefined/);
  assert.equal(await page.evaluate(() => (window.__mr.match(/class="bl"/g) || []).length), 8);   // เตียง AN admit น้ำหนัก × 2 ครึ่ง
  // bridge ใหม่ส่ง allergy/clinics มา (ว่าง) = ค้นแล้วไม่มี
  await page.evaluate(() => { MD.x.allergy = []; MD.x.clinics = ['คลินิกเบาหวาน']; window.__mr = ''; printMrMd(); });
  const t2 = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__mr; return d.innerText.replace(/\s+/g, ' '); });
  assert.match(t2, /แพ้ยา: ไม่มีประวัติในระบบ/);
  assert.match(t2, /โรคประจำตัว: คลินิกเบาหวาน/);
  assert.match(t2, /Amlodipine/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Pre-admit: ⚠️ น่าจะ admit (สั่ง Electrolyte ฯลฯ) ขึ้นก่อน · มีคลินิกโรคเรื้อรังก่อนในกลุ่มเดียวกัน · bridge เก่าไม่มีป้าย', async () => {
  const { ctx, page, errors } = await openPage();
  await page.evaluate(() => {
    const v = (vn, name, extra) => Object.assign({ an: '', vn, hn: '99990' + vn.slice(-2), name, regdate: '2026-11-30', regtime: '09:00', dep: 'ER' }, extra);
    PRE = [v('6911300001', 'ก ไม่มีแล็บ', {}),
           v('6911300002', 'ข แล็บ ไม่มีคลินิก', { labs: ['Electrolyte', 'BUN/Cr'], labAt: '09:20', clinics: [] }),
           v('6911300003', 'ค คลินิกอย่างเดียว', { labs: [], clinics: ['คลินิกเบาหวาน'] }),
           v('6911300004', 'ง แล็บ + คลินิก', { labs: ['Electrolyte'], labAt: '09:40', clinics: ['คลินิกความดัน'] })];
    renderPre();
  });
  assert.deepEqual(await page.$$eval('#mdpre-list .mdp-row .nm', a => a.map(e => e.textContent)),
    ['ง แล็บ + คลินิก', 'ข แล็บ ไม่มีคลินิก', 'ค คลินิกอย่างเดียว', 'ก ไม่มีแล็บ']);
  const tags = await page.$$eval('#mdpre-list .mdp-row', rs => rs.map(r => [...r.querySelectorAll('.pre-tag')].map(t => t.textContent.trim())));
  assert.match(tags[0][0], /⚠️ น่าจะ admit · Electrolyte 09:40 น\./);
  assert.match(tags[0][1], /คลินิกความดัน/);
  assert.match(tags[1][0], /Electrolyte, BUN\/Cr 09:20/);
  assert.equal(tags[2].length, 1);
  assert.deepEqual(tags[3], []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// ผู้ใช้ยืนยัน 2026-12-25: ยาพ่น MDI แก้หอบติ๊กให้ถึง 120 วันเหมือนกันทุกวิธีใช้ — เดิม "เวลามีอาการหอบ" ติ๊กแค่ 7 วัน แต่ "เวลาเหนื่อย, หอบ" 120 วัน
//   ยาพ่นแบบ NB ใน รพ. / ยาบรรเทาอาการอื่น / สั่ง stat ยังใช้กติกาเดิม
test('ยาเดิม MR: ยาพ่น MDI แก้หอบ (เมื่อมีอาการ) ติ๊กให้ถึง 120 วัน · NB/ยาแก้ปวด/stat ไม่เปลี่ยน', async () => {
  const { ctx, page, errors } = await openPage();
  const r = await page.evaluate(() => {
    const on = (o, date) => mdPick([Object.assign({ icode: 'm1', strength: '', qty: '1', dep: 'นัด คลินิก COPD', date }, o)], '2026-12-01', true)[0].on;
    const sal = { name: 'SALBUTAMOL(ventolin) MDI', units: 'ขวด MDI (200 dose)', form: 'Solution' }, ber = { name: 'BERODUAL ( MDI ) inhaler', units: 'กล่อง', form: 'POWDERS' };
    const U = ['กดพ่นยาทางปาก 2 ที แต่ละครั้งเว้นช่วงห่าง 3 นาที เวลามีอาการหอบ ทุก 4 ชั่วโมง', 'พ่นทางปาก 4 ที ทุก 4 ชั่วโมง เวลาเหนื่อย, หอบ',
      'กดพ่นยาทางปาก 2 ที ทุก 20 นาที ใน 1 ชั่วโมงแรกหากยังหอบ หลังจากนั้นพ่นยาทางปากทุก4ชั่วโมงเมื่อมีอาการ'];
    const each = date => U.flatMap(usage => [sal, ber].map(d => on({ ...d, usage }, date)));
    // visit เดียวกัน/ใหม่กว่ามียาพ่น NB ตัวเดียวกัน (พบ 25 จาก 313 visit) — MDI ที่ผู้ป่วยเอากลับบ้านต้องยังติ๊ก · ยาเม็ดตัวเดียวกันที่ใหม่กว่ายังชนะตามเดิม
    const two = (a, b) => Object.fromEntries(mdPick([a, b].map((d, i) => ({ icode: 'k' + i, strength: '', qty: '1', dep: 'นัด คลินิก COPD', date: '2026-10-01', ...d })), '2026-12-01', true).map(d => [d.icode, d.on]));
    const nb = { name: 'BERODUAL', units: 'dose', form: 'SOLUTIONS', usage: 'พ่นทางปาก 1 Nebule' };
    // เพิ่มจาก visit อื่นเอง: ยาพ่น MDI ติ๊กให้ ยาแก้ปวดไม่ติ๊ก
    MD = { x: { hn: '9999001', an: '690000001' }, items: [] };
    MDV = { visits: [{ vn: '1', date: '2026-09-01', items: [{ icode: 'm1', vn: '1', date: '2026-09-01', qty: '1', usage: U[0], ...ber },
      { icode: 'm2', vn: '1', date: '2026-09-01', qty: '10', name: 'TRAMADOL HCl(tramal)', units: 'แคปซูล', form: 'CAPSULE', usage: 'รับประทาน 1 เม็ด ทุก 6 ชั่วโมง เวลามีอาการปวด' }] }] };
    mdvAdd(0);
    return {
      d90: each('2026-09-02'), d150: each('2026-07-04'),
      neb: on({ name: 'BERODUAL', units: 'ขวด', form: 'SOLUTIONS', usage: 'พ่นยา 2 ซีซี + น้ำเกลือ 2 ซีซี ทุก 4 ชม. เมื่อมีอาการ' }, '2026-11-01'),
      pain: on({ name: 'TRAMADOL HCl(tramal)', units: 'แคปซูล', form: 'CAPSULE', qty: '10', usage: 'รับประทาน 1 เม็ด ทุก 6 ชั่วโมง เวลามีอาการปวด' }, '2026-11-01'),
      stat: on({ ...sal, usage: 'พ่นทางปาก 4 ที ทันที' }, '2026-11-30'),
      added: MD.items.map(d => d.on),
      nbFirst: two(nb, { ...ber, usage: U[0] }), nbNewer: two({ ...ber, usage: U[0] }, { ...nb, date: '2026-10-20' }),
      tabNewer: two({ ...sal, usage: U[0] }, { name: 'SALBUTAMOL', units: 'เม็ด', form: 'TABLETS', usage: 'รับประทาน 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น', qty: '180', date: '2026-10-20' }),
    };
  });
  assert.deepEqual(r, { d90: Array(6).fill(true), d150: Array(6).fill(false), neb: false, pain: false, stat: false, added: [true, false],
    nbFirst: { k0: false, k1: true }, nbNewer: { k0: true, k1: false }, tabNewer: { k0: false, k1: true } });
  assert.deepEqual(errors, []);
  await ctx.close();
});
