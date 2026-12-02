// clinic.html หน้าต่างจ่ายยาเภสัช — ยาที่แพทย์ปรับ: ป้ายประเภท + วิธีใช้ย่อภาษาอังกฤษ เดิม → ใหม่ (lib/md-abbr.js)
// ข้อมูลสมมติทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, extractFn, makeContext } from '../helpers.mjs';

function setup() {
  const ctx = makeContext();
  vm.runInContext(read('lib/md-abbr.js'), ctx);
  ctx.escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = read('clinic.html');
  vm.runInContext(h.match(/const SMART_CHG_LB[^\n]*\n/)[0] + ['smartAbbr', 'smartChgCount', 'smartChgHtml'].map(n => extractFn('clinic.html', n)).join('\n')
    + ';globalThis.F = { smartChgCount, smartChgHtml };', ctx);
  return ctx.F;
}
const ICON = { switch: '🔀', new: '🆕', stop: '⛔', strength: '💊', up: '⬆️', down: '⬇️', usage: '🔁' };
const U1 = 'รับประทานครั้งละ 1 เม็ด วันละ 1 ครั้ง หลังอาหาร เช้า', U2 = 'รับประทาน ครั้งละ 1 เม็ด วันละ 2 ครั้ง หลังอาหาร เช้า-เย็น';

test('เพิ่มขนาด: ป้าย + ชื่อยา + เดิม (ขีดฆ่า) → ใหม่ เป็นตัวย่อ + mg/วัน', () => {
  const F = setup();
  const h = F.smartChgHtml({ type: 'up', text: 'เพิ่มขนาด: Losartan 50 mg', drug: { usage: U2 }, from: { usage: U1 }, dose: '50 → 100 mg/วัน' }, ICON);
  assert.match(h, /sm-tag up">⬆️ เพิ่มขนาด/);
  assert.match(h, /sm-nm">Losartan 50 mg</);
  assert.match(h, /class="old">1 x 1 pc<\/span><span class="arr">→<\/span>1 x 2 pc/);
  assert.match(h, /sm-dose">50 → 100 mg\/วัน/);
});
test('ยาใหม่ / หยุดยา แสดงวิธีใช้ฝั่งเดียว · แปลงไม่ได้ = ไทยเดิม', () => {
  const F = setup();
  assert.match(F.smartChgHtml({ type: 'new', text: 'ยาใหม่: Metformin 500 mg', drug: { usage: U2 } }, ICON), /lb">ใหม่<\/span>1 x 2 pc/);
  assert.match(F.smartChgHtml({ type: 'stop', text: 'ไม่ได้รับครั้งนี้ (หยุดยา?): ยาทดสอบ', drug: { usage: U1 } }, ICON), /หยุดยา\?.*lb">เดิม<\/span><span class="old">1 x 1 pc/);
  assert.match(F.smartChgHtml({ type: 'new', text: 'ยาใหม่: X', drug: { usage: 'ฉีด IV 40 mg stat' } }, ICON), /ฉีด IV 40 mg stat/);
});
test('แถบสรุปนับตามประเภท', () => {
  const F = setup();
  assert.equal(F.smartChgCount([{ type: 'new' }, { type: 'up' }, { type: 'up' }, { type: 'down' }]), '🆕 ยาใหม่ 1 · ⬆️ เพิ่มขนาด 2 · ⬇️ ลดขนาด 1');
});
