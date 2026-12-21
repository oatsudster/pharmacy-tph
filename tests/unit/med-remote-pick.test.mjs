// บอท Telegram /med — เลือก visit ยาเดิม (hosxp-sync/md_abbr.mjs แบบกลุ่ม ที่ med_remote.py เรียก)
// เคสจริง 21/12/69 (HN 4700623): ได้ยาคลินิกกายภาพ + คลินิก DM เก่า (คนละรหัสคลินิก) + OPD แพทย์ทางเลือก (ยาหอมเมื่อมีอาการ) ปนมา
// ที่ต้องการคือ visit คลินิกเบาหวานนัด LAB ครั้งล่าสุดเท่านั้น — ข้อมูลข้างล่างเป็นข้อมูลสมมติ
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../helpers.mjs';

function pick(today, groups) {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'hosxp-sync', 'md_abbr.mjs')],
    { input: JSON.stringify({ today, groups }), encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const out = JSON.parse(p.stdout);
  assert.ok(out && Array.isArray(out.groups), 'md_abbr.mjs ต้องรับแบบกลุ่ม visit แล้วตอบ { groups }');
  return out.groups;
}
const tab = (icode, name, strength, usage, qty = 30) => ({ icode, name, strength, namePrint: '', usage, units: 'เม็ด', form: 'Tablet', qty });
const D1 = 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหารเช้า';
const D3 = 'รับประทานครั้งละ 1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-กลางวัน-เย็น';
const DM_DRUGS = [
  tab('9999001', 'Enalapril', '5 mg', D1), tab('9999002', 'Amlodipine', '5 mg', D1), tab('9999003', 'Metformin', '500 mg', D3),
  tab('9999004', 'Simvastatin', '20 mg', 'รับประทานครั้งละ ครึ่งเม็ด วันละ 1 ครั้ง หลังอาหารเย็น'),
  tab('9999005', 'Pioglitazone', '30 mg', D1), tab('9999006', 'Glipizide', '5 mg', 'รับประทานครั้งละ 1 เม็ด วันละ 2 ครั้ง ก่อนอาหาร เช้า-เย็น'),
];
const PAIN = [
  tab('9999010', 'Tramadol', '50 mg', 'รับประทานครั้งละ 1 แคปซูล เมื่อปวด ทุก 6 ชั่วโมง', 10),
  tab('9999011', 'Norgesic', '', D3, 20),
  { icode: '9999012', name: 'น้ำมันไพลPLI', strength: '20 ml', namePrint: '', usage: 'ทาบริเวณที่ปวด วันละ 2 ครั้ง เช้า-เย็น', units: 'ขวด', form: 'Oil', qty: 1 },
];
const scenario = () => [
  { date: '2026-11-07', rows: [{ icode: '9999020', name: 'ยาหอมเทพจิตรTPJ', strength: '30 g.', namePrint: '', units: 'ซอง', form: 'Powder', qty: 2,
    usage: 'รับประทานครั้งละ 7 เม็ด เมื่อมีอาการ ไม่ควรเกินวันละ 3 ครั้ง' }] },          // OPD แพทย์ทางเลือก
  { date: '2026-09-17', rows: DM_DRUGS },                                                      // คลินิกเบาหวานนัด LAB
  { date: '2026-05-21', rows: [...DM_DRUGS.map(d => ({ ...d, qty: 120 })), ...PAIN] },          // คลินิก DM (รหัสคลินิกเก่า)
  { date: '2026-04-17', rows: [...PAIN, tab('9999013', 'Paracetamol', '500 mg', 'รับประทานครั้งละ 1 เม็ด เมื่อปวด ทุก 4-6 ชั่วโมง', 10)] }, // กายภาพบำบัด
];

test('ยาเดิม /med: เหลือแค่ visit คลินิกเบาหวานล่าสุด — ซ่อนกายภาพ, DM เก่าที่ยาซ้ำ, สมุนไพรเมื่อมีอาการ (เคส 21/12/69)', () => {
  const g = pick('2026-12-21', scenario());
  assert.deepEqual(g.map(x => x.keep), [false, true, false, false]);
  assert.deepEqual(g.map(x => x.why), ['symptom', '', 'dup', 'symptom']);
  assert.equal(g[1].items.filter(i => i.show).length, 6, 'ยาเบาหวาน/ความดัน/ไขมันครบ 6 ตัว');
  assert.equal(g[1].dup, 0);
});

test('visit เก่าที่มียาเรื้อรังตัวใหม่ยังแสดง แต่เฉพาะตัวที่ไม่ซ้ำกับครั้งใหม่กว่า', () => {
  const s = scenario();
  s[2].rows.push(tab('9999030', 'Allopurinol', '100 mg', D1));   // ได้จากคลินิกอื่นเมื่อ พ.ค. ยังไม่มีใน visit ใหม่กว่า
  const g = pick('2026-12-21', s);
  assert.equal(g[2].keep, true);
  assert.deepEqual(g[2].items.filter(i => i.show).map(i => i.name.split(' ')[0]), ['Allopurinol']);
  assert.equal(g[2].dup, 6);
  assert.ok(g[2].items.filter(i => /Tramadol|Norgesic/.test(i.name)).every(i => !i.show), 'ยาแก้ปวดไม่แสดง');
});

test('visit ภายใน 7 วันแสดงทุกรายการ (ยาระยะสั้นยังกินอยู่) และไม่มียาเรื้อรังเลย = แสดง visit ล่าสุด', () => {
  const recent = pick('2026-04-20', [scenario()[3]]);
  assert.equal(recent[0].keep, true);
  assert.equal(recent[0].why, '');
  assert.ok(recent[0].items.every(i => i.show));
  const old = pick('2026-12-21', [scenario()[0], scenario()[3]]);
  assert.deepEqual(old.map(x => x.keep), [true, false]);
  assert.equal(old[0].why, 'fallback');
});

test('แบบรายการเดิม (array) ยังได้ชื่อ/วิธีใช้ย่อเหมือนเดิม', () => {
  const p = spawnSync(process.execPath, [path.join(ROOT, 'hosxp-sync', 'md_abbr.mjs')],
    { input: JSON.stringify([DM_DRUGS[0]]), encoding: 'utf8' });
  const out = JSON.parse(p.stdout);
  assert.ok(Array.isArray(out) && out.length === 1);
  assert.match(out[0].name, /Enalapril/);
  assert.ok(out[0].use);
});
