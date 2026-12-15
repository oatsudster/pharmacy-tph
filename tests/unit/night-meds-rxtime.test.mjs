// hosxp-bridge.ps1 /db/nightmeds — เวลาที่ใช้ตัดเวร ($rxt) ของยาที่สั่งใน ER แล้ว admit
// ดึงนิพจน์ SQL จริงจาก bridge แปลงเป็น JS แล้วลองกับข้อมูลสมมติ (ไม่ต่อ HOSxP)
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../helpers.mjs';

function rxtFn() {
  const src = read('hosxp-bridge/hosxp-bridge.ps1');
  const m = src.match(/\$rxt = \(([\s\S]*?)\)\r?\n/);
  assert.ok(m, 'หา $rxt ใน hosxp-bridge.ps1 ไม่เจอ');
  const sql = [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('');
  assert.ok(!/\$/.test(sql), 'นิพจน์ $rxt ต้องไม่มีตัวแปร PowerShell');
  const js = sql
    .replace(/(\b[oi]\.\w+) IS NULL/g, '($1 == null)')
    .replace(/ AND /g, ' && ').replace(/ OR /g, ' || ')
    .replace(/<>/g, '!==').replace(/([^<>!=])=(?!=)/g, '$1===');
  // ค่าเวลา/วันที่เป็นสตริง 'HH:MM:SS' / 'YYYY-MM-DD' เทียบแบบสตริงได้เหมือน MySQL
  const fns = {
    IF: (c, a, b) => (c ? a : b), IFNULL: (a, b) => (a == null ? b : a),
    GREATEST: (...a) => a.reduce((x, y) => (y > x ? y : x)), LEAST: (...a) => a.reduce((x, y) => (y < x ? y : x)),
    TIME: s => String(s).length > 8 ? String(s).slice(11, 19) : String(s), DATE: s => String(s).slice(0, 10),
  };
  // eslint-disable-next-line no-new-func
  const f = new Function('o', 'i', ...Object.keys(fns), `return ${js};`);
  return (o, i = {}) => f(o, i, ...Object.values(fns));
}
const inNight = t => t >= '19:30:00' || t < '08:00:00';

test('ER 18:31 แล้วคีย์ยา 20:04 admit 21:00 — นับเป็นยาเวรดึก (HN สมมติ, เคสจริง 14/12/69)', () => {
  const rxt = rxtFn();
  // HOSxP ตั้ง rxtime = vsttime = เวลามา ER ไม่ใช่เวลาคีย์
  const o = { an: '690009999', vstdate: '2026-12-14', rxdate: '2026-12-14', vsttime: '18:31:07', rxtime: '18:31:07',
    last_modified: '2026-12-14 20:04:36' };
  const i = { regdate: '2026-12-14', regtime: '21:00:20' };
  assert.equal(rxt(o, i), '20:04:36');
  assert.ok(inNight(rxt(o, i)));
  // ยาที่คีย์ก่อน 19:30 ในเวรเดียวกันยังเป็นของก่อนเวร
  assert.ok(!inNight(rxt({ ...o, last_modified: '2026-12-14 19:08:23' }, i)));
});
test('ER เช้ามืด 07:33 คีย์ยา 09:56 โดยเวรเช้า admit 10:28 — ไม่ใช่ยาเวรดึก', () => {
  const rxt = rxtFn();
  const o = { an: '690009998', vstdate: '2026-11-26', rxdate: '2026-11-26', vsttime: '07:33:29', rxtime: '07:33:29',
    last_modified: '2026-11-26 09:56:41' };
  assert.ok(!inNight(rxt(o, { regdate: '2026-11-26', regtime: '10:28:05' })));
});
test('แก้ยาหลัง admit ไปแล้ว — ใช้เวลา admit เป็นเพดาน ไม่เลื่อนตามเวลาแก้', () => {
  const rxt = rxtFn();
  const o = { an: '690009997', vstdate: '2026-12-10', rxdate: '2026-12-10', vsttime: '02:10:00', rxtime: '02:10:00',
    last_modified: '2026-12-10 11:49:00' };
  assert.equal(rxt(o, { regdate: '2026-12-10', regtime: '02:40:00' }), '02:40:00');
});
test('เคสเดิม: rxtime = เวลามา OPD เช้า, ER ค่ำ — ยังใช้เวลาคีย์ (HN 6000651 แบบสมมติ)', () => {
  const rxt = rxtFn();
  const i = { regdate: '2026-11-04', regtime: '21:30:00' };
  const base = { an: '690009996', vstdate: '2026-11-04', rxdate: '2026-11-04', vsttime: '20:10:00', rxtime: '10:41:00' };
  assert.ok(inNight(rxt({ ...base, last_modified: '2026-11-04 20:25:00' }, i)));
  assert.equal(rxt({ ...base, last_modified: '2026-11-04 13:47:00' }, i), '13:47:00');   // ยา OPD กลางวันที่ย้ายเข้า AN
  assert.equal(rxt({ ...base, last_modified: null }, i), '20:10:00');
});
test('OPD/ER ไม่มี AN คีย์ข้ามเที่ยงคืน — ใช้ vsttime (HN 5201422 แบบสมมติ)', () => {
  const rxt = rxtFn();
  const o = { an: '', vstdate: '2026-12-01', rxdate: '2026-12-01', vsttime: '23:53:00', rxtime: '00:01:00', last_modified: null };
  assert.equal(rxt(o), '23:53:00');
});
