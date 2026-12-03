// วิธีใช้อินซูลินย่อภาษาอังกฤษ (lib/md-abbr.js mdAbbrIns) — ใบสรุปรายการยา OPD ผู้ใช้แจ้ง 2026-12-03
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, makeContext } from '../helpers.mjs';

const ctx = makeContext();
vm.runInContext(read('lib/md-abbr.js') + ';globalThis.mdAbbrT = mdAbbr;', ctx);
const A = s => ctx.mdAbbrT(s);

test('Mixtard: มื้อซ้ำท้ายประโยค "วันละ 2 ครั้ง ก่อนอาหาร เช้า เย็น" ไม่ทำให้กลับเป็นภาษาไทย', () => {
  assert.equal(A('ฉีดเข้าใต้ผิวหนัง 6 ยูนิต ก่อนอาหารเช้า 4 ยูนิต ก่อนอาหารเย็น วันละ 2 ครั้ง ก่อนอาหาร เช้า เย็น'), '6-0-4 u SC ac');
  assert.equal(A('ฉีดเข้าใต้ผิวหนัง 16 ยูนิต ก่อนอาหารเช้า 8 ยูนิต ก่อนอาหารเย็น'), '16-0-8 u SC ac');
  // มื้อท้ายไม่ตรงกับมื้อที่มีขนาด = ไม่เดา
  const t = 'ฉีดเข้าใต้ผิวหนัง 6 ยูนิต ก่อนอาหารเช้า วันละ 2 ครั้ง ก่อนอาหาร เช้า เย็น';
  assert.equal(A(t), t);
});
test('RI ฉีดครั้งเดียว "8 ยูนิต ทันที" → 8 u SC stat', () => {
  assert.equal(A('ฉีดเข้าใต้ผิวหนัง 8 ยูนิต ทันที'), '8 u SC stat');
  assert.equal(A('ฉีด RI 8 ยูนิต ทันที'), 'ฉีด RI 8 ยูนิต ทันที');
});
