// F01 ครบวงจร: หน้าเว็บจริง + Auth Emulator + Firestore Emulator ที่ใช้ firestore.rules.next — ข้อมูลสมมติ ไม่ออกเน็ต
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT, read } from '../helpers.mjs';

const P = 'demo-pages', FS = 'http://127.0.0.1:8085', AU = 'http://127.0.0.1:9099', MAIL = '@pharmacy-tph.firebaseapp.com';
const PW = { pharm: 'pw-pharm-test', ins: 'pw-ins-test', nurse: 'pw-nurse-test' };
let mode = 'required', server, BASE, browser;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const owner = (method, p, body) => fetch(`${FS}/v1/projects/${P}/databases/(default)/documents/pharmacy_tph/${p}`, { method, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: body && JSON.stringify({ fields: body }) });

test.before(async () => {
  const r = await fetch(`${FS}/emulator/v1/projects/${P}:securityRules`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: read('firestore.rules.next') }] } }) });
  assert.equal(r.status, 200);
  for (const [k, password] of Object.entries(PW)) await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: k + MAIL, password }) });
  await owner('PATCH', 'adr_records', { records: { arrayValue: { values: [{ mapValue: { fields: { id: { stringValue: 't1' }, date: { stringValue: '2026-12-01' }, drug: { stringValue: 'ยาทดสอบเอ็มมูเลเตอร์' }, hn: { stringValue: '9999001' }, type: { stringValue: 'A' } } } }] } } });
  await owner('PATCH', 'staff_registry', { json: { stringValue: JSON.stringify({ staff: [{ id: 's1', unit: 'x', first: 'ลับ', phone: '0999999999' }] }) } });
  await owner('PATCH', 'staff_registry_pub', { json: { stringValue: JSON.stringify({ staff: [] }) } });
  await owner('PATCH', 'staff_requests', { reqs: { arrayValue: {} }, done: { mapValue: { fields: {} } } });
  // เสิร์ฟไฟล์จริง เปลี่ยนเฉพาะ: โปรเจกต์ → demo, โหมด, ชี้ไป emulator
  server = http.createServer((q, res) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    let b = fs.readFileSync(f); const ext = path.extname(f), base = path.basename(f);
    if (ext === '.html' || base === 'staff-registry.js' || base === 'tph-auth.js') {
      let s = b.toString().replace(/(projectId: *|PROJECT = )(["'])pharmacy-tph\2/g, `$1$2${P}$2`);
      const emu = `(a => { if (a.__emu) return; a.__emu = 1; if (a.auth) a.auth().useEmulator('${AU}', { disableWarnings: true }); if (a.firestore) a.firestore().useEmulator('127.0.0.1', 8085); })`;
      if (base === 'tph-auth.js') s = s.replace("const MODE = 'off'", `const MODE = '${mode}'`).replace('function watch(app) {', `function watch(app) { ${emu}(app);`);
      if (base === 'staff-registry.js') s += `;{ const i = firebase.initializeApp; firebase.initializeApp = function () { const a = i.apply(firebase, arguments); ${emu}(a); return a; }; }`;
      b = Buffer.from(s);
    }
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream' }); res.end(b);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); BASE = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });
async function ctx(seed) {
  const c = await browser.newContext({ bypassCSP: true });
  await c.route('**/*', r => /^http:\/\/127\.0\.0\.1:/.test(r.request().url()) && !r.request().url().includes(':8765') ? r.continue() : r.abort());
  const page = await c.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  if (seed) { await page.goto(BASE + 'lib/theme.css'); await page.evaluate(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), seed); }
  return { c, page, errors };
}
const sees = page => page.waitForFunction(() => !!document.body && document.body.innerText.includes('ยาทดสอบเอ็มมูเลเตอร์'), null, { timeout: 20000 });

test('หน้าแรก: รหัสผิดไม่ผ่าน · รหัสห้องยาผ่าน → หน้า ADR เห็นข้อมูล · ออกแล้วหมดสิทธิ์', async () => {
  const { c, page, errors } = await ctx();
  await page.goto(BASE + 'index.html');
  await page.fill('#pin-input', 'ผิดแน่นอน'); await page.press('#pin-input', 'Enter');
  await page.waitForFunction(() => /ไม่ถูกต้อง/.test(document.getElementById('pin-error').textContent));
  assert.equal(await page.evaluate(() => localStorage.getItem('tph_auth_v1')), null);
  await page.fill('#pin-input', PW.pharm); await page.press('#pin-input', 'Enter');
  // ผ่านแล้วหน้าโหลดใหม่เอง — รอให้โหลดรอบใหม่จบก่อนไปต่อ
  await page.waitForEvent('load');
  await page.waitForFunction(() => window.firebase && firebase.apps.length && firebase.auth().currentUser);
  assert.equal(await page.evaluate(() => localStorage.getItem('tph_auth_v1')), '1');
  await page.goto(BASE + 'adr.html'); await sees(page);
  assert.equal(await page.locator('#tph-auth').count(), 0);
  await page.evaluate(() => tphLogout()); await page.waitForURL(/index\.html/);
  await page.waitForFunction(() => window.firebase && firebase.apps.length);
  assert.equal(await page.evaluate(() => new Promise(r => firebase.auth().onAuthStateChanged(u => r(u && u.email)))), null);
  assert.deepEqual(errors, []);
  await c.close();
});

test('เครื่องที่เคยใส่ PIN ไว้แล้ว: ขึ้นหน้าต่างครั้งเดียว ปิดไม่ได้ · login แล้วเห็นข้อมูล เปิดใหม่ไม่ถามอีก', async () => {
  const { c, page } = await ctx({ tph_auth_v1: '1' });
  await page.goto(BASE + 'adr.html');
  await page.waitForSelector('#tph-auth[open]');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
  assert.equal(await page.locator('#tph-auth[open]').count(), 1);
  await page.fill('#tph-auth input', PW.nurse); await page.press('#tph-auth input', 'Enter');
  await page.waitForFunction(() => /ไม่ถูกต้อง/.test(document.querySelector('#tph-auth .er').textContent));
  await page.fill('#tph-auth input', PW.pharm); await page.press('#tph-auth input', 'Enter');
  await sees(page);
  await page.reload(); await sees(page);
  assert.equal(await page.locator('#tph-auth').count(), 0);
  await c.close();
});

test('soft: กดภายหลังได้ วันนี้ไม่ถามอีก', async () => {
  mode = 'soft';
  try {
    const { c, page } = await ctx({ tph_auth_v1: '1' });
    await page.goto(BASE + 'adr.html'); await page.click('#tph-auth .later');
    await page.reload(); await page.waitForFunction(() => window.TphAuth && firebase.apps.length); await page.waitForTimeout(1500);
    assert.equal(await page.locator('#tph-auth').count(), 0);
    await c.close();
  } finally { mode = 'required'; }
});

test('งานประกัน: รหัสประกันเข้าหน้าประกันได้ แต่ใช้กับหน้าห้องยาไม่ได้', async () => {
  const { c, page } = await ctx();
  await page.goto(BASE + 'insurance-login.html');
  await page.fill('#pin', PW.ins); await page.press('#pin', 'Enter');
  await page.waitForURL(/insurance\.html/);
  await page.waitForFunction(() => firebase.apps.length && firebase.auth().currentUser);
  assert.equal(await page.locator('#tph-auth').count(), 0);
  assert.equal(await page.evaluate(() => firebase.firestore().collection('pharmacy_tph').doc('adr_records').get({ source: 'server' }).then(() => 'read', e => e.code)), 'permission-denied');
  await c.close();
});

test('ฟอร์มสาธารณะ: ส่งได้โดยไม่ login และอ่านทะเบียนที่มีเบอร์โทรไม่ได้', async () => {
  const { c, page } = await ctx();
  await page.goto(BASE + 'staff-update.html');
  await page.selectOption('#unit', { index: 1 });
  await page.waitForSelector('#adds .person');
  for (const [k, v] of [['first', 'ทดสอบ'], ['last', 'ระบบ'], ['pos', 'เภสัชกร']]) await page.fill(`#adds [data-k="${k}"]`, v);
  await page.fill('#by', 'ผู้ทดสอบ'); await page.click('#send');
  await page.waitForSelector('#thanks:not([hidden])');
  assert.match(await (await owner('GET', 'staff_requests')).text(), /ผู้ทดสอบ/);
  assert.equal(await page.evaluate(() => firebase.firestore().collection('pharmacy_tph').doc('staff_registry').get({ source: 'server' }).then(() => 'read', e => e.code)), 'permission-denied');
  await c.close();
});
