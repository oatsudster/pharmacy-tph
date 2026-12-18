// คำนวณผสมสารน้ำเฉพาะราย (ผู้ใช้ขอ 2026-12-18): แพทย์สั่ง D12%NSS / D10S / D7.5 N/2 … ซึ่งไม่มีขายสำเร็จ
//   → เลือกสารน้ำขวด 500/1000 ml ที่ รพ. มี + เติม 50% Dextrose (ขวด 50 ml) ให้ได้ความเข้มข้นตาม order
// สูตร (b = %dextrose ของสารน้ำพื้นฐาน, C = % ที่ต้องการ, V = ปริมาตรขวด, x = ml ของ 50%D):
//   ดึงออกเท่าที่เติม (ปริมาตรคงที่ V): b(V−x) + 50x = CV  →  x = V(C−b)/(50−b)
//   เติมเพิ่มไม่ดึงออก (ได้ V+x):        bV + 50x = C(V+x) →  x = V(C−b)/(50−C)
//   ชดเชย NaCl ด้วย 3% NaCl y ml ให้ NaCl เท่า order (s): y = s·x/(3−s) แล้วแก้ x ใหม่ทั้งระบบ
// ผลหลังปัดเป็น ml เต็ม คำนวณความเข้มข้นจริงย้อนกลับ (ไม่ใช่ค่าก่อนปัด)
(function () {
  // สารน้ำที่ใช้อยู่ใน HOSxP (drugitems istatus=Y, ตรวจ 2026-12-18) — na = %NaCl, 'ar' = Acetate Ringer
  const STOCK = [
    { icode: '1000215', name: 'NSS 0.9%', d: 0, na: 0.9, vol: 1000 },
    { icode: '1000100', name: 'D-5-S (5%D/NSS)', d: 5, na: 0.9, vol: 1000 },
    { icode: '1000098', name: 'D-5-S/2 (5%D/N/2)', d: 5, na: 0.45, vol: 1000 },
    { icode: '1600004', name: '10%D/N/2', d: 10, na: 0.45, vol: 1000 },
    { icode: '1000097', name: 'D-5-S/3 (5%D/N/3)', d: 5, na: 0.3, vol: 500 },
    { icode: '1480320', name: 'D-5-S/4 (5%D/N/4)', d: 5, na: 0.225, vol: 500 },
    { icode: '1500008', name: 'D-5-S/5 (5%D/N/5)', d: 5, na: 0.18, vol: 500 },
    { icode: '1000102', name: 'D-5-W', d: 5, na: 0, vol: 1000 },
    { icode: '1000101', name: 'D-5-W', d: 5, na: 0, vol: 500 },
    { icode: '1520014', name: 'D-W-10 (10%D/W)', d: 10, na: 0, vol: 500 },
    { icode: '1460045', name: 'Acetate Ringer', d: 0, na: 'ar', vol: 1000 },
  ];
  const D50 = { icode: '1000105', name: '50% Dextrose', pct: 50, vol: 50 };
  const NACL3 = { icode: '1520018', name: '3% NaCl', pct: 3, vol: 500 };
  const OSM_AR = 273;          // mOsm/L ของ Acetate Ringer
  const OSM_PER_D = 55.5;      // 1% dextrose = 10 g/L ÷ 180
  const OSM_PER_NA = 342;      // 1% NaCl = 10 g/L ÷ 58.44 × 2
  const SALTS = [
    { v: 0.9, label: 'NSS (0.9% NaCl)', short: 'NSS' },
    { v: 0.45, label: 'N/2 (0.45% NaCl)', short: 'N/2' },
    { v: 0.3, label: 'N/3 (0.3% NaCl)', short: 'N/3' },
    { v: 0.225, label: 'N/4 (0.225% NaCl)', short: 'N/4' },
    { v: 0.18, label: 'N/5 (0.18% NaCl)', short: 'N/5' },
    { v: 0, label: 'W (น้ำ ไม่มี NaCl)', short: 'W' },
    { v: 'ar', label: 'Acetate Ringer', short: 'AR' },
  ];
  const sameSalt = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.001);
  const saltShort = s => (SALTS.find(x => sameSalt(x.v, s)) || { short: s + '% NaCl' }).short;
  const fmt = (n, dp = 1) => (Math.round(n * 10 ** dp) / 10 ** dp).toString();

  // อ่าน order: D12%NSS · D10S · D-10-S · 12.5%D/N/2 · D10/N/2 · D5S/3 · D10W · D10 · D7.5 0.45% NaCl · D10AR · 1000 ml
  function parseOrder(text) {
    const raw = String(text || '');
    let s = raw.toUpperCase().trim().replace(/\s+/g, '|').replace(/[-_]/g, '');   // | = ช่องว่างเดิม กัน "D7.5 0.45%" ติดกันเป็นเลขเดียว
    let vol = null;
    const vm = s.match(/\|?(\d{3,4})\|?(?:ML|CC|ซีซี)/);
    if (vm) { vol = +vm[1]; s = s.replace(vm[0], ''); }
    const m = s.match(/^(?:(\d+(?:\.\d+)?)%?D|D(\d+(?:\.\d+)?)%?)/);
    if (!m) return { ok: false, error: 'อ่านความเข้มข้น dextrose ไม่ได้ — พิมพ์แบบ D12%NSS, D10S, D7.5 N/2' };
    const dex = +(m[1] || m[2]);
    let rest = s.slice(m[0].length).replace(/\|/g, '').replace(/^[\/%]+/, '').replace(/^IN(?=[A-Z0.])/, '');
    let salt = null;
    const num = rest.match(/^(?:NACL)?(0?\.\d+|0\.\d+)%?(?:NACL|NSS|SALINE)?$/);
    if (/^(|W|DW|WATER|SW)$/.test(rest)) salt = 0;
    else if (/^(AR|ACETAR|ACETATERINGER|RINGERACETATE)$/.test(rest)) salt = 'ar';
    else if (num) salt = +num[1];
    else {
      const n = rest.match(/^(NSS|NS|N|S|SALINE)?(?:\/(\d))?$/);
      if (n && (n[1] || n[2])) salt = n[2] ? 0.9 / +n[2] : 0.9;
    }
    if (salt == null) return { ok: false, dex, vol, error: `อ่านชนิดสารน้ำ "${rest}" ไม่ได้ — ใช้ NSS/S, N/2, N/3, N/4, N/5, W หรือ AR` };
    // 0.9/3 = 0.3, 0.9/4 = 0.225, 0.9/5 = 0.18 — ปัดให้ตรงตาราง
    if (typeof salt === 'number') salt = Math.round(salt * 1000) / 1000;
    return { ok: true, dex, salt, vol };
  }

  // แผนผสม 1 แบบจากสารน้ำพื้นฐาน base
  // opt.final < ขนาดขวด (ดึงออกเท่านั้น) = order 500 ml แต่มีแต่ขวด 1000 → ดึงออกให้เหลือพอแล้วเติมจนได้ final
  function plan(base, C, opt) {
    const V = base.vol, b = base.d, s = base.na;
    const F = opt.mode !== 'add' && +opt.final > 0 && +opt.final < V ? +opt.final : V;
    const fix = !!opt.naFix && typeof s === 'number' && s > 0;
    const add = opt.mode === 'add';
    let x, y = 0;
    if (C === b) x = 0;
    else if (!add) {
      x = fix ? F * (C - b) / ((50 - b) - b * s / (3 - s)) : F * (C - b) / (50 - b);
      if (fix) y = s * x / (3 - s);
    } else {
      x = fix ? V * (C - b) / (50 - 3 * C / (3 - s)) : V * (C - b) / (50 - C);
      if (fix) y = s * x / (3 - s);
    }
    const xr = Math.round(x), yr = Math.round(y);
    const withdraw = add ? 0 : V - (F - xr - yr);
    const keep = V - withdraw, final = keep + xr + yr;
    const dexAct = (b * keep + 50 * xr) / final;
    const naAct = typeof s === 'number' ? (s * keep + 3 * yr) / final : null;
    const elecPct = keep / final * 100;   // อิเล็กโทรไลต์ของสารน้ำพื้นฐานที่เหลือ (% ของเดิม)
    const osm = dexAct * OSM_PER_D + (typeof s === 'number' ? naAct * OSM_PER_NA : OSM_AR * keep / final + 3 * OSM_PER_NA * yr / final);
    const p = {
      base, mode: add ? 'add' : 'withdraw', naFix: fix,
      withdraw, d50: xr, d50Vials: Math.ceil(xr / D50.vol), d50Waste: Math.ceil(xr / D50.vol) * D50.vol - xr,
      nacl3: yr, nacl3Bottles: Math.ceil(yr / NACL3.vol),
      final, dexAct, naAct, elecPct, osm, grams: dexAct * final / 100, warnings: [],
    };
    p.kcal = p.grams * 3.4;
    if (typeof s === 'number' && s > 0 && naAct / s < 0.9) p.warnings.push(`NaCl เจือจางเหลือ ${fmt(naAct, 2)}% (ลดลง ${fmt(100 - naAct / s * 100, 0)}%) — ติ๊ก "ชดเชย NaCl" ถ้าต้องการให้ตรง order`);
    if (s === 'ar' && elecPct < 90) p.warnings.push(`อิเล็กโทรไลต์ของ Acetate Ringer เจือจางเหลือ ${fmt(elecPct, 0)}%`);
    if (add && final > V) p.warnings.push(`ปริมาตรรวม ${final} ml เกินขนาดขวด ${V} ml — ตรวจว่าขวด/ถุงมีที่ว่างพอ`);
    if (osm > 900) p.warnings.push(`Osmolarity ≈ ${fmt(osm, 0)} mOsm/L (> 900) — ควรให้ทาง central line`);
    return p;
  }

  // ทุกแผนที่ทำได้ เรียง: ขนาดตรง order → NaCl/อิเล็กโทรไลต์ใกล้ order → ใช้ 50%D น้อย
  function compute(order, opt = {}) {
    const C = +order.dex, salt = order.salt;
    if (!(C > 0 && C < 50)) return { ok: false, error: 'ความเข้มข้น dextrose ต้องมากกว่า 0 และน้อยกว่า 50%' };
    const same = STOCK.filter(b => sameSalt(b.na, salt));
    if (!same.length) return { ok: false, error: `ไม่มีสารน้ำพื้นฐาน ${saltShort(salt)} ใน รพ.` };
    const usable = same.filter(b => b.d <= C);
    if (!usable.length) return { ok: false, error: `D${C}% ต่ำกว่าสารน้ำ ${saltShort(salt)} ที่มี (${same.map(b => b.name).join(', ')}) — ต้องเจือจาง ไม่ใช่เติม 50% Dextrose` };
    const want = +order.vol || 0;
    // volMatch 2 = ขวดขนาดตรง order · 1 = ใช้หลายขวด/ดึงออกให้เหลือตาม order · 0 = ไม่ตรง
    const plans = usable.map(b => {
      const p = plan(b, C, Object.assign({}, opt, { final: want }));
      p.bottles = want > p.final ? Math.ceil(want / p.final) : 1;
      p.volMatch = !want || b.vol === want ? 2 : (want > b.vol && want % b.vol === 0) || (want < b.vol && opt.mode !== 'add') ? 1 : 0;
      return p;
    });
    const dev = p => p.naAct == null ? 100 - p.elecPct : (p.base.na ? Math.abs(1 - p.naAct / p.base.na) * 100 : 0);
    plans.sort((a, b) => (b.volMatch - a.volMatch) || (Math.round(dev(a)) - Math.round(dev(b))) || (a.d50 / a.final - b.d50 / b.final) || (b.base.vol - a.base.vol));
    return { ok: true, C, salt, label: `D${fmt(C, 2)}% ${saltShort(salt)}`, plans };
  }

  // ข้อความวิธีผสม (คัดลอกไปเขียนข้างขวด/บันทึก)
  function planText(r, p) {
    const lines = [`${r.label} ${p.final} ml${p.bottles > 1 ? ` × ${p.bottles} ขวด` : ''}`,
      `1) ${p.base.name} ขวด ${p.base.vol} ml`];
    let i = 2;
    if (p.withdraw) lines.push(`${i++}) ดึงสารน้ำออก ${p.withdraw} ml ทิ้ง`);
    if (p.d50) lines.push(`${i++}) เติม 50% Dextrose ${p.d50} ml (${p.d50Vials} ขวด${p.d50Waste ? ` เหลือทิ้ง ${p.d50Waste} ml` : ''})`);
    if (p.nacl3) lines.push(`${i++}) เติม 3% NaCl ${p.nacl3} ml`);
    lines.push(`= dextrose ${fmt(p.dexAct, 2)}%${p.naAct != null ? ` · NaCl ${fmt(p.naAct, 2)}%` : ''} · ${p.final} ml · ≈${fmt(p.osm, 0)} mOsm/L`);
    return lines.join('\n');
  }

  window.TphIvMix = { STOCK, D50, NACL3, SALTS, parseOrder, plan, compute, planText, saltShort, fmt };
})();
