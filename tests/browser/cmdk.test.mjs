// Ctrl+K (lib/tph-cmdk.js) + เปลี่ยนหน้าแบบจาง (2026-12-23) — หน้าจริงในเบราว์เซอร์ บล็อกเน็ตทั้งหมด
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

// ใช้ http ในเครื่อง (ไม่ใช่ file://) เพราะ sessionStorage/กรอบ iframe ต้องเป็น origin เดียวกันเหมือนระบบจริง
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let browser, server, BASE;
test.before(async () => {
  server = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!f.startsWith(path.resolve(ROOT)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  BASE = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

async function open(file, { auth = 'tph_auth_v1', viewport = { width: 1366, height: 800 } } = {}) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  if (auth) await ctx.addInitScript(k => localStorage.setItem(k, '1'), auth);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE + file);
  await page.waitForFunction(() => window.TphCmdk);
  return { ctx, page, errors };
}
const isOpen = page => page.evaluate(() => !!document.querySelector('#tph-cmdk[open]'));

test('ค้นหา: ไทย/อังกฤษ/ลืมเปลี่ยนภาษา/ไม่ใส่วรรณยุกต์/สะกดเพี้ยน', async () => {
  const { ctx, page } = await open('index.html');
  const top = q => page.evaluate(q => window.TphCmdk.search(q)[0], q);
  assert.equal(await top('สติกเกอร์'), 'สติกเกอร์ยา');
  assert.equal(await top('l9bdgdviN'), 'สติกเกอร์ยา', 'แป้นอังกฤษแต่ตั้งใจพิมพ์ไทย');
  assert.equal(await top('แสรืรแ'), 'งานเภสัชกรรมคลินิก', 'แป้นไทยแต่ตั้งใจพิมพ์ clinic');
  assert.equal(await top('สติ๊กเกอร์'), 'สติกเกอร์ยา', 'วรรณยุกต์เกิน');
  assert.equal(await top('ยากลับบาน'), 'สรุปยากลับบ้าน', 'ไม่ใส่วรรณยุกต์');
  assert.equal(await top('รอคอบยา'), 'ระยะเวลารอคอยยา', 'พิมพ์ผิดหนึ่งตัว');
  assert.equal(await top('drp'), 'DRP Dashboard');
  assert.deepEqual(await page.evaluate(() => window.TphCmdk.search('zzzzqqqq')), []);
  await ctx.close();
});

test('Ctrl+K ตอนแป้นเป็นไทยก็เปิด, Esc ปิด, ลูกศร+Enter ไปแท็บของหน้าอื่นได้จริง', async () => {
  const { ctx, page, errors } = await open('expiry-tracker.html');
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'า', code: 'KeyK', ctrlKey: true, bubbles: true })));
  assert.equal(await isOpen(page), true);
  await page.keyboard.press('Escape');
  assert.equal(await isOpen(page), false);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('ยากลับบ้าน');
  await page.keyboard.press('Enter');
  await page.waitForURL(/rx-sticker\.html/);
  await page.waitForFunction(() => document.getElementById('view-hme').style.display === '' && document.querySelector('.tabbar [data-v="hme"]').classList.contains('active'));
  // หลายขั้น: หน้ารายงาน → DRP Dashboard (ปุ่มที่สองถูกสร้างหลังกดปุ่มแรก)
  await page.waitForFunction(() => document.getElementById('tph-cmdk-btn'));
  await page.click('#tph-cmdk-btn');
  await page.keyboard.type('drp');
  await page.keyboard.press('Enter');
  await page.waitForURL(/clinic\.html/);
  await page.waitForFunction(() => document.getElementById('view-report').style.display === 'block' && window.reportView === 'drp');
  // โหลดหน้าซ้ำ = ไม่กดแท็บซ้ำเอง
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tph_cmdk_go')), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('ในกรอบยาเวรดึก (iframe) กด Ctrl+K เปิดที่หน้าแม่', async () => {
  const { ctx, page } = await open('rx-sticker.html#night');
  const fr = await (await page.waitForSelector('#night-frame[src]')).contentFrame();
  await fr.waitForFunction(() => window.TphCmdk);
  await fr.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true })));
  assert.equal(await isOpen(page), true);
  await ctx.close();
});

test('สิทธิ์: ยังไม่ใส่ PIN ไม่เปิด · ผู้ใช้งานประกันเห็นเฉพาะหน้าประกัน', async () => {
  const a = await open('index.html', { auth: null });
  await a.page.keyboard.press('Control+k');
  assert.equal(await isOpen(a.page), false);
  await a.ctx.close();
  const b = await open('insurance.html', { auth: 'tph_ins_auth_v1' });
  await b.page.keyboard.press('Control+k');
  assert.equal(await isOpen(b.page), true);
  assert.deepEqual(await b.page.evaluate(() => window.TphCmdk.search('สติกเกอร์')), []);
  assert.ok((await b.page.evaluate(() => window.TphCmdk.search('ตรวจสอบที่มา'))).length > 0);
  await b.ctx.close();
});

test('มือถือ 390 px: หน้าต่างค้นหาไม่ล้นจอ', async () => {
  const { ctx, page } = await open('clinic.html', { viewport: { width: 390, height: 844 } });
  await page.waitForSelector('#tph-cmdk-btn', { state: 'attached' });
  assert.equal(await page.isVisible('#tph-cmdk-btn'), false, 'มือถือ: ปุ่มไม่กินที่บนหัว');
  await page.evaluate(() => window.TphCmdk.open());
  const r = await page.locator('#tph-cmdk').boundingBox();
  assert.ok(r.x >= 0 && r.x + r.width <= 390, JSON.stringify(r));
  await ctx.close();
});

test('ปุ่มปลายทางของทุกรายการมีจริงและกดแล้วไม่ error', async () => {
  const p0 = await open('index.html');
  const PAGES = await p0.page.evaluate(() => window.TphCmdk.PAGES);
  await p0.ctx.close();
  await Promise.all(PAGES.filter(p => p[3].length).map(async ([file, , , tabs]) => {
    const { ctx, page, errors } = await open(file);
    await page.waitForLoadState('load');
    for (const [name, sel] of tabs) for (const s of [].concat(sel)) {
      const el = await page.waitForSelector(s, { state: 'attached', timeout: 8000 }).catch(() => null);
      assert.ok(el, `${file} › ${name}: ไม่พบ ${s}`);
      assert.equal(await el.evaluate(e => e.matches('button, a')), true, `${file} › ${name}: ${s} ไม่ใช่ปุ่ม`);
      await el.evaluate(e => e.click());
    }
    assert.deepEqual(errors, [], file);
    await ctx.close();
  }));
});

test('เปลี่ยนหน้าแบบจาง: เปิดใช้ และปิดเมื่อเครื่องตั้งลดการเคลื่อนไหว', async () => {
  for (const [reducedMotion, want] of [['no-preference', true], ['reduce', false]]) {
    const ctx = await browser.newContext({ reducedMotion });
    await ctx.addInitScript(() => { localStorage.setItem('tph_auth_v1', '1'); addEventListener('pagereveal', e => { window.__vt = !!e.viewTransition; }); });
    await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    const page = await ctx.newPage();
    await page.goto(BASE + 'expiry-tracker.html');
    await page.evaluate(() => { location.href = 'adr.html'; });
    await page.waitForURL(/adr\.html/);
    await page.waitForFunction(() => window.__vt !== undefined);
    assert.equal(await page.evaluate(() => window.__vt), want, reducedMotion);
    await ctx.close();
  }
});

test('ทุกหน้าที่ใช้ธีมกลางเปิดการเปลี่ยนหน้าแบบจาง (ขาดหน้าเดียว = error ใน console ตอนไปหน้านั้น)', () => {
  const missing = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).filter(f => {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    return s.includes('href="lib/theme.css"') && !s.includes('@view-transition { navigation: auto; }');
  });
  assert.deepEqual(missing, []);
});
