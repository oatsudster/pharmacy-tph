// insurance.html หัวข้อ "AI Audit ผู้ป่วยใน" — ข้อมูลสมมติ, แทน Firestore ด้วยตัวจำลอง, บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

const month = (n) => ({ ipd_ucwel: { n, rw: n / 2, los01: 1, no_sdx: 0, sent7: n, unsent: 0, dup409: 0 }, herb: { target: 0, with_herb: 0 }, out_of_area: { visits: 0, er: 0, charge: 0 },
  ofc_opd: 0, ofc_ipd: 0, lgo_opd: 0, lgo_ipd: 0, thaimed: { billable: 0, sessions: 0, capitation: 0 }, palliative_pts: 0, vaccine: { flu: 0, dt: 0 }, hba1c_ucwel: 0, refer_amb_ucwel: 0, claim_drv: {} });
const los = (n) => ({ all: 20, n, adjrw: 1, los0: 0, dx: [{ k: 'K30', name: '<b>ปวดท้อง</b>', n, adjrw: 1, refer: 1 }], dch: { 'ส่งต่อ': 1 } });
const AUD = { 2570: { fy: 2570, asof: '2027-01-15', partial: true, short: 2, computed: '2027-01-15T09:00:00',
  months: {
    '2026-10': { n: 10, los01: 4, uncoded: 0, risk: { n: 2, adjrw: 1.5 }, deny: 1, rules: { CR1: { n: 1, adjrw: 1 }, CR37: { n: 2, adjrw: 1.5 } }, hosxp: { CR1: 1, 'POST-43': 3 } },
    '2027-01': { n: 10, los01: 1, uncoded: 6, risk: { n: 0, adjrw: 0 }, deny: 0, rules: {}, hosxp: {} } },
  los: { 0: los(5), 1: los(4), 2: los(1) },
  rules: ['CR1', 'CR37', 'CR58'].map((k) => ({ k, name: 'เงื่อนไข ' + k, crit: 'เกณฑ์ ' + k, check: 'ตรวจ ' + k })),
  hosxp_rules: { CR1: { name: 'เตือน CR1', sev: 'D' }, 'POST-43': { name: 'เตือน POST-43', sev: 'W' } } } };

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

async function open(doc, viewport = { width: 1366, height: 800 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.includes('firebase-firestore-compat')) return r.fulfill({ contentType: 'text/javascript', body: `firebase.firestore = () => ({ collection: () => ({ doc: (id) => ({
      onSnapshot: (...a) => { const cb = a.find((f) => typeof f === 'function'), d = id === 'insurance_monthly' ? ${JSON.stringify(doc)} : null;
        setTimeout(() => cb({ exists: !!d, data: () => d, metadata: { fromCache: false } })); } }) }) });` });
    return u.startsWith('file:') ? r.continue() : r.abort();
  });
  await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(ROOT, 'insurance.html')).href + '#v=aud');
  await page.waitForFunction(() => document.getElementById('status').textContent === 'เชื่อมต่อแล้ว');
  return { ctx, page, errors };
}
const kpi = (page) => page.locator('#aud-kpis .n').allTextContents();

test('AI Audit: ยอดรวมปีงบ/ไตรมาส, นับรายไม่ซ้ำ, ข้อความจากฐานข้อมูลไม่กลายเป็น HTML', async () => {
  const { ctx, page, errors } = await open({ months: { '2026-10': month(10), '2027-01': month(10) }, ipaudit_json: JSON.stringify(AUD) });
  assert.equal(await page.locator('#aud-box').isVisible(), true);
  assert.deepEqual(await kpi(page), ['2 ราย', '~15,000 บาท', '1 ราย', '25.0%', '6 ราย']);
  assert.equal(await page.locator('#aud-rules tbody tr').count(), 3, 'เงื่อนไขที่ไม่มีเคสก็ต้องแสดง');
  assert.match(await page.locator('#aud-rules tbody tr').first().textContent(), /CR37/);
  assert.match(await page.locator('#aud-hx tbody tr').first().textContent(), /เตือน CR1/, 'ระดับ D มาก่อนแม้จำนวนน้อยกว่า');
  assert.match(await page.locator('#aud-los').textContent(), /<b>ปวดท้อง<\/b>/);
  await page.evaluate(() => { const s = document.getElementById('qtr'); s.value = '2'; s.dispatchEvent(new Event('change')); });
  assert.deepEqual(await kpi(page), ['0 ราย', '~0 บาท', '0 ราย', '10.0%', '6 ราย']);
  assert.match(await page.locator('#aud-los tbody').textContent(), /K30.*1/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('AI Audit: ยังไม่มีข้อมูล = บอกว่าไม่มีข้อมูล ไม่ error · มือถือไม่ล้นจอ', async () => {
  const a = await open({ months: { '2026-10': month(10) } });
  assert.equal(await a.page.locator('#aud-box').isVisible(), false);
  assert.equal(await a.page.locator('.view[data-view="aud"] .view-empty').isVisible(), true);
  assert.deepEqual(a.errors, []);
  await a.ctx.close();
  const m = await open({ months: { '2026-10': month(10) }, ipaudit_json: JSON.stringify(AUD) }, { width: 390, height: 844 });
  assert.equal(await m.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await m.ctx.close();
});
