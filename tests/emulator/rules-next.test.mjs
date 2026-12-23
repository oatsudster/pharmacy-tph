// F01: กติกาชุดใหม่ (firestore.rules.next) แยกสิทธิ์ตามบทบาท — Firestore Emulator โปรเจกต์ demo-* ข้อมูลสมมติ
// ใช้ REST + token จำลอง (emulator รับ token ไม่มีลายเซ็น) · โปรเจกต์แยกจาก merge-save.test.mjs เพราะใช้ rules คนละชุด
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from '../helpers.mjs';

const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085', P = 'demo-rules-next';
const BASE = `http://${HOST}/v1/projects/${P}/databases/(default)/documents`;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = email => email && `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/' + P, aud: P, sub: email, user_id: email, email, iat: 1, exp: 4e9, firebase: { sign_in_provider: 'password', identities: {} } })}.`;
const as = r => r && token(r.includes('@') ? r : r + '@pharmacy-tph.firebaseapp.com');
const val = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : { mapValue: { fields: enc(v) } };
const enc = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));
async function call(who, method, path, body) {
  const t = who === 'OWNER' ? 'owner' : as(who);
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: body && JSON.stringify(body) });
  await r.arrayBuffer(); return r.status;
}
const get = (who, id) => call(who, 'GET', '/pharmacy_tph/' + id);
const patch = (who, id, data, mask = Object.keys(data)) => call(who, 'PATCH', `/pharmacy_tph/${id}?` + mask.map(m => 'updateMask.fieldPaths=' + m).join('&'), { fields: enc(data) });
const seed = (id, data) => patch('OWNER', id, data).then(s => assert.equal(s, 200));
// เหมือนหน้าเว็บ: arrayUnion ไม่ต้องอ่านก่อน
const union = (who, id, field, item) => call(who, 'POST', ':commit', { writes: [{ update: { name: `projects/${P}/databases/(default)/documents/pharmacy_tph/${id}`, fields: {} }, updateMask: { fieldPaths: [] },
  updateTransforms: [{ fieldPath: field, appendMissingElements: { values: [val(item)] } }] }] });

test.before(async () => {
  const r = await fetch(`http://${HOST}/emulator/v1/projects/${P}:securityRules`, { method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: read('firestore.rules.next') }] } }) });
  assert.equal(r.status, 200, await r.text());
});

const REQ = { id: 'r2', at: '2026-12-23', unit: 'รพ.สต.ทดสอบ', by: 'ทดสอบ', byPhone: '', note: '', items: [{ type: 'add', first: 'ก' }] };
const ALL = ['suggestions', 'adr_records', 'clinic_data', 'clinic_2026-12', 'mr_meds_01', 'er_records', 'hosxp_records', 'hosxp_ai_cat', 'dm_patients', 'insurance_monthly', 'staff_registry', 'staff_requests', 'vaccine_epi'];

test('ไม่ login / บัญชีที่สมัครเอง / บทบาทมั่ว: อ่านเขียนไม่ได้เลย', async () => {
  for (const id of ALL) {
    await seed(id, { x: 'a' });
    for (const who of [null, 'evil@example.com', 'pharm@example.com', 'admin']) {
      assert.equal(await get(who, id), 403, `อ่าน ${id} โดย ${who}`);
      assert.equal(await patch(who, id, { x: 'b' }), 403, `เขียน ${id} โดย ${who}`);
    }
  }
  assert.equal(await call(null, 'GET', '/pharmacy_tph'), 403, 'ไล่รายชื่อเอกสาร');
});

test('เภสัช: อ่าน/เขียนเอกสารที่แอปใช้ได้ครบ แต่ลบทั้งฉบับหรือสร้างชื่ออื่นไม่ได้', async () => {
  for (const id of ALL) {
    assert.equal(await get('pharm', id), 200, id);
    assert.equal(await patch('pharm', id, { x: 'b' }), 200, id);
    assert.equal(await call('pharm', 'DELETE', '/pharmacy_tph/' + id), 403, 'ลบ ' + id);
  }
  assert.equal(await patch('pharm', 'staff_registry_pub', { json: '{}' }), 200);
  assert.equal(await patch('pharm', 'other_doc', { x: 'b' }), 403);
  assert.equal(await call('pharm', 'GET', '/pharmacy_tph'), 200, 'หน้าคลินิก query เอกสารรายเดือน');
});

test('ประกัน: เห็นเฉพาะ insurance_* เขียนเฉพาะผลตรวจ/เอกสาร และปุ่มขอรันใหม่', async () => {
  await seed('insurance_monthly', { json: 'a' });
  assert.equal(await get('ins', 'insurance_monthly'), 200);
  assert.equal(await patch('ins', 'insurance_audit_reviews', { x: 'b' }), 200);
  assert.equal(await patch('ins', 'insurance_monthly', { run_request: { at: 'x' } }), 200);
  assert.equal(await patch('ins', 'insurance_monthly', { json: 'ปลอม' }), 403);
  for (const id of ['clinic_2026-12', 'mr_meds_01', 'hosxp_records', 'staff_registry']) assert.equal(await get('ins', id), 403, id);
});

test('พยาบาล: อ่านข้อมูล Admin Error IPD ได้อย่างเดียว', async () => {
  await seed('hosxp_denom', { x: 'a' });
  for (const id of ['hosxp_records', 'hosxp_denom', 'hosxp_ai_cat']) {
    assert.equal(await get('nurse', id), 200, id);
    assert.equal(await patch('nurse', id, { x: 'b' }), 403, id);
  }
  for (const id of ['er_records', 'clinic_2026-12', 'mr_meds_01', 'insurance_monthly']) assert.equal(await get('nurse', id), 403, id);
});

test('สคริปต์: เขียนเอกสารที่ sync จริงได้ แต่แตะยาเดิม MR/ทะเบียนไม่ได้', async () => {
  for (const id of ['adr_records', 'hosxp_records', 'hosxp_denom', 'er_records', 'clinic_data', 'clinic_2026-12', 'pharmacy_ha', 'insurance_monthly', 'insurance_smt']) assert.equal(await patch('sync', id, { x: 'b' }), 200, id);
  await seed('expiry_tracker', { x: 'a' });
  for (const id of ['mr_meds_01', 'staff_registry', 'annual_docs', 'expiry_tracker']) assert.equal(await patch('sync', id, { x: 'b' }), 403, id);
  assert.equal(await get('sync', 'expiry_tracker'), 200);
});

test('ฟอร์มสาธารณะ: ส่งคำขอเพิ่มได้ แต่อ่าน/แก้ของคนอื่น/ใส่ฟิลด์แปลกไม่ได้', async () => {
  await call('OWNER', 'DELETE', '/pharmacy_tph/staff_requests');
  await seed('staff_requests', { reqs: [], done: {} });
  assert.equal(await union(null, 'staff_requests', 'reqs', REQ), 200, 'คำขอแรกตอนรายการยังว่าง');
  await seed('staff_requests', { reqs: [{ ...REQ, id: 'r1' }], done: { r1: 'ok' } });
  await seed('staff_registry_pub', { json: '{}' });
  assert.equal(await get(null, 'staff_registry_pub'), 200);
  assert.equal(await union(null, 'staff_requests', 'reqs', REQ), 200, 'ส่งคำขอ');
  assert.equal(await get(null, 'staff_requests'), 403);
  assert.equal(await patch(null, 'staff_requests', { reqs: [] }), 403, 'ล้างคำขอ');
  assert.equal(await patch(null, 'staff_requests', { done: {} }), 403, 'แก้สถานะ');
  assert.equal(await union(null, 'staff_requests', 'reqs', { ...REQ, id: 'r3', evil: 'x' }), 403);
  assert.equal(await union(null, 'staff_requests', 'reqs', { ...REQ, id: 'r4', note: 'x'.repeat(2001) }), 403);
  assert.equal(await patch(null, 'staff_registry_pub', { json: 'x' }), 403);
});
