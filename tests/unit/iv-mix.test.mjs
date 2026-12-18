// ผสมสารน้ำเฉพาะราย (2026-12-18) — สารน้ำขวด 500/1000 ml ของ รพ. + 50% Dextrose 50 ml ให้ได้ % ตาม order
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContext, loadLib } from '../helpers.mjs';

const M = loadLib(makeContext(), 'lib/iv-mix.js').TphIvMix;
const P = t => JSON.parse(JSON.stringify(M.parseOrder(t)));

test('อ่าน order หลายแบบ', () => {
  assert.deepEqual(P('D12%NSS'), { ok: true, dex: 12, salt: 0.9, vol: null });
  assert.deepEqual(P('D10S'), { ok: true, dex: 10, salt: 0.9, vol: null });
  assert.deepEqual(P('D-10-S'), { ok: true, dex: 10, salt: 0.9, vol: null });
  assert.deepEqual(P('12.5%D/N/2'), { ok: true, dex: 12.5, salt: 0.45, vol: null });
  assert.deepEqual(P('D10 N/3 1000 ml'), { ok: true, dex: 10, salt: 0.3, vol: 1000 });
  assert.deepEqual(P('D5S/5'), { ok: true, dex: 5, salt: 0.18, vol: null });
  assert.deepEqual(P('D10W'), { ok: true, dex: 10, salt: 0, vol: null });
  assert.deepEqual(P('D7.5 0.45% NaCl'), { ok: true, dex: 7.5, salt: 0.45, vol: null });
  assert.deepEqual(P('D10 in NSS 500ml'), { ok: true, dex: 10, salt: 0.9, vol: 500 });
  assert.equal(P('D10 AR').salt, 'ar');
  assert.equal(P('abc').ok, false);
  assert.equal(P('D10 LRS').ok, false);
});

test('D10S: แนะนำ D5S 1000 ดึงออก 111 + 50%D 111 ml (3 ขวด) — ไม่ใช่ NSS ที่ต้องเติม 200', () => {
  const r = M.compute(M.parseOrder('D10S'));
  const p = r.plans[0];
  assert.equal(p.base.icode, '1000100');
  assert.equal(p.withdraw, 111);
  assert.equal(p.d50, 111);
  assert.equal(p.d50Vials, 3);
  assert.equal(p.final, 1000);
  assert.ok(Math.abs(p.dexAct - 10) < 0.05);
  const nss = r.plans.find(q => q.base.icode === '1000215');
  assert.equal(nss.d50, 200);
  assert.ok(Math.abs(nss.naAct - 0.72) < 0.001);
});

test('D12%NSS: ความเข้มข้นจริงหลังปัด ml + เตือน osmolarity > 900', () => {
  const p = M.compute(M.parseOrder('D12%NSS')).plans[0];
  assert.equal(p.d50, 156);            // 1000 × 7/45 = 155.6
  assert.ok(Math.abs(p.dexAct - 12) < 0.05);
  assert.ok(p.warnings.some(w => /central line/.test(w)));
});

test('D12.5 N/2 ใช้ 10%D/N/2 เป็นฐาน (ต้องเติมน้อยสุด)', () => {
  const p = M.compute(M.parseOrder('D12.5 N/2')).plans[0];
  assert.equal(p.base.icode, '1600004');
  assert.equal(p.d50, 63);             // 1000 × 2.5/40 = 62.5
});

test('สั่ง 500 ml แต่ NSS มีแค่ขวด 1000 → ดึงออกให้เหลือแล้วเติมจนได้ 500', () => {
  const p = M.compute(M.parseOrder('D10S 500 ml')).plans[0];
  assert.equal(p.final, 500);
  assert.equal(p.d50, 56);             // 500 × 5/45
  assert.equal(p.withdraw, 1000 - (500 - 56));
});

test('สั่ง 1000 ml แต่ D5S/3 มีแค่ 500 → 2 ขวด', () => {
  const p = M.compute(M.parseOrder('D10 N/3 1000 ml')).plans[0];
  assert.equal(p.base.vol, 500);
  assert.equal(p.bottles, 2);
});

test('เติมเพิ่มไม่ดึงออก: x = V(C−b)/(50−C) ปริมาตรรวมเกินขวด', () => {
  const p = M.compute(M.parseOrder('D10S'), { mode: 'add' }).plans[0];
  assert.equal(p.withdraw, 0);
  assert.equal(p.d50, 125);            // 1000 × 5/40
  assert.equal(p.final, 1125);
  assert.ok(Math.abs(p.dexAct - 10) < 0.05);
});

test('ชดเชย NaCl ด้วย 3% NaCl: ได้ทั้ง dextrose และ NaCl ตาม order', () => {
  for (const mode of ['withdraw', 'add']) {
    const p = M.compute(M.parseOrder('D12%NSS'), { naFix: true, mode }).plans[0];
    assert.ok(p.nacl3 > 0);
    assert.ok(Math.abs(p.dexAct - 12) < 0.06, mode + ' dex ' + p.dexAct);
    assert.ok(Math.abs(p.naAct - 0.9) < 0.01, mode + ' na ' + p.naAct);
  }
});

test('ต่ำกว่าสารน้ำที่มี / ไม่มีสารน้ำชนิดนั้น → แจ้ง ไม่คำนวณมั่ว', () => {
  assert.equal(M.compute({ dex: 3, salt: 0.45 }).ok, false);   // D5S/2 มี 5% อยู่แล้ว
  assert.equal(M.compute({ dex: 10, salt: 0.6 }).ok, false);
  assert.equal(M.compute({ dex: 60, salt: 0.9 }).ok, false);
  const same = M.compute({ dex: 5, salt: 0.9 }).plans[0];
  assert.equal(same.d50, 0); assert.equal(same.withdraw, 0);
});
