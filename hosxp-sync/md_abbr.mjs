// ชื่อยา + วิธีใช้ย่อ + หน่วย แบบใบสรุปรายการยา OPD / ยากลับบ้าน (rx-sticker.html hmeDrug + mdAbbr + hmeUnit)
// รันโค้ดจริงจาก lib/md-abbr.js + rx-sticker.html ช่วง // @shared-hme-begin … end — ไม่เขียนกติกาซ้ำ
//   node md_abbr.mjs < in.json > out.json
//   แบบรายการ:  in  = [{ icode, name, strength, namePrint, usage, units, form }]
//               out = [{ name, use, unit, skip }]   skip = แอลกอฮอล์ (ใบสรุปไม่นับเป็นรายการยา)
//   แบบกลุ่ม visit (บอท /med, med_remote.py):
//               in  = { today: 'YYYY-MM-DD', groups: [{ date: 'YYYY-MM-DD', rows: [ แบบรายการ ] }] }  (ใหม่ → เก่า)
//               out = { groups: [{ keep, why, dup, items: [{ name, use, unit, skip, chronic, show }] }] }
//
// เลือก visit ยาเดิม (ผู้ใช้ขอ 2026-12-21, HN 4700623): ยาเรื้อรังใช้ tphSmartRx.isChronic ตัวเดียวกับ Smart Pharmacy / MR
//   - visit ที่ไม่มียาเรื้อรังเลย (คลินิกกายภาพ ยาสมุนไพรเมื่อมีอาการ ยาแก้ปวด) → ซ่อน  why='symptom'
//   - visit ที่ยาเรื้อรังทุกตัวมีใน visit ที่ใหม่กว่าแล้ว (คลินิก DM เก่าคนละรหัสคลินิกกับ DM นัด LAB) → ซ่อน  why='dup'
//   - visit ที่เก็บไว้: แสดงเฉพาะยาเรื้อรังที่ยังไม่มีใน visit ใหม่กว่า (dup = จำนวนที่ไม่แสดงซ้ำ)
//   - visit ภายใน 7 วัน: แสดงทุกรายการ (ยาระยะสั้นยังกินอยู่ เช่น ยาปฏิชีวนะ)
//   - ไม่เหลือสัก visit → แสดง visit ล่าสุดทั้งหมด why='fallback'
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'rx-sticker.html'), 'utf8');
const region = (tag) => {
  const a = html.indexOf(`// @shared-${tag}-begin`), b = html.indexOf(`// @shared-${tag}-end`);
  if (a < 0 || b < a) throw new Error(`rx-sticker.html ไม่มี @shared-${tag}`);
  return html.slice(a, b);
};
const ctx = vm.createContext({});
ctx.window = ctx;
vm.runInContext(fs.readFileSync(path.join(ROOT, 'lib', 'md-abbr.js'), 'utf8') + '\n' + region('hme') +
  '\n;globalThis.__f = { hmeDrug, hmeUnit, HME_SKIP };', ctx);
const { hmeDrug, hmeUnit, HME_SKIP } = ctx.__f;
// ตัวคัดยาเรื้อรัง — rx-check (อ่าน prn) ไม่จำเป็น แต่ถ้าโหลดได้จะแม่นกว่า
for (const f of ['rx-check.js', 'smart-rx.js']) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, 'lib', f), 'utf8'), ctx); } catch (e) { /* ไม่มีก็ข้าม */ }
}
const SR = ctx.tphSmartRx || null;

export const RECENT_DAYS = 7;

export function abbr(d) {
  try {
    const r = hmeDrug({ icode: d.icode, name: d.name, strength: d.strength, namePrint: d.namePrint, line1: d.usage });
    return { name: r.name, use: r.use, unit: hmeUnit(d.units, d), skip: HME_SKIP.test(d.name || '') };
  } catch (e) {
    return { name: '', use: '', unit: '', skip: false, error: String(e && e.message || e) };
  }
}

const srDrug = d => ({ icode: d.icode, name: d.name, strength: d.strength, units: d.units, form: d.form, usage: d.usage, qty: d.qty });
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function pickGroups(groups, today) {
  if (!SR) throw new Error('lib/smart-rx.js โหลดไม่ได้');
  const seen = new Set();
  const out = groups.map(g => {
    const recent = days(String(g.date).slice(0, 10), today) <= RECENT_DAYS;
    const items = (g.rows || []).map(r => {
      const d = srDrug(r);
      return Object.assign(abbr(r), { chronic: SR.isChronic(d), core: SR.coreKey(d) });
    });
    const chronic = items.filter(i => i.chronic && !i.skip);
    const fresh = chronic.filter(i => !seen.has(i.core));
    const keep = recent || fresh.length > 0;
    items.forEach(i => { i.show = keep && (recent || (i.chronic && !seen.has(i.core))); });
    const dup = keep && !recent ? chronic.length - fresh.length : 0;
    if (keep) chronic.forEach(i => seen.add(i.core));
    return { keep, why: keep ? '' : chronic.length ? 'dup' : 'symptom', dup, items };
  });
  if (out.length && !out.some(g => g.keep)) {
    Object.assign(out[0], { keep: true, why: 'fallback', dup: 0 });
    out[0].items.forEach(i => { i.show = true; });
  }
  out.forEach(g => g.items.forEach(i => { delete i.core; }));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const inp = JSON.parse(fs.readFileSync(0, 'utf8') || '[]');
  const res = Array.isArray(inp) ? inp.map(abbr) : { groups: pickGroups(inp.groups || [], inp.today) };
  process.stdout.write(JSON.stringify(res));
}
