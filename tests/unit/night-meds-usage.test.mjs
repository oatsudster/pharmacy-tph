// night-meds.html (แท็บ 🌙 ใน rx-sticker.html) — วิธีใช้ย่อหลังจำนวนยา ใช้ mdAbbr ของหน้าแม่ (rx-sticker.html)
// ข้อมูลสมมติทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, extractFn, makeContext } from '../helpers.mjs';

function setup({ withParent = true } = {}) {
  const ctx = makeContext();
  if (withParent) {
    const parent = makeContext();
    const html = read('rx-sticker.html');
    vm.runInContext(html.slice(html.indexOf('// @shared-md-begin'), html.indexOf('// @shared-md-end')), parent);
    ctx.parent = parent;
  } else ctx.parent = ctx;
  ctx.drugLabel = x => x.drug; ctx.formGroup = () => [1, 'ยาเม็ด'];
  vm.runInContext(extractFn('night-meds.html', 'useAbbr') + '\n' + extractFn('night-meds.html', 'sumItems'), ctx);
  return ctx;
}
const item = (o) => Object.assign({ icode: '1000001', units: 'เม็ด', include: true, key: 'v1', drug: 'ยาทดสอบ', qty: 10,
  line1: 'รับประทาน ครั้งละ 1 เม็ด', line2: 'วันละ 3 ครั้ง หลังอาหาร', line3: 'เช้า-เที่ยง-เย็น' }, o);

test('ยาเม็ดแปลงเป็นตัวย่อแบบสติกเกอร์ MR', () => {
  assert.equal(setup().useAbbr(item()), '1 x 3 pc');
});
test('บรรทัดจุดไข่ปลาถูกตัดทิ้ง และ bridge เก่า (ไม่มี line1) ใช้ usage', () => {
  const c = setup();
  assert.equal(c.useAbbr(item({ line3: '..........' , line2: 'วันละ 1 ครั้ง ก่อนนอน', line1: 'รับประทาน ครั้งละ 1 เม็ด' })), '1 x 1 hs');
  const old = { usage: 'รับประทาน ครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น' };
  assert.equal(c.useAbbr(old), '1 x 3 pc');
});
test('แปลงไม่ได้ = ข้อความเดิม · เปิดหน้าเดี่ยว (ไม่มี mdAbbr) = ข้อความเดิม', () => {
  assert.equal(setup().useAbbr(item({ line1: 'ฉีด IV 40 mg stat', line2: '', line3: '' })), 'ฉีด IV 40 mg stat');
  assert.equal(setup({ withParent: false }).useAbbr(item()), 'รับประทาน ครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น');
});
test('ยาตัวเดียวกันสั่งซ้ำ: รวมจำนวน วิธีใช้ไม่ซ้ำ / ต่างกันเก็บทั้งคู่', () => {
  const c = setup();
  const r = c.sumItems([item({ qty: 10 }), item({ qty: 5 }), item({ qty: 2, line1: 'รับประทาน ครั้งละ 1 เม็ด', line2: 'วันละ 1 ครั้ง ก่อนนอน', line3: '' })]);
  assert.equal(r.length, 1);
  assert.equal(r[0].qty, 17);
  assert.deepEqual([...r[0].uses], ['1 x 3 pc', '1 x 1 hs']);
});
