// F01 (2026-12-23): lib/tph-auth.js โหมด 'off' = ทำงานแบบเดิมทุกอย่าง ไม่เรียก Firebase Auth ไม่ขึ้นหน้าต่าง
// เปลี่ยนโหมดแล้ว: เทสต์นี้ข้าม — ใช้ tests/emulator/auth-pages.test.mjs แทน
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ROOT, read } from '../helpers.mjs';

const off = /const MODE = 'off'/.test(read('lib/tph-auth.js'));
test('โหมด off: ไม่มีคำขอ login และไม่มีหน้าต่างถามรหัส', { skip: !off }, async () => {
  const browser = await chromium.launch();
  try {
    for (const f of ['adr.html', 'index.html', 'insurance.html', 'admin-error-ipd.html']) {
      const ctx = await browser.newContext(); const auth = [], errors = [];
      await ctx.route('**/*', r => { const u = r.request().url(); if (/identitytoolkit|securetoken/.test(u)) auth.push(u); return u.startsWith('file:') ? r.continue() : r.abort(); });
      await ctx.addInitScript(() => localStorage.setItem('tph_auth_v1', '1'));
      const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
      await page.goto(pathToFileURL(path.join(ROOT, f)).href); await page.waitForTimeout(800);
      assert.equal(await page.evaluate(() => TphAuth.on), false, f);
      assert.equal(await page.locator('#tph-auth').count(), 0, f);
      assert.deepEqual([auth, errors], [[], []], f);
      await ctx.close();
    }
  } finally { await browser.close(); }
});
test('ทุกหน้าที่ต่อ Firestore โหลด login (ขาดหน้าไหน หน้านั้นใช้ไม่ได้หลังเปลี่ยน rules)', async () => {
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'staff-update.html')) {
    const s = read(f); if (!/firebase-firestore-compat/.test(s)) continue;
    assert.match(s, /firestore-compat-(9|10)\.js"><\/script>\s*<script src="lib\/firebase-auth-compat-\1\.js"><\/script>\s*<script src="lib\/tph-auth\.js">/, f);
  }
});
