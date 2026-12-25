// กติกาสติกเกอร์ที่ผู้ใช้เคยแจ้ง/ตัดสินแล้ว — ห้ามกลับมาเป็นแบบเดิม (ผู้ใช้ขอ 2026-12-03 "ไม่อยากให้เกิดซ้ำ")
// แต่ละข้อมีวันที่/commit ที่แก้ · แก้ปัญหาใหม่ที่ผู้ใช้แจ้ง = เพิ่มข้อในไฟล์นี้ (หรือไฟล์เทสต์ที่ตรงกว่า) ทุกครั้ง
// ข้อมูลสมมติทั้งหมด บล็อกเน็ต ไม่สั่งพิมพ์จริง
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

let browser, page, errors;
before(async () => {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('tph_auth_v1', '1'); window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  page = await ctx.newPage();
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(ROOT, 'rx-sticker.html')).href);
  await page.waitForTimeout(500);
  // ตัวช่วยในหน้า: สร้างยา + ตรวจข้อบังคับของดวง (แถวที่ไม่ได้แยกสองบรรทัดต้องบรรทัดเดียว · ไม่ล้นกรอบ)
  await page.evaluate(() => {
    let g = 0;
    window.T = {
      it: (name, l1, l2 = '', o = {}) => Object.assign({ icode: 'x' + (++g), guid: 'g' + g, name, strength: '', units: 'เม็ด', qty: 30, line1: l1, line2: l2, line3: '' }, o),
      bad(list) {
        const rg = document.createRange();
        return list.flatMap(x => {
          const bd = x.querySelector('.bd'), r = bd.getBoundingClientRect(), out = [];
          if (bd.scrollHeight > bd.clientHeight + 1 || bd.querySelector('table').scrollWidth > bd.clientWidth + 0.5) out.push('ล้นกรอบ');
          x.querySelectorAll('tr[data-k]').forEach(tr => ['.dn', '.u', '.q'].forEach(q => {
            const c = tr.querySelector(q); rg.selectNodeContents(c); const b = rg.getBoundingClientRect();
            if (b.height > parseFloat(getComputedStyle(c).fontSize) * 1.9) out.push('ตกบรรทัด: ' + c.textContent);
            if (b.right > r.right + 0.5) out.push('ล้นขวา: ' + c.textContent);
          }));
          x.querySelectorAll('tr.sp1 td.q').forEach(c => { rg.selectNodeContents(c); if (rg.getBoundingClientRect().height > parseFloat(getComputedStyle(c).fontSize) * 1.9) out.push('จำนวนตกบรรทัด: ' + c.textContent); });
          return out;
        });
      },
      opd(items, v = {}) {
        const vn = 'v' + (++g);
        CUR = { hn: '9999100', now: '2026-12-03 10:00:00', visits: [Object.assign({ vn, date: '2026-12-03', nextDate: '2027-04-08', time: '10:00', queue: '1', name: 'นายทดสอบ ระบบ', items }, v)] };
        items.forEach(x => { CHECK[x.guid] = true; COPIES[x.guid] = 1; });
        render(); printOpdSum(vn);
        return [...document.querySelectorAll('#print-area .hmestk')];
      },
      hme(items) {
        const o = { an: 'a' + (++g), hn: '9999101', name: 'นายทดสอบ ระบบ', orderNo: 'o' + g, type: 'HMe', date: '2026-12-03', time: '10:00', dchdate: '2026-12-03', ward: 'ผู้ป่วยใน', bed: '01', items };
        HME.push(o); printHme([hmeKey(o)]);
        return [...document.querySelectorAll('#print-area .hmestk')];
      },
    };
  });
});
after(async () => { await browser.close(); });

const ev = f => page.evaluate(f);

test('ชื่อยา/วิธีใช้/หน่วยบนใบสรุป (HMe + OPD)', async () => {
  const r = await ev(() => {
    const d = (icode, name, l1, l2 = '') => hmeDrug({ icode, name, line1: l1, line2: l2 });
    return {
      sodamint: d('1000278', 'Sodium bicarbonate', 'รับประทานครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร').name,          // 466103f 2026-12-02
      cafergot: d('1460089', 'Ergotamine+Caffeine', 'รับประทานครั้งละ 1 เม็ด').name,                              // deffc20 2026-12-02
      norgesic: d('1480321', 'Orphenadrine/Paracetamol', 'รับประทานครั้งละ 1 เม็ด').name,                         // e5f6508 2026-11-19
      mixtard: d('1480315', 'Mixtard', 'ฉีดเข้าใต้ผิวหนัง 10 ยูนิต ก่อนอาหารเช้า 6 ยูนิต ก่อนอาหารเย็น'),         // 36290fd 2026-12-03
      mixtardHs: d('1480316', 'Mixtard', 'ฉีดเข้าใต้ผิวหนัง 10 ยูนิต ก่อนนอน').use,
      ors: d('1000219', 'ORS(รสส้ม)', '1 ซอง ละลายน้ำต้มสุกที่ตั้งไว้เย็น 1 แก้ว', 'จิบบ่อย ๆ แทนน้ำ'),           // 177d2ef 2026-12-03
      tab: d('1540006', 'SimVastatin(zocor) (NL)', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง ก่อนนอน'),            // c6b5284 ชื่อสามัญ + ขนาด, ย่อ 1 x 1 hs
      saline: hmeUnit('ถุง', { icode: '1000214' }),                                                              // 7e4aa3e 2026-12-03
      mdi: hmeUnit('ขวด (MDI)', { name: 'Salbutamol MDI' }),                                                     // 3421282 2026-11-15 MDI = หลอด
      thai: hmeUnit('เม็ด (tab)', { name: 'Amlodipine' }),                                                       // 3421282 หน่วยไทยตาม HOSxP
      alcohol: HME_SKIP.test('ALCOHOL 70% 60 ml') && HME_SKIP.test('แอลกอฮอล์ 70%'),
      riStat: mdAbbr('ฉีดเข้าใต้ผิวหนัง 8 ยูนิต ทันที'),                                                         // 4bb2547 2026-12-03
      mixDup: mdAbbr('ฉีดเข้าใต้ผิวหนัง 6 ยูนิต ก่อนอาหารเช้า 4 ยูนิต ก่อนอาหารเย็น วันละ 2 ครั้ง ก่อนอาหาร เช้า เย็น'),
    };
  });
  assert.equal(r.sodamint, 'Sodamint 300 mg');
  assert.equal(r.cafergot, 'Cafergot 1/100 mg');
  assert.equal(r.norgesic, 'Norgesic');
  assert.deepEqual(r.mixtard, { name: 'Mixtard Insulin 70/30', use: '10-0-6 u SC' });
  assert.equal(r.mixtardHs, '10 u SC hs');
  assert.deepEqual(r.ors, { name: 'ORS', use: '1 ซอง/น้ำ 1 แก้ว จิบแทนน้ำ' });
  assert.deepEqual(r.tab, { name: 'Simvastatin 20 mg', use: '1 x 1 hs' });
  assert.equal(r.saline, 'ขวด');
  assert.equal(r.mdi, 'หลอด');
  assert.equal(r.thai, 'เม็ด');
  assert.equal(r.alcohol, true);
  assert.equal(r.riStat, '8 u SC stat');
  assert.equal(r.mixDup, '6-0-4 u SC ac');
});

test('ใบสรุปยา OPD: ยาไหนพิมพ์ ยาไหนไม่พิมพ์ (81ee33c 02b4bfb adf5ec3 21df959 2575435)', async () => {
  const r = await ev(() => {
    const v = { date: '2026-12-03', nextDate: '2027-04-02' };   // นัด 120 วัน
    const on = it => opdSumToAppt(v, it);
    return {
      chronicShort: on(T.it('Amlodipine 5 mg', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหาร เช้า', { qty: 60 })),   // หักยาเหลือแล้ว ยังพิมพ์
      prn: on(T.it('Paracetamol 500 mg', 'รับประทานครั้งละ 1 เม็ด', 'เวลาปวดหรือมีไข้ ทุก 4-6 ชั่วโมง', { qty: 20 })),
      inhaler: on(T.it('Salbutamol MDI', 'กดพ่นยาทางปาก 2 ที', 'เวลามีอาการหอบ', { qty: 1, units: 'ขวด' })),
      // HN จริง 2026-12-09 (ข้อมูลสมมติแทน): HOSxP ตั้ง form ของ Salbutamol MDI เป็น Solution → เคยถูกตัดเหมือน NB
      mdiSolution: on(T.it('SALBUTAMOL(ventolin) MDI', 'กดพ่นยาทางปาก 2 ที', 'แต่ละครั้งเว้นช่วงห่าง 3 นาที', { strength: '100 mcg.', form: 'Solution', qty: 3, units: 'ขวด MDI (200 dose)', line3: 'เวลามีอาการหอบ ซ้ำได้ทุก 4 ชั่วโมง' })),
      neb: on(T.it('BERODUAL 20 ml solution', 'พ่นฝอยละออง 1 cc + NSS 3 cc', '', { qty: 1 })),
      amoxi: on(T.it('Amoxicillin 500 mg', 'รับประทานครั้งละ 1 แคปซูล', 'วันละ 3 ครั้ง หลังอาหาร', { qty: 21 })),
      herb: on(T.it('ขมิ้นชัน 500 mg', 'รับประทานครั้งละ 2 แคปซูล', 'วันละ 3 ครั้ง หลังอาหาร', { qty: 720 })),
      oldMed: on(T.it('ยาเดิม......', 'Lercanidipine 20 mg รับประทานครั้งละ 1 เม็ด ก่อนอาหารเช้า', '', { qty: 120 })),
      sennaShort: on(T.it('มะขามแขก', 'รับประทานครั้งละ 2 เม็ด', 'ก่อนนอน', { icode: '1460324', qty: 20 })),
      cannabis: on(T.it('น้ำมันกัญชา', 'หยดใต้ลิ้น 1 หยด', 'ก่อนนอน', { icode: '1650224', qty: 1 })),
      insulin: on(T.it('Mixtard Insulin 70/30', 'ฉีดเข้าใต้ผิวหนัง 10 ยูนิต ก่อนอาหารเช้า', '', { qty: 2 })),
    };
  });
  assert.deepEqual(r, { chronicShort: true, prn: false, inhaler: true, mdiSolution: true, neb: false, amoxi: true, herb: false, oldMed: true, sennaShort: false, cannabis: true, insulin: true });
});

test('ใบสรุปยา OPD: หัวดวง หน้า 90×60 จำนวน #N ชื่อยาวไม่ถูกตัด (4ea6a23 7ffff5d e00b48e 5cf0c0c)', async () => {
  const r = await ev(() => {
    const st = T.opd([T.it('Amlodipine 5 mg', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหาร เช้า', { qty: 120 })],
      { name: 'นางสาวพรรณวดีศรีสุวรรณ ประเสริฐวงศ์ตระกูลชัย' });
    const hd = st[0].querySelector('.hd > span:first-child');
    return { hd2: st[0].querySelector('.hd2').textContent.replace(/\s+/g, ' ').trim(), q: st[0].querySelector('td.q').textContent,
      size: document.getElementById('page-size').textContent, nameCut: hd.scrollWidth > hd.clientWidth + 0.5 || /…/.test(hd.textContent),
      nameFull: hd.textContent.includes('ประเสริฐวงศ์ตระกูลชัย'), bad: T.bad(st) };
  });
  assert.match(r.hd2, /^รับยาวันที่ 3 ธ\.ค\. 69 · นัดครั้งถัดไป 8 เม\.ย\. 70 ยา 1 รายการ$/);
  assert.equal(r.q, '#120');
  assert.match(r.size, /90mm 60mm/);
  assert.equal(r.nameCut, false);
  assert.equal(r.nameFull, true);
  assert.deepEqual(r.bad, []);
});

test('ใบสรุปยา OPD/HMe: เต็มดวง ยาตัวละบรรทัดเดียว (6febb25 29e7f23 641dc9a 3618766)', async () => {
  const r = await ev(() => {
    const D = ['Amlodipine 5 mg', 'Losartan 50 mg', 'Simvastatin 20 mg', 'Metformin 500 mg', 'Glipizide 5 mg', 'Aspirin 81 mg', 'Folic acid 5 mg',
      'Calcium carbonate 600 mg', 'Enalapril 5 mg', 'Atenolol 50 mg', 'HCTZ 25 mg', 'Omeprazole 20 mg', 'Vitamin B1-6-12'];
    const many = D.map(n => T.it(n, 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหาร เช้า', { qty: 120 }));
    const o13 = T.opd(many);
    // ยาวจนต้องแยกบรรทัด (DMPA) + ยาอื่น 9 ตัว = ยังดวงเดียว
    const dmpa = T.it('DMPA 150 mg inj', 'ฉีดเข้ากล้ามเนื้อ 1 เข็ม ทุก 3 เดือน (ฉีดแล้ว 14/9/69 นัดครั้งหน้า 14/12/69 ห้ามเลื่อน)', '', { icode: '1460145', qty: 1, units: 'ขวด' });
    const h10 = T.hme([dmpa, ...many.slice(0, 9).map(x => Object.assign({}, x, { guid: x.guid + 'h' }))]);
    // จำนวนยาว "#11 / 3" ไม่ตกบรรทัด (2026-12-02)
    const q = T.opd([T.it('Paracetamol 500 mg', 'รับประทานครั้งละ 1 เม็ด เวลาปวดหรือมีไข้ ห่างกันอย่างน้อย 4-6 ชั่วโมง ไม่เกินวันละ 8 เม็ด ห้ามใช้ติดต่อกันเกิน 5 วัน', '', { qty: '11 / 3' }),
      T.it('Amlodipine 5 mg', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง หลังอาหาร เช้า', { qty: 120 })]);
    const minFs = st => Math.min(...st.flatMap(x => [...x.querySelectorAll("tr")].map(tr => { const s = tr.style.fontSize || x.querySelector(".bd").style.fontSize; return parseFloat(s); })));
    return { o13: o13.length, o13bad: T.bad(o13), o13fs: minFs(o13), h10: h10.length, h10bad: T.bad(h10), qbad: T.bad(q) };
  });
  assert.equal(r.o13, 1);
  assert.deepEqual(r.o13bad, []);
  assert.ok(r.o13fs >= 6.5, 'ตัวอักษร ' + r.o13fs);
  assert.equal(r.h10, 1);
  assert.deepEqual(r.h10bad, []);
  assert.deepEqual(r.qbad, []);
});

test('ยากลับบ้าน 5 รายการ มี ORS + มะขามป้อม + 30 แค็บซูล: ทุกตัวบรรทัดเดียว ยอมย่อดวงได้ถึง 7.5pt (ผู้ใช้เลือก 2026-12-03)', async () => {
  const r = await ev(() => {
    const st = T.hme([T.it('Paracetamol', 'รับประทานครั้งละ 1 เม็ด', 'ทุก 4-6 ชั่วโมง เวลาปวดหรือมีไข้', { icode: '1000227', qty: 20 }),
      T.it('Guaifenesin', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น', { icode: '1590001', qty: 20 }),
      T.it('ORS(รสส้ม)', '1 ซอง ละลายน้ำต้มสุกที่ตั้งไว้เย็น 1 แก้ว', 'จิบบ่อย ๆ แทนน้ำ', { icode: '1000219', qty: 5, units: 'ซอง' }),
      T.it('Amoxicillin', 'รับประทานครั้งละ 1 แคปซูล', 'วันละ 3 ครั้ง หลังอาหาร เช้า กลางวัน เย็น', { icode: '1000030', qty: 30, units: 'แค็บซูล' }),
      T.it('มะขามป้อม MKP 120 ml.', 'จิบเมื่อมีอาการไอ', '', { qty: 1, units: 'ขวด' })]);
    const fs = st.flatMap(x => [...x.querySelectorAll('tr')].map(tr => parseFloat(tr.style.fontSize || x.querySelector('.bd').style.fontSize)));
    return { n: st.length, split: st.flatMap(x => [...x.querySelectorAll('tr.sp1')]).length, min: Math.min(...fs), bad: T.bad(st) };
  });
  assert.equal(r.n, 1);
  assert.equal(r.split, 0, 'มีแถวสองบรรทัด');
  assert.ok(r.min >= 7.5, 'ตัวอักษร ' + r.min);
  assert.deepEqual(r.bad, []);
});

test('ยาเดิมผู้ป่วยใน: แล็บ "น่าจะ admit" จาก bridge เป็นข้อความ ไม่ทำรายชื่อพัง · พิมพ์ตอนไม่ได้ติ๊ก = แจ้ง (3c1e84e 904dfff)', async () => {
  const r = await ev(() => {
    const t = [preBadge({ labs: 'BUN/Cr' }), preBadge({ labs: '' }), preBadge({ labs: ['Electrolyte', 'BUN/Cr'] }), preBadge({})];
    MD = { x: { hn: '9999102', an: '1', name: 'ทดสอบ' }, items: [{ name: 'A', on: false }] };
    const p0 = window.__printed || 0; printMd();
    return { t: t.map(h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()), printed: (window.__printed || 0) - p0, msg: document.getElementById('status').textContent };
  });
  assert.match(r.t[0], /BUN\/Cr/);
  assert.equal(r.t[1], '');
  assert.match(r.t[2], /Electrolyte, BUN\/Cr/);
  assert.equal(r.printed, 0);
  assert.match(r.msg, /ยังไม่ได้ติ๊ก/);
});

test('หัว MR: โรคประจำตัวยาวไม่เบียด HN/อายุหาย · ตัด "Rx Note …" (7feeae3)', async () => {
  const r = await ev(() => {
    const x = { hn: '9999103', an: '690000001', name: 'นายทดสอบ ระบบ', bed: '05', regdate: '2026-12-03', regtime: '10:00', bw: '60', birthday: '1960-01-01',
      pmh: 'DM, HT, DLP, CKD stage 3, Gout, BPH, OA knee, old CVA, AF on warfarin, COPD, hypothyroid, anemia of chronic disease Rx Note: ผู้ป่วยมียาเหลือที่บ้าน', allergy: ['Penicillin'] };
    const pa = document.getElementById('print-area');
    pa.innerHTML = mrHtml([x]); pa.style.cssText = 'display:block;position:fixed;left:-300mm;top:0'; mrFit(pa);
    const half = pa.querySelector('.half'), lns = [...half.querySelectorAll('.ln')];
    const out = { lnH: lns.map(l => l.getBoundingClientRect().height), text: half.textContent, over: half.scrollHeight > half.clientHeight + 1 };
    pa.style.cssText = '';
    return out;
  });
  assert.ok(r.lnH.length >= 2 && r.lnH.every(h => h > 5), 'บรรทัด HN/อายุ สูง ' + r.lnH.join(','));
  assert.match(r.text, /HN 9999103/);
  assert.doesNotMatch(r.text, /Rx Note|ยาเหลือที่บ้าน/);
});

// พบตอนตรวจ 2026-12-25 (ผู้ใช้ยืนยันให้แก้): "… Via Spacer" หายจากตัวย่อ เหลือแค่ "3 puff bid" — คำสั่งต้องไม่หายจากสติกเกอร์
test('ยาพ่น "Via Spacer" ไม่หายจากตัวย่อ และไม่ล้นดวง (HMe + OPD)', async () => {
  const r = await ev(() => {
    const U = 'กดพ่นยาทางปาก 3 ที แต่ละครั้งเว้นช่วงห่าง 3 นาที วันละ 2 เวลา เช้า-เย็น';
    const items = () => [T.it('SeRoflo (MDI) 25/125 mcg./dose', U, 'Via Spacer', { icode: '1540011', units: 'หลอด', qty: 2 }),
      T.it('SimVastatin(zocor) (NL)', 'รับประทานครั้งละ 1 เม็ด', 'วันละ 1 ครั้ง ก่อนนอน')];
    const h = T.hme(items()), hb = T.bad(h), ht = h.map(x => x.textContent).join(' '), o = T.opd(items());
    return { plain: mdAbbr(U), spacer: mdAbbr(U + ' Via Spacer'), prn: mdAbbr('พ่นทางปาก 2 ที เวลาเหนื่อย, หอบ (ผ่าน spacer)'),
      other: mdAbbr('พ่นทางปาก 2 ที วันละ 2 ครั้ง เช้า เย็น off if tremor'), hb, ht, ob: T.bad(o), ot: o.map(x => x.textContent).join(' ') };
  });
  assert.equal(r.plain, '3 puff bid');
  assert.equal(r.spacer, '3 puff bid via spacer');
  assert.equal(r.prn, '2 puff prn via spacer');
  assert.equal(r.other, 'พ่นทางปาก 2 ที วันละ 2 ครั้ง เช้า เย็น off if tremor');   // คำอังกฤษอื่นที่ไม่รู้จัก = ข้อความเดิม
  assert.match(r.ht, /3 puff bid via spacer/); assert.match(r.ot, /3 puff bid via spacer/);
  assert.deepEqual(r.hb, []); assert.deepEqual(r.ob, []);
});

test('ไม่มี error ในหน้า', () => { assert.deepEqual(errors, []); });
