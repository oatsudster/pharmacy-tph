// วิธีใช้ยาภาษาไทยแบบ HOSxP → ตัวย่อภาษาอังกฤษ ("1 x 3 pc", "5 ml po tid pc", "2 puff bid") + ชื่อ/วิธีใช้ "ยาเดิม…"
// ย้ายมาจาก rx-sticker.html (@shared-md) 2026-12-02 ให้หน้าต่างจ่ายยาเภสัช (clinic.html Smart Pharmacy) ใช้ตัวเดียวกัน
// ใช้ที่: rx-sticker.html (MR/สรุปรายการยา/HMe), night-meds.html (ผ่านหน้าแม่), clinic.html, hosxp-sync/md_abbr.mjs (บอท /med รันไฟล์นี้ใน Node)
// ใส่ได้แค่นิยามฟังก์ชัน/ค่าคงที่ (global) ห้ามแตะ DOM ตอนโหลด
// บรรทัดที่มีแต่จุด/ช่องว่าง ("......") = ไม่มีข้อความ
const dotLine = t => !String(t || '').replace(/[.\s…_-]/g, '');
const mdClean = t => String(t || '').replace(/[�\u0000-\u001F ]/g, ' ').replace(/\s+/g, ' ').trim();
const mdDays = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const mdName0 = d => mdClean(d.namePrint || [d.name, d.strength].filter(Boolean).join(' '));
// "ยาเดิม…" = ยานอกบัญชีที่ได้จาก รพ.อื่น (ผู้ใช้อธิบาย 2026-10-26): คีย์รายการ "ยาเดิม......" แล้วพิมพ์ชื่อยาจริงไว้หน้าวิธีใช้
//   "Lercanidipine 20 mg รับประทานครั้งละ 1 เม็ด ก่อนอาหารเช้า" → ชื่อ "ยาเดิม: Lercanidipine 20 mg" วิธีใช้ "1 x 1 ac"
//   "ยาเดิม(Atorvastatin)" = ชื่ออยู่ในวงเล็บ วิธีใช้ปกติ
// แยกชื่อยา | วิธีใช้ ที่จุดแรกที่เป็นวิธีใช้ (ไม่นับข้อความในวงเล็บ): ภาษาไทย · ขนาดยา "1*1" "2 tab" "2.5 cc" "2 สูด"
//   · ทางให้ยา/ความถี่ภาษาอังกฤษ IV SC po OD hs prn q 8 hr weekly off
// (2026-11-02: เดิมแยกที่ภาษาไทยตัวแรกเท่านั้น — วิธีใช้ภาษาอังกฤษล้วน "Ertapenem 1 g IV 1 g OD" ไปอยู่ช่องชื่อทั้งหมด
//   ช่องวิธีใช้ว่าง และชื่อยาวถูกย่อจนตกขอบตอนพิมพ์ · ภาษาไทยในวงเล็บ "(100 ml/ขวด)" ถูกตัดกลางวงเล็บ)
const MD_USE_AT = new RegExp([
  '[฀-๿]',
  '(?<![/\\d.])\\d+(?:\\.\\d+)?\\s*(?:[x*×]\\s*\\d|(?:tab|cap|puff|buff|cc|drop|gtt)s?\\b|(?:เม็ด|แคปซูล|สูด|ที|หยด|ซีซี|ช้อน|ซอง|ยูนิต))',
  '\\b(?:iv|im|sc|sq|po|od|bid|tid|qid|hs|prn|stat|weekly|off|q\\s*\\d+\\s*(?:hr?s?|ชม)\\b|q\\s*(?:hr?s?|d|am|pm)\\b)\\b',
].join('|'), 'i');
function mdOldSplit(u) {
  const mask = u.replace(/\([^()]*\)/g, s => '('.padEnd(s.length - 1, '_') + ')');   // ข้ามข้อความในวงเล็บ
  const i = mask.search(MD_USE_AT);
  const nm = s => s.replace(/(\s+\.+)+\s*$/, '').trim();   // "lidocaine gel . ." — จุดช่องว่างที่คีย์ทิ้งไว้
  return i < 0 ? [nm(u), ''] : [nm(u.slice(0, i)), u.slice(i).trim()];
}
function mdOld(d) {
  const nm = mdClean(d.name), u = mdClean(d.usage);
  if (d.namePrint || !/^ยาเดิม/.test(nm)) return null;
  const pm = nm.match(/^ยาเดิม\s*\((.+)\)\s*$/);
  if (pm) return { name: 'ยาเดิม: ' + pm[1].trim(), use: u };
  const t = u.replace(/^\[[^\]]*\]\s*/, '');
  if (dotLine(t)) return { name: 'ยาเดิม', use: '' };   // "ยาเดิม......" ที่ไม่ได้คีย์อะไร — ไม่พิมพ์ "...... mg."
  // ขึ้นต้นด้วยวิธีใช้/ภาษาไทย (ไม่มีชื่อยาภาษาอังกฤษนำหน้า) = ไม่เดาชื่อ พิมพ์ข้อความทั้งหมดในช่องวิธีใช้
  const [name, use] = /^[A-Za-z]/.test(t) ? mdOldSplit(t) : ['', t];
  return { name: name ? 'ยาเดิม: ' + name : 'ยาเดิม', use: mdClean(use) };
}
const mdName = d => { const o = mdOld(d); return o ? o.name : mdName0(d); };
const mdUse = d => { const o = mdOld(d); return o ? o.use : d.usage; };
// วิธีใช้ยาเม็ดภาษาไทยแบบ HOSxP → ตัวย่อทางการแพทย์ในสติกเกอร์ (ตามที่ผู้ใช้ขอ 2026-10-21):
//   "ครั้งละ ครึ่ง เม็ด วันละ 1 ครั้ง หลังอาหาร เช้า" → "0.5 x 1 pc", "... ก่อนนอน" → "0.5 x 1 hs", "... หลังอาหารเย็น" → "0.5 x 1 pc เย็น",
//   "1 เม็ด วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น" → "1 x 3 pc", วันเว้นวัน → qod, ทุก 8 ชม. → q8h
//   มื้อมาตรฐานไม่เขียน: วันละ 1 = เช้า, 2 = เช้า เย็น, 3 = เช้า เที่ยง เย็น
// แปลงไม่ได้ครบทุกคำ (prn ทันที เวลา 14.00 น. สัปดาห์ละ ขนาดแยกมื้อ ยาน้ำ ฯลฯ) = ใช้ข้อความเดิม ไม่เดา
// ทดสอบกับวิธีใช้ยาเม็ด 150 แบบที่ใช้บ่อยใน HOSxP 1 ปี: แปลงได้ 93 แบบ (81% ของรายการยา)
// ยาพ่น MDI (ผู้ใช้ขอ 2026-10-21): "กดพ่นยาทางปาก 2 ที ... วันละ 2 เวลา เช้า-เย็น" → "2 puff bid",
//   "... เวลามีอาการหอบ ทุก 4 ชั่วโมง" → "2 puff prn q 4 hr", "1 ที วันละ 1 ครั้ง ก่อนนอน" → "1 puff hs",
//   "ทุก 20 นาที ใน 1 ชั่วโมงแรก ... หลังจากนั้นทุก 4 ชั่วโมงเมื่อมีอาการ" → "2 puff q 20 min x3, then prn q 4 hr"
//   ยาพ่นฝอยละออง (cc + NSS, nebule) ไม่แปลง
//   2026-11-05: วิธีใช้ MDI อีกแบบ "สูดลมหายใจเข้าทางปากพร้อมกดยา 1 ครั้ง วันละ 2 เวลา เช้า-เย็น" (Budesonide/Seroflo/Berodual MDI)
//   → "1 puff bid", "... ทุก 4-6 ชั่วโมงเวลาหอบ" → "1 puff prn q 4-6 hr", "วันละ 2 เวลา เช้า-ก่อนนอน" → "1 puff เช้า, hs"
const MD_INH_RE = /^(?:(?:กด)?พ่น(?:ยา)?(?:เข้า)?ทางปาก|สูดลมหายใจเข้าทางปาก(?:พร้อม)?(?:กด|พ่น)ยา)\s*(\d+(?:\s*-\s*\d+)?)\s*(?:ที|ครั้ง)/;
//   2026-12-25: "… Via Spacer" → "3 puff bid via spacer" (เดิมคำนี้หายจากสติกเกอร์) · คำอังกฤษอื่นที่ไม่รู้จัก = ข้อความเดิม
function mdAbbrInh(s) {
  const sp = s.match(/^(.*?\S)\s*\(?\s*(?:via|ผ่าน|with|ใช้)?\s*spacer\s*\)?\s*\.?$/i);
  if (sp) { const b = mdAbbrInh(sp[1]); return b === sp[1] ? s : `${b} via spacer`; }
  const m = s.match(MD_INH_RE);
  if (!m || /cc|ซีซี|ซี\.ซี|nss|nebule|\bNB\b/i.test(s)) return s;
  const puff = `${m[1].replace(/\s/g, '')} puff`;
  let r = ' ' + s.slice(m[0].length) + ' ', freq = null, qh = null, hs = false, prn = false, stat = '';
  r = r.replace(/แต่ละครั้ง\s*เว้น\s*(ช่วง)?\s*ห่าง\s*\d+\s*นาที/g, ' ')
    .replace(/ทุก\s*20\s*นาที\s*ใน\s*1\s*ชั่วโมงแรก\s*(หาก\s*ยัง\s*หอบ)?\s*หลังจากนั้น\s*(พ่นยาทางปาก)?/, () => { stat = 'q 20 min x3, then '; return ' '; })
    .replace(/วันละ\s*(\d+)\s*(ครั้ง|เวลา)/, (_, n) => { freq = +n; return ' '; })
    .replace(/(ซ้ำได้)?\s*ทุก\s*(\d+(?:\s*-\s*\d+)?)\s*(ชั่วโมง|ชม\.?)/, (_, x, n) => { qh = n.replace(/\s/g, ''); return ' '; })
    .replace(/เวลา(?=\s*(?:เช้า|เย็น|ก่อนนอน))/g, ' ')   // "วันละ 2 ครั้ง เวลา เช้า-เย็น" = มื้อประจำ ไม่ใช่ prn (Gemini review 2026-11-13)
    .replace(/(เวลา|เมื่อ)\s*(มี)?\s*(?:อาการ\s*(หอบ|เหนื่อย)?|หอบ|เหนื่อย)(\s*,?\s*(หอบ|เหนื่อย))?/g, w => { prn = true; return ' '; })
    .replace(/ก่อนนอน/, () => { hs = true; return ' '; });
  const am = /เช้า/.test(r), pm = /เย็น/.test(r);
  r = r.replace(/เช้า|เย็น/g, ' ');
  if (/[฀-๿a-z]/i.test(r) || (stat && !(prn && qh))) return s;
  // จำนวนมื้อที่เขียนต้องเท่าวันละกี่ครั้ง — ไม่งั้นใช้ข้อความเดิม ("วันละ 3 ครั้ง เช้า เย็น ก่อนนอน" ไม่ใช่ "tid, hs")
  const slots = (am ? 1 : 0) + (pm ? 1 : 0) + (hs ? 1 : 0);
  if (!prn && freq && slots && slots !== freq) return s;
  if (!prn && freq === 1 && pm && !am) return `${puff} เย็น`;
  if (!prn && hs && freq > 1 && !(freq === 2 && am && !pm)) return s;
  if (prn) return `${puff} ${stat}prn${qh ? ' q ' + qh + ' hr' : ''}`;
  if (qh && !freq) return `${puff} q ${qh} hr`;
  if (freq === 1 && hs) return `${puff} hs`;
  if (freq === 2 && hs && /เช้า/.test(s) && !/เย็น/.test(s)) return `${puff} เช้า, hs`;
  const F = { 1: 'od', 2: 'bid', 3: 'tid', 4: 'qid' }[freq];
  return F && !qh ? `${puff} ${F}${hs ? ', hs' : ''}` : s;
}
// อินซูลิน (ผู้ใช้ขอ 2026-10-22): "ฉีดเข้าใต้ผิวหนัง 16 ยูนิต ก่อนอาหารเช้า 8 ยูนิต ก่อนอาหารเย็น" → "16-0-8 u SC ac",
//   เช้าอย่างเดียว → "16-0-0 u SC ac", ก่อนนอนอย่างเดียว → "10 u SC hs"
//   รับทั้งแบบ "ก่อนอาหาร เช้า 6 ยูนิต เย็น 4 ยูนิต" และเลขในช่องจุด "..8.... ยูนิต เช้า"; "เข้า" ที่พิมพ์ผิดนับเป็นเช้า
//   stat/ทันที, IV, ผสมยา, ระบุเวลา น., ช่องจุดไม่ได้เติม หรือจับคู่เลขกับมื้อไม่ลงตัว = ใช้ข้อความเดิม
function mdAbbrIns(s) {
  // ฉีดครั้งเดียว "ฉีดเข้าใต้ผิวหนัง 8 ยูนิต ทันที" (RI ใบสรุป OPD) → "8 u SC stat" (ผู้ใช้แจ้ง 2026-12-03) — แบบอื่นที่มี ทันที = ข้อความเดิม
  const st = s.match(/^\s*(ฉีดเข้าใต้ผิวหนัง|ฉีด)?\s*(\d+(?:\.\d+)?)\s*(?:ยูนิต|units?|u)\s*(?:ทันที|stat)\s*$/i);
  if (st) return `${st[2]} u${st[1] === 'ฉีดเข้าใต้ผิวหนัง' ? ' SC' : ''} stat`;
  if (/ทันที|\bstat\b|\biv\b|\+|น\.|\bat\b|\/hr|\bRI\b|mixtard|vien/i.test(s)) return s;
  const sc = /ฉีดเข้าใต้ผิวหนัง|\bsc\b/i.test(s);
  let freq = null, ac = false;
  const r = (' ' + s + ' ')
    .replace(/\(\s*ควรฉีดยาให้ตรงเวลาทุกวัน\s*\)/g, ' ')
    .replace(/\.{2,}\s*(\d+)\s*\.{2,}|(?:^|\s)\.(\d+)\.{2,}|(\d+)\.+(?=\s*ยูนิต)/g, (_, a, b, c) => ` ${a || b || c} `)
    .replace(/\.{3,}\s*(?=ยูนิต)/g, ' X ')   // ช่องจุดที่ไม่ได้เติม = X (จับคู่กับมื้อแล้วข้าม) — เดิมลบมื้อหลังช่องทิ้ง ทำให้ "เช้า ...... ยูนิต เย็น ..10.." กลายเป็นเช้า 10 (Gemini review 2026-11-13)
    .replace(/ฉีดเข้าใต้ผิวหนัง|ฉีด|\bsc\b/gi, ' ')
    .replace(/วันละ\s*(\d+)\s*ครั้ง/g, (_, n) => { freq = +n; return ' '; })
    .replace(/ก่อน\s*(?:อา)?หาร|\bac\b/gi, () => { ac = true; return ' '; })
    .replace(/(\d)\s*(?:ยูนิต[ทิ]?|units?|u)(?![a-z])/gi, '$1 ')
    .replace(/ยูนิต|และ|-/g, ' ').replace(/\bhs\b/gi, 'ก่อนนอน').replace(/เข้า/g, 'เช้า').replace(/กลางวัน/g, 'เที่ยง')
    .replace(/(?:^|\s)\.(?=\s|$)/g, ' ');
  const tok = r.match(/\d+|เช้า|เที่ยง|เย็น|ก่อนนอน|\S+/g) || [];
  if (tok.some(w => !/^(\d+|X|เช้า|เที่ยง|เย็น|ก่อนนอน)$/.test(w)) || !tok.length) return s;
  // "6 ยูนิต ก่อนอาหารเช้า 4 ยูนิต ก่อนอาหารเย็น วันละ 2 ครั้ง ก่อนอาหาร เช้า เย็น" — มื้อซ้ำท้ายประโยค (ไม่มีเลข) ตรงกับมื้อที่ระบุขนาดแล้ว = ตัดทิ้ง
  //   (Mixtard HN 4702634 ใบสรุป OPD ขึ้นภาษาไทยยาว ผู้ใช้แจ้ง 2026-12-03)
  if (/^(\d|X$)/.test(tok[0])) {
    let e = tok.length;
    while (e > 0 && !/^(\d+|X)$/.test(tok[e - 1])) e--;
    const tail = tok.slice(e + 1), paired = new Set(tok.slice(0, e + 1).filter((w, i) => i % 2));
    if (tail.length && tail.every(m => paired.has(m)) && new Set(tail).size === tail.length) tok.length = e + 1;
  }
  if (tok.length % 2) return s;
  const numFirst = /^(\d|X$)/.test(tok[0]), dose = {}, seen = new Set();
  for (let i = 0; i < tok.length; i += 2) {
    const [n, m] = numFirst ? [tok[i], tok[i + 1]] : [tok[i + 1], tok[i]];
    if (!/^(\d+|X)$/.test(n) || /^(\d|X$)/.test(m) || seen.has(m)) return s;
    seen.add(m);
    if (n === 'X') continue;
    if (+n <= 0) return s;
    dose[m] = +n;
  }
  const k = Object.keys(dose), route = sc ? ' SC' : '';
  if (!k.length || (freq && freq !== k.length)) return s;
  if (k.length === 1 && k[0] === 'ก่อนนอน') return `${dose['ก่อนนอน']} u${route} hs`;
  if ('ก่อนนอน' in dose) return s;
  return `${['เช้า', 'เที่ยง', 'เย็น'].map(m => dose[m] || 0).join('-')} u${route}${ac ? ' ac' : ''}`;
}
// จำนวนเม็ด "ครึ่ง" "1/4" "1.5" (+ "1 เม็ดครึ่ง") → ตัวเลข; อ่านไม่ได้ = NaN
function mdTab(x, half) {
  x = x.replace(/\s/g, '');
  let v = { 'ครึ่ง': 0.5, '½': 0.5, '1/2': 0.5, '¼': 0.25, '1/4': 0.25, '3/4': 0.75 }[x];
  if (v == null) v = /\//.test(x) ? NaN : +x;
  return half ? (v >= 1 ? v + 0.5 : NaN) : v;
}
// เศษส่วนคละ "1 1/4 เม็ด" → "1.25 เม็ด" (เดิมอ่านเป็น 1/4)
const mdMixed = t => t.replace(/(?<![\d.\/])(\d+)\s+(\d+)\s*\/\s*([1-9]\d*)(?=\s*(?:เม็ด|แคปซูล|แคป))/g, (_, a, b, c) => String(Math.round((+a + b / c) * 100) / 100));
// ขนาดแยกมื้อ (ผู้ใช้ขอ 2026-10-22): "หลังอาหาร เช้า 2 เม็ด - เที่ยง 1 เม็ด - เย็น 2 เม็ด" → "2-1-2 pc",
//   "2 เม็ด ก่อนอาหารเช้า 1 เม็ด ก่อนอาหารเย็น" → "2-0-1 ac", "1 เม็ด หลังอาหารเช้า 2 เม็ด ก่อนนอน" → "1-0-0 pc, 2 hs"
//   ก่อน+หลังอาหารปนกัน, ช่วงขนาด 1-2 เม็ด, มื้อซ้ำ, จับคู่เลขกับมื้อไม่ลงตัว = ใช้ข้อความเดิม
function mdAbbrSplit(s) {
  let freq = null, tm = '', bad = false;
  const r = (' ' + mdMixed(s.replace(/^รับประทาน/, ' ')) + ' ')
    .replace(/วันละ\s*(\d+)\s*(ครั้ง|เวลา)?/, (_, n) => { freq = +n; return ' '; })
    .replace(/(หลัง|ก่อน)\s*อาหาร/g, (_, w) => { const v = w === 'หลัง' ? 'pc' : 'ac'; if (tm && tm !== v) bad = true; tm = v; return ' '; })
    .replace(/กลางวัน/g, 'เที่ยง')
    .replace(/(?:ครั้งละ)?\s*(ครึ่ง|½|¼|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*(ครึ่ง)?\s*(?:เม็ด|แคปซูล|แคป)(\s*ครึ่ง(?!\s*(?:เม็ด|แคป)))?/g, (w, x, h1, h2, off, all) => {
      if (/\d\s*-\s*$/.test(all.slice(0, off + w.indexOf(x)))) bad = true;
      return ` #${mdTab(x, h1 || h2)} `;
    })
    .replace(/และ|-|,/g, ' ');
  const tok = r.match(/\S+/g) || [];
  if (bad || !tok.length || tok.some(w => !/^(#[\d.]+|เช้า|เที่ยง|เย็น|ก่อนนอน)$/.test(w))) return s;
  const numFirst = tok[0][0] === '#', dose = {};
  if (numFirst) {
    // "2 เม็ด เช้า เที่ยง เย็น 1 เม็ด ก่อนนอน" — ขนาดยาใช้กับทุกมื้อที่ตามมาจนถึงขนาดถัดไป (ผู้ใช้ขอ 2026-10-26)
    let cur = null, used = true;
    for (const w of tok) {
      if (w[0] === '#') { if (!used || !(+w.slice(1) > 0)) return s; cur = +w.slice(1); used = false; }
      else { if (w in dose) return s; dose[w] = cur; used = true; }
    }
    if (!used) return s;
  } else {
    if (tok.length % 2) return s;
    for (let i = 0; i < tok.length; i += 2) {
      const [m, n] = [tok[i], tok[i + 1]];
      if (n[0] !== '#' || m[0] === '#' || m in dose || !(+n.slice(1) > 0)) return s;
      dose[m] = +n.slice(1);
    }
  }
  const k = Object.keys(dose), meals = k.filter(m => m !== 'ก่อนนอน');
  // "วันละ 3 ครั้ง หลังอาหาร เช้า-เที่ยง-เย็น และ 1 เม็ด ก่อนนอน" — วันละ N ครั้ง นับเฉพาะมื้ออาหารก็ได้
  if ((freq && freq !== k.length && freq !== meals.length) || !meals.length || !tm) return s;
  const head = ['เช้า', 'เที่ยง', 'เย็น'].map(m => mdAmt(dose[m] || 0)).join('-') + ' ' + tm;
  return 'ก่อนนอน' in dose ? `${head}, ${mdAmt(dose['ก่อนนอน'])} hs` : head;
}
// ยาเม็ด / ยาน้ำ (กติกาจากผู้ใช้ 2026-10-22):
//   "1 เม็ด ทุก 4-6 ชั่วโมง เวลาปวดหรือมีไข้" → "1 tab prn q4-6h" (อาการปวด/ไข้ไม่ต้องเขียน อาการอื่นต่อท้าย)
//   "1 เม็ด วันละ 1-2 ครั้ง เมื่อมีอาการปวด" → "1 tab prn OD/BID"
//   "(สัปดาห์ละ 1 ครั้ง)" → "1 x 1 ac weekly", "** 5 วัน" → "... x 5 d"
//   "วันละ 4 ครั้ง เช้า กลางวัน เย็น ก่อนนอน" (ไม่บอกก่อน/หลังอาหาร) → "2 x 4 pc"; 3 มื้อ + ก่อนนอน → "1 x 4 ac" (ไม่ต้อง ", hs")
//   ยาน้ำเป็น ml ทั้งหมด: ช้อนชา = 5 ml, ช้อนโต๊ะ = 15 ml → "15 ml x 3 pc"; "วันละครั้ง" = วันละ 1 ครั้ง
const MD_FREQ = { 1: 'OD', 2: 'BID', 3: 'TID', 4: 'QID' };
// ก่อนแปลง: แก้คำพิมพ์ผิด/รูปแบบที่ไม่ตรงแบบ HOSxP (ผู้ใช้ขอ 2026-10-26) — แปลงไม่ได้ก็คืนข้อความเดิม (ไม่ใช่ที่แก้แล้ว)
//   "รับปนะทาน" "เย้น" "ก่อนนนอน" "จนเข้านอน", จุดลอย ". ." ท้ายบรรทัด, "(Trihexyphenidyl) รับประทาน…",
//   "1 เม็ดก่อนอาหารวันเว้นวัน" (ไม่ขึ้นต้นด้วยรับประทาน), "รับประทาน 3 เวลา" = วันละ 3 ครั้ง,
//   "…รับประทาน 3 เม็ด ก่อนนอน" (รับประทานซ้ำกลางประโยค), "เมื่อมีอาการใจสั่น ซ้ำได้ทุก 12 ชั่วโมง" → "ทุก 12 ชั่วโมง เมื่อมีอาการใจสั่น"
function mdNorm(s) {
  s = s.replace(/^\.+/, '').replace(/(?:^|\s)\.+(?=\s|$)/g, ' ')
    .replace(/รับปนะทาน|รับประทาาน|รับประทาร/g, 'รับประทาน').replace(/เย้น/g, 'เย็น').replace(/ก่อนนนอน|(?:จน|ก่อน)เข้านอน/g, 'ก่อนนอน')
    .replace(/^\([A-Za-z][^)]*\)\s*(?=รับประทาน)/, '')
    .replace(/รับประทาน\s*(\d)\s*เวลา/, 'รับประทาน วันละ $1 ครั้ง')
    .replace(/\s+/g, ' ').trim();
  if (/^(\d|ครึ่ง|½)/.test(s) && /เม็ด|แคปซูล|แคป/.test(s) && !/รับประทาน/.test(s)) s = 'รับประทาน ' + s;
  s = s.replace(/^(รับประทาน.*?\S)\s*รับประทาน\s*/, '$1 ');
  s = s.replace(/\s*,?\s*ซ้ำได้\s*ทุก\s*(ครึ่ง|\d+(?:\s*-\s*\d+)?)\s*(ชั่วโมง|ชม\.?)/, (_, n) => ` ทุก ${n === 'ครึ่ง' ? '30 นาที' : n + ' ชั่วโมง'}`)
    .replace(/^(.*?)\s+((?:เวลา|เมื่อ)\S.*?)\s+(ทุก\s*\S+\s*(?:ชั่วโมง|นาที))$/, '$1 $3 $2');
  return s.replace(/\s+/g, ' ').trim();
}
function mdAbbrRaw(t) {
  const o = String(t || '').replace(/\s+/g, ' ').trim();
  // ป้ายที่เภสัชเขียนนำหน้าวิธีใช้ "[รับยา SRH] รับประทาน…" (เตือนแพทย์ว่ารับยาที่ รพ.อื่น — ผู้ใช้ขอ 2026-11-05)
  //   = คงป้ายไว้ แปลงเฉพาะวิธีใช้ด้านหลัง → "[รับยา SRH] 1 x 1 hs"
  const tg = o.match(/^((?:\[[^\]]*\]\s*)+)(\S.*)$/);
  if (tg) { const r = mdAbbrRaw(tg[2]); return r === tg[2] ? o : `${tg[1].trim()} ${r}`; }
  const s = mdNorm(o), r = mdAbbr0(s);
  return r === s ? o : r;
}
// ยาน้ำรับประทานใส่ po หลัง ml (ผู้ใช้ขอ 2026-11-10: "1 ml prn q4h" → "1 ml po prn q4h", "15 ml x 3 pc" → "15 ml po x 3 pc")
//   เติมตอนท้ายครั้งเดียว — ตัวแปลงภายในเรียก mdAbbrRaw ซ้ำและอ่านรูป "N ml x ..." ต่อ จึงห้ามเติมระหว่างทาง
//   แปลงไม่ได้ (คืนข้อความเดิม) / ฉีด / พ่น = ไม่แตะ
function mdAbbr(t) {
  const o = String(t || '').replace(/\s+/g, ' ').trim(), r = mdAbbrRaw(t);
  if (r === o || /\b(?:iv|im|sc)\b|พ่น|nss/i.test(r)) return r;
  // ความถี่ยาน้ำเป็นตัวย่อ (ผู้ใช้ขอ 2026-11-10): "x 3 pc" → "tid pc", "x 1 hs" → "hs", "x q6h" → "q6h" — ยาเม็ดยังเป็น "1 x 3 pc"
  const F = { 1: 'od', 2: 'bid', 3: 'tid', 4: 'qid' };
  return r.replace(/(\d) ml\b(?! po\b)/g, '$1 ml po')
    .replace(/( ml po) x (?:1 (hs)\b|([1-4])\b|(q[\d-]+(?:h|min))\b)/g, (_, a, hs, n, q) => `${a} ${hs || F[n] || q}`)
    .replace(/ ml po od (.*\bweekly\b)/, ' ml po $1');   // สัปดาห์ละครั้ง: "5 ml po pc weekly" ไม่ใช่ "od pc weekly"
}
// วันในสัปดาห์ → อักษรย่อ (ผู้ใช้ขอ 2026-10-26): "จันทร์ พุธ ศุกร์" → "(จ พ ศ)", "จันทร์ - ศุกร์" → "(จ-ศ)"
const MD_DOW = [['จันทร์', 'จ'], ['อังคาร', 'อ'], ['พุธ', 'พ'], ['พฤหัสบดี', 'พฤ'], ['พฤหัส', 'พฤ'], ['ศุกร์', 'ศ'], ['เสาร์', 'ส'], ['อาทิตย์', 'อา']];
const MD_DOW_RE = MD_DOW.map(d => d[0]).join('|');
const MD_DOW_TAIL = new RegExp(`^(.*?\\S)\\s*\\(?\\s*(?:สัปดาห์ละ\\s*\\d+\\s*วัน\\s*)?(?:เฉพาะ|ทุก)?\\s*(?:วัน)?\\s*((?:${MD_DOW_RE})(?:\\s*(?:,|และ|ถึง|-)?\\s*(?:วัน)?\\s*(?:${MD_DOW_RE}))*)\\s*\\)?$`);
// ยาทา (ผู้ใช้ขอ 2026-11-16, Silver cream): "ทาบางๆ บริเวณที่เป็น วันละ 2 ครั้ง เช้า-เย็น" → "ap bid",
//   "ทาบริเวณที่คัน 1 ที วันละ 1 ครั้ง" → "ap od", "... วันละ 1 ครั้ง ก่อนนอน" → "ap hs", 4 ครั้ง เช้า-กลางวัน-เย็น-ก่อนนอน → "ap qid"
//   บริเวณเฉพาะ (ช่องคลอด ใบหน้า หลัง), ทิ้งไว้แล้วล้างออก, ระบุเวลา, ห้าม…, จำนวนมื้อไม่เท่าวันละกี่ครั้ง = ใช้ข้อความเดิม
function mdAbbrTop(s) {
  let r = ' ' + s.replace(/�/g, ' ') + ' ', freq = null;
  r = r.replace(/^\s*(?:ใช้)?ทา(?:แผล)?\s*(?:ยา)?\s*(?:บางๆ|บาง\s*ๆ)?\s*(?:บริเวณ\s*(?:ที่\s*(?:เป็น|คัน|มีอาการ|เป็นแผล)|แผล))?/, ' ')
    .replace(/(?:^|\s)1\s*(?:ที|ครั้ง)?(?=\s+วันละ)/, ' ')
    .replace(/วันละ\s*(\d+)\s*(?:ครั้ง|เวลา)/, (_, n) => { freq = +n; return ' '; })
    .replace(/วันละ\s*ครั้ง/, () => { freq = 1; return ' '; })
    .replace(/กลางวัน/g, 'เที่ยง').replace(/[-,.]/g, ' ');
  const slots = r.match(/เช้า|เที่ยง|เย็น|ก่อนนอน/g) || [];
  if (!freq || /[฀-๿]/.test(r.replace(/เช้า|เที่ยง|เย็น|ก่อนนอน/g, '')) || /\d/.test(r)) return s;
  if (slots.length && (slots.length !== freq || new Set(slots).size !== slots.length)) return s;
  if (freq === 1 && slots[0] === 'ก่อนนอน') return 'ap hs';
  if (freq === 1 && slots[0] && slots[0] !== 'เช้า') return `ap ${slots[0]}`;
  const F = { 1: 'od', 2: 'bid', 3: 'tid', 4: 'qid' }[freq];
  return F ? `ap ${F}` : s;
}
function mdAbbr0(s) {
  if (/^(?:ใช้)?ทา(?!น)/.test(s)) return mdAbbrTop(s);
  if (/^(กด)?พ่น|^สูดลมหายใจ/.test(s)) return mdAbbrInh(s);
  if (/^ฉีด|ยูนิต|\bunits?\b|\d\s*u\b/i.test(s) && !/รับประทาน/.test(s)) return mdAbbrIns(s);
  // ทันที (ผู้ใช้ขอ 2026-10-26): "1 เม็ด ทันที" → "1 tab stat", ยาน้ำ "30 cc po stat" (KCl), ยาซอง "6 sack stat"
  const st = s.match(/^(?:รับประทาน|ละลายน้ำ(?:แล้วดื่ม)?)?\s*(?:ครั้งละ)?\s*(ครึ่ง|½|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*(เม็ด|แคปซูล|แคป|ซอง|ช้อนชา|ช้อนโต๊ะ|ซีซี|ซี\.ซี\.?|cc\.?|มล\.?|ml\.?)\s*(?:รับประทาน)?\s*ทันที$/i);
  if (st) {
    const ml = { 'ช้อนชา': 5, 'ช้อนโต๊ะ': 15 }[st[2]] || (/^(เม็ด|แคป|ซอง)/.test(st[2]) ? 0 : 1), v = mdTab(st[1]) * (ml || 1);
    if (!(v > 0)) return s;
    return ml ? `${mdAmt(v)} cc po stat` : `${mdAmt(v)} ${st[2] === 'ซอง' ? 'sack' : 'tab'} stat`;
  }
  // ยาซอง (ผู้ใช้ขอ 2026-10-26): "1 ซอง ละลายน้ำ 1 แก้ว วันละ 3 ครั้ง หลังอาหาร" → "1 x 3 pc sack"
  if (/ซอง/.test(s)) {
    let b = s.replace(/\(\s*\d*\s*ซอง\s*ละลายน้ำ[^()]*\)/g, ' ').replace(/ละลายน้ำ(?:\s*\d+\s*แก้ว)?/g, ' ')
      .replace(/^ยา\s*/, '').replace(/^(?!รับประทาน)(.*?)\s*รับประทาน\s*/, 'รับประทาน $1 ').replace(/ซอง/g, 'เม็ด').replace(/\s+/g, ' ').trim();
    if (!/^รับประทาน/.test(b)) b = 'รับประทาน ' + b;
    const a = mdAbbrRaw(b);
    return a !== b && /^[\d.]+ x \d/.test(a) ? `${a} sack` : s;
  }
  // ส่วนท้ายที่แปลงแยกแล้วต่อท้ายตัวย่อ — ส่วนหน้าต้องแปลงได้ ไม่งั้นใช้ข้อความเดิมทั้งบรรทัด
  const tail = (m, f) => { if (!m) return null; const base = mdAbbrRaw(m[1]); return base !== m[1] ? f(base) : s; };
  // "Hold if BP < 120/80" → "1 x 1 pc Hold if BP < 120/80" (ห้ามหายจากสติกเกอร์)
  const hm = s.match(/^(.*?\S)\s*\(?\s*(hold\b[^()]*?)\s*\)?\s*$/i);
  if (hm) return tail(hm, b => `${b} ${hm[2]}`);
  // "** 5 วัน" → "x 5 d"
  const dm = s.match(/^(.*?\S)\s*\*+\s*(\d+)\s*วัน\s*\.?$/);
  if (dm) return tail(dm, b => `${b} x ${dm[2]} d`);
  // (ผู้ใช้ขอ 2026-11-05, HMe HN 4703000) "(ติดต่อกัน 7 วัน)" / "เป็นเวลา 5 วัน" → "x 7 d"
  const cm = s.match(/^(.*?\S)\s*\(?\s*(?:ติดต่อกัน|เป็นเวลา|นาน)\s*(\d+)\s*วัน\s*(?:จนหมด)?\s*\)?\s*\.?$/);
  if (cm) return tail(cm, b => `${b} x ${cm[2]} d`);
  // "(กินวันคู่)" / "วันคี่" → "1 x 1 hs (วันคู่)"
  const em = s.match(/^(.*?\S)\s*\(?\s*(?:กิน|รับประทาน)?\s*(?:เฉพาะ|ทุก)?\s*วัน(คู่|คี่)\s*\)?\s*\.?$/);
  if (em) return tail(em, b => `${b} (วัน${em[2]})`);
  // ขนาดต่างกันตามวัน (Thyroxine): "ครึ่ง เม็ด ก่อนอาหารเช้า (วันจันทร์ ถึง เสาร์) 1 เม็ด ก่อนอาหารเช้า (วันอาทิตย์)"
  //   → "0.5 x 1 ac (จ-ส), 1 x 1 ac (อา)" — สองส่วนต้องแปลงได้ทั้งคู่
  const DWP = `\\((?:\\s*(?:เฉพาะ|ทุก))?(?:\\s*วัน)?\\s*(?:${MD_DOW_RE})[^()]*\\)`;
  const two = s.match(new RegExp(`^(.*?${DWP})\\s*((?:ครั้งละ\\s*)?(?:ครึ่ง|½|\\d)[^()]*?${DWP})$`));
  if (two) {
    const a = mdAbbrRaw(two[1]), b2 = 'รับประทาน ' + two[2], b = mdAbbrRaw(b2);
    return a !== two[1] && b !== b2 ? `${a}, ${b}` : s;
  }
  // วันในสัปดาห์: "หลังอาหารเช้า จันทร์ พุธ ศุกร์" / "เฉพาะวันอาทิตย์" / "(ทุกวันพุธ)" → "1 x 1 pc (จ พ ศ)"
  const dw = s.match(MD_DOW_TAIL);
  if (dw) {
    const base = /วันละ/.test(dw[1]) ? dw[1] : dw[1] + ' วันละ 1 ครั้ง', b = mdAbbrRaw(base);
    const days = dw[2].replace(new RegExp(MD_DOW_RE, 'g'), w => MD_DOW.find(d => d[0] === w)[1])
      .replace(/\s*(?:ถึง|-)\s*(?:วัน)?\s*/g, '-').replace(/\s*(?:,|และ)\s*(?:วัน)?\s*|\s*วัน\s*|\s+/g, ' ').trim();
    return b !== base && / x 1\b/.test(b) ? `${b} (${days})` : s;
  }
  // สัปดาห์ละครั้ง → weekly (ไม่บอกวันละกี่ครั้ง = 1 ครั้ง)
  const wm = s.match(/^(.*?\S)\s*\(?\s*สัปดาห์ละ\s*1?\s*ครั้ง\s*\)?\s*\.?$/);
  if (wm) {
    const base = /วันละ/.test(wm[1]) ? wm[1] : wm[1] + ' วันละ 1 ครั้ง', b = mdAbbrRaw(base);
    return b !== base && / x 1\b/.test(b) ? `${b} weekly` : s;
  }
  // เวลาเดียว (ยา TB, ผู้ใช้ขอ 2026-10-26): "3 เม็ด วันละ 1 ครั้ง เวลา ...14.00...น." → "3 x 1 @14.00" ("เช้า" ที่ติดมากับเวลาไม่นับ)
  const tm1 = s.match(/^(.*?\S)\s*(?:เช้า)?\s*(?:เวลา)?[\s.]*(\d{1,2})[.:](\d{2})[\s.]*(?:น\.?)?[\s.]*$/);
  if (tm1 && !/\d[.:]\d{2}/.test(tm1[1])) {
    const base = tm1[1].replace(/\s*(?:เช้า|เวลา)\s*$/, ''), b = mdAbbrRaw(/วันละ/.test(base) ? base : base + ' วันละ 1 ครั้ง');
    return /^[\d.]+(?: ml)? x 1$/.test(b) ? `${b} @${+tm1[2]}.${tm1[3]}` : s;
  }
  // ท้ายประโยค "เวลาบวม\ / "เมื่อมีอาการปวด" → "0.5 x 1 pc prn บวม" (ผู้ใช้ขอ 2026-10-22, Lasix HN 4802454)
  //   ไม่นับ "วันละ 2 เวลา เช้า เย็น" และ "เวลา 14.00 น."
  const pm = s.replace(/วันละ\s*(\d+)\s*เวลา/g, 'วันละ $1 ครั้ง').match(/^(.*\S)\s+(?:เวลา|เมื่อ|ถ้า)\s*(?:มี)?\s*(?:อาการ)?\s*([฀-๿][฀-๿ /,]*)$/);
  if (pm && (!/เช้า|เที่ยง|เย็น|นอน|อาหาร/.test(pm[2]) || /^นอนไม่หลับ$/.test(pm[2].trim()))) {
    // "ก่อนนอน เวลานอนไม่หลับ" → "1 x 1 hs prn insomnia" (ผู้ใช้ขอ 2026-10-26)
    const sym = /^นอนไม่หลับ$/.test(pm[2].trim()) ? ' insomnia' : /^(?:ใช้|ลด|แก้|ปวด|มี|ไข้|หรือ|อาการ|[ /,])+$/.test(pm[2]) ? '' : ' ' + pm[2].trim().replace(/\s*,\s*$/, '');
    return tail(pm, b => {
      // ทุก N ชม. / วันละ 1-2 ครั้ง → "1 tab prn q4-6h", "1 tab prn OD/BID"
      const q = b.match(/^([\d.]+)( ml)? x (q[\d-]+(?:h|min)|[A-Z]+\/[A-Z]+)$/);
      return q ? `${q[1]}${q[2] || ' tab'} prn ${q[3]}${sym}` : `${b} prn${sym || ' ' + pm[2].trim()}`;
    });
  }
  const s2 = s.replace(/วันละ\s*(ครั้ง|เวลา)/g, 'วันละ 1 ครั้ง')
    .replace(/(อาหาร\s*)3\s*มื้อ/g, '$1เช้า เที่ยง เย็น')
    .replace(/\(\s*[\d.]+\s*(?:มล|ซีซี|ซี\.ซี|cc|ml)[^()]*\)/gi, ' ')   // "1 ช้อนชา (5 มล.หรือ 5 ซีซี)"
    .replace(/ห่างกัน\s*(?:อย่างน้อย)?/g, ' ');
  if (!/^รับประทาน/.test(s2) || /เวลา|เมื่อ|ถ้า|ทันที|สัปดาห์|อาการ|\bprn\b|\bstat\b|ยูนิต|ซอง/i.test(s2.replace(/วันละ\s*\d+\s*เวลา/g, ''))) return s;
  let r = ' ' + mdMixed(s2.replace(/^รับประทาน/, ' ')) + ' ';
  const UNIT = /(?:ครั้งละ|ครั้ง)?\s*(ครึ่ง|½|¼|\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*(ครึ่ง)?\s*(เม็ด|แคปซูล|แคป|ช้อนชา|ช้อนโต๊ะ|ซีซี|ซี\.ซี\.?|cc\.?|มล\.?|ml\.?)\s*(ครึ่ง)?/gi;
  const am = [...r.matchAll(UNIT)];
  if (am.length > 1) { const sp = mdAbbrSplit(s2); return sp === s2 ? s : sp; }   // ขนาดแยกมื้อ (เช้า 2 เม็ด - เย็น 1 เม็ด)
  if (am.length !== 1) return s;
  if (/\d\s*-\s*$/.test(r.slice(0, am[0].index + am[0][0].indexOf(am[0][1])))) return s;   // ช่วงขนาด "1-2 เม็ด"
  const a = am[0], ml = { 'ช้อนชา': 5, 'ช้อนโต๊ะ': 15 }[a[3]] || (/^(เม็ด|แคป)/.test(a[3]) ? 0 : 1);
  const amt = mdTab(a[1], a[2] || a[4]) * (ml || 1);
  if (!(amt > 0)) return s;
  r = r.replace(a[0], ' ');
  let freq = null, fr = null, qh = null, tm = '', hs = false, qod = false;
  const meals = [];
  r = r.replace(/วันเว้นวัน/, () => { qod = true; return ' '; })
    .replace(/วันละ\s*(\d)\s*-\s*(\d)\s*(ครั้ง|เวลา)?/, (_, p, q) => { fr = MD_FREQ[p] && MD_FREQ[q] ? `${MD_FREQ[p]}/${MD_FREQ[q]}` : 'x'; return ' '; })
    .replace(/วันละ\s*(\d+)\s*(ครั้ง|เวลา)?/, (_, n) => { freq = +n; return ' '; })
    .replace(/ทุก\s*(\d+(?:\s*-\s*\d+)?)\s*(ชั่วโมง|ชม\.?|นาที)/, (_, n, u) => { qh = n.replace(/\s/g, '') + (u === 'นาที' ? 'min' : 'h'); return ' '; })
    .replace(/(หลัง|ก่อน)\s*อาหาร(\s*\d+\s*นาที)?/g, (_, w) => { const v = w === 'หลัง' ? 'pc' : 'ac'; if (tm && tm !== v) tm = 'x'; else tm = v; return ' '; })
    .replace(/ก่อนนอน/g, () => { hs = true; return ' '; })
    .replace(/เช้า|กลางวัน|เที่ยง|เย็น/g, w => { const m = w === 'กลางวัน' ? 'เที่ยง' : w; if (!meals.includes(m)) meals.push(m); return ' '; });
  // มีคำอื่นที่แปลงไม่ได้ (ห้ามเคี้ยว, เวลา 14.00 ฯลฯ) — ใช้ของเดิม ไม่ให้คำสั่งหายจากสติกเกอร์
  if (/[฀-๿a-z\d]/i.test(r.replace(/และ/g, ''))) return s;
  if (tm === 'x') return s;   // ก่อนอาหารเช้า + หลังอาหารเย็น ปนกัน — ใช้ข้อความเดิม (Gemini review 2026-11-13)
  if (hs && tm && !meals.length) return s;   // "หลังอาหาร ก่อนนอน" ไม่บอกมื้อ
  const n = mdAmt(amt) + (ml ? ' ml' : '');
  if (fr) return fr === 'x' || freq || qh || meals.length || hs || tm ? s : `${n} x ${fr}`;   // ใช้ได้เฉพาะ prn (ผู้เรียกแปลงต่อ)
  if (qh) return freq || meals.length || hs ? s : `${n} x q${qh}${tm ? ' ' + tm : ''}`;
  const slots = meals.length + (hs ? 1 : 0);
  // วันเว้นวัน (ผู้ใช้ขอ 2026-10-26): "1 เม็ด ก่อนอาหาร วันเว้นวัน" → "1 x 1 ac alt", "1/4 เม็ด ก่อนนอน วันเว้นวัน" → "0.25 x 1 hs alt"
  if (qod) return (freq && freq !== 1) || slots > 1 ? s : `${n} x 1${tm ? ' ' + tm + (meals.length && meals[0] !== 'เช้า' ? ' ' + meals[0] : '') : ''}${hs ? (tm ? ', ' : ' ') + 'hs' : ''} alt`;
  if (freq == null) freq = slots || null;
  if (!freq || (slots && slots !== freq)) return s;
  if (meals.length && !tm) tm = 'pc';   // "เช้า กลางวัน เย็น ก่อนนอน" ไม่บอกก่อน/หลังอาหาร = pc (ผู้ใช้กำหนด)
  const ORDER = ['เช้า', 'เที่ยง', 'เย็น'];
  meals.sort((p, q) => ORDER.indexOf(p) - ORDER.indexOf(q));
  if (hs && meals.length === 3) return `${n} x ${freq} ${tm}`;   // 3 มื้อ + ก่อนนอน = "1 x 4 ac"
  const canon = [[], ['เช้า'], ['เช้า', 'เย็น'], ORDER][meals.length];
  const omit = !hs && meals.join() === canon.join();
  const parts = [];
  if (tm) parts.push(tm + (meals.length && !omit ? ' ' + meals.join(' ') : ''));
  if (hs) parts.push('hs');
  return `${n} x ${freq}${parts.length ? ' ' + parts.join(', ') : ''}`;
}
// จำนวนเม็ดเป็นทศนิยม: ครึ่งเม็ด = 0.5, 1 เม็ดครึ่ง = 1.5, 1/4 = 0.25 (ผู้ใช้ขอ 2026-10-21 แทน ½)
const mdAmt = v => String(Math.round(v * 100) / 100);
