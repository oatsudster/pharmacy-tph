/* Ctrl+K ค้นหาแล้วไปหน้า/แท็บ/คำสั่งได้จากทุกหน้า (2026-12-23) — โหลดต่อจาก lib/tph-ui.js
 *
 * - กด Ctrl+K (Mac ⌘K) ได้ทั้งแป้นไทยและอังกฤษ (ดูจากตำแหน่งปุ่ม e.code ไม่ใช่ตัวอักษร)
 * - ลืมเปลี่ยนภาษาก็หาเจอ: "l9bdgdviN" = "สติกเกอร์", "แสรืรแ" = "clinic" · ไม่สนวรรณยุกต์/การันต์ · สะกดเพี้ยนเล็กน้อยยังเจอ
 * - ไปแท็บของหน้าอื่น: จำปุ่มที่ต้องกดไว้ใน sessionStorage แล้วกดปุ่มแท็บเดิมให้หลังหน้านั้นโหลด (ไม่ต้องแก้โค้ดของแต่ละหน้า)
 * - ไม่ค้นชื่อ/HN คนไข้ และไม่เก็บคำที่พิมพ์
 * - ผู้ใช้งานประกัน (เข้าด้วย tph_ins_auth_v1 อย่างเดียว) เห็นเฉพาะหน้าประกัน · ยังไม่ใส่ PIN = ไม่เปิด
 * เพิ่มหน้า/แท็บใหม่: เติมใน PAGES (เทสต์ tests/browser/cmdk.test.mjs ตรวจว่าปุ่มปลายทางมีจริงทุกรายการ)
 */
(function () {
  if (window.TphCmdk) return;

  // [ไฟล์, ชื่อ, คำค้นเพิ่ม, แท็บ: [ชื่อ, ปุ่มที่กด (หลายขั้น = array), คำค้นเพิ่ม]]
  const PAGES = [
    ['index.html', 'หน้าหลัก', 'home เมนูรวม', []],
    ['ME_Dashboard.html', 'ME Dashboard', 'medication error ความคลาดเคลื่อนทางยา hrms', [
      ['ภาพรวมทั้ง รพ.', '#nav-overview', 'overview'],
      ['OPD ผู้ป่วยนอก', '#nav-opd', ''],
      ['IPD ผู้ป่วยใน', '#nav-ipd', ''],
      ['ER ห้องฉุกเฉิน', '#nav-er', 'บันทึก me er'],
      ['RCA / CAPA', '#nav-rca', 'วิเคราะห์สาเหตุ ระดับ e-i'],
    ]],
    ['rx-sticker.html', 'สติกเกอร์ยา', 'ฉลากยา sticker พิมพ์', [
      ['ฉลากยาผู้ป่วยนอก / ER', '#tabs-opd [data-v="rx"]', 'opd er labels สรุปรายการยา รพ.สต.'],
      ['ฉลากภาพอินซูลิน', '#tabs-opd [data-v="ins"]', 'insulin pictogram'],
      ['ทำยาเดิมก่อน admit', '.tabbar [data-v="pre"]', 'pre-admit med rec mr'],
      ['ใบ MR + ยาเดิมผู้ป่วยใน', '.tabbar [data-v="md"]', 'med reconcile medication reconciliation'],
      ['หัวสติกเกอร์รถยา', '.tabbar [data-v="ipd"]', 'cart labels หัวเตียง ipd crcl'],
      ['สรุปยากลับบ้าน', '.tabbar [data-v="hme"]', 'discharge meds hme'],
      ['ยาเวรบ่าย-ดึก คืนรถยา', '.tabbar [data-v="night"]', 'night restock เวรดึก'],
      ['ฉลากเขียนมือ (ไฟดับ)', '.tabbar [data-v="blank"]', 'blank labels ฉลากเปล่า'],
      ['ผสมสารน้ำเฉพาะราย', '.tabbar [data-v="iv"]', 'iv fluid mix dextrose d10 น้ำเกลือ'],
    ]],
    ['clinic.html', 'งานเภสัชกรรมคลินิก', 'clinic', [
      ['บันทึกคลินิก HT ความดัน', ['#vbtn-entry', '#ctab-HT'], 'hypertension'],
      ['บันทึกคลินิก DM เบาหวาน', ['#vbtn-entry', '#ctab-DM'], 'diabetes'],
      ['บันทึกคลินิก COPD ปอด', ['#vbtn-entry', '#ctab-COPD'], 'ถุงลมโป่งพอง'],
      ['รายงาน & สถิติ', '#vbtn-report', 'report'],
      ['DRP Dashboard', ['#vbtn-report', '.clinic-report-tabs [onclick*="renderDrpDashboard"]'], 'ปัญหาจากการใช้ยา'],
      ['รายงานยาคงเหลือ', ['#vbtn-report', '.clinic-report-tabs [onclick*="renderLeftoverReport"]'], 'ยาเหลือใช้ มูลค่า'],
    ]],
    ['waiting-time.html', 'ระยะเวลารอคอยยา', 'waiting time', [
      ['รถยา IPD', '#tab-cart', 'cart'],
      ['Stat Dose', '#tab-stat', 'ยาด่วน'],
    ]],
    ['dm-remission.html', 'DM Remission', 'เบาหวาน a1c หายจากเบาหวาน', [
      ['คนไข้', '.nav-tabs [onclick*="patients"]', 'รายชื่อ'],
      ['รายงาน', '#nav-report', 'infographic สรุปผลลัพธ์'],
      ['คัดกรองเข้าคลินิก', '.nav-tabs [onclick*="screen"]', ''],
    ]],
    ['adr.html', 'รายงาน ADR', 'แพ้ยา อาการไม่พึงประสงค์ skynet', [
      ['G6PD', '.tab-bar [onclick*="G6PD"]', ''],
    ]],
    ['expiry-tracker.html', 'ยาใกล้หมดอายุ', 'expiry exp วันหมดอายุ emergency', []],
    ['vaccine-epi.html', 'งานเบิกวัคซีน', 'epi vmi องค์การเภสัช', [
      ['นับสต็อก', '#tabs [data-t="count"]', 'inventory'],
      ['รับวัคซีน', '#tabs [data-t="recv"]', 'receive'],
      ['เบิกเพิ่ม / ปรับ ROP', '#tabs [data-t="extra"]', ''],
      ['ประวัติ + ตั้งค่า', '#tabs [data-t="hist"]', ''],
    ]],
    ['pharmacy-ha.html', 'ตัวชี้วัดงานเภสัชกรรม (HA)', 'kpi คุณภาพ', [
      ['RDU', '#tabs [data-v="rdu"]', 'ใช้ยาสมเหตุผล'],
      ['ความปลอดภัยด้านยา', '#tabs [data-v="safety"]', 'แพ้ยาซ้ำ'],
      ['บริบาลทางเภสัชกรรม', '#tabs [data-v="care"]', 'med rec'],
      ['บริการ', '#tabs [data-v="service"]', 'รอคอย opd'],
      ['รายเคส', '#tabs [data-v="cases"]', ''],
    ]],
    ['annual-docs.html', 'งานเอกสารประจำปี', 'คำสั่ง แต่งตั้ง', [
      ['ทะเบียนเจ้าหน้าที่', '[data-v="staff"]', 'คปสอ'],
      ['คำสั่ง คกก.คุ้มครองผู้บริโภค', '[data-v="kbs_order"]', 'คบส'],
      ['คำสั่งคณะทำงานวัคซีน', '[data-v="vac_order"]', ''],
      ['แผน Cold Chain', '[data-v="vac_plan"]', 'ลูกโซ่ความเย็น ตู้เย็น'],
      ['แบบรายงานเหตุฉุกเฉิน', '[data-v="vac_report"]', 'อุณหภูมิผิดปกติ'],
    ]],
    ['insurance.html', 'รายได้งานประกัน', 'insurance เคลม สปสช', [
      ['รายได้เบิกคืนจากเคลม', '.side [data-v="rev"]', 'claim'],
      ['เงินโอนจริงจาก สปสช.', '.side [data-v="smt"]', 'smt'],
      ['แนวทางเพิ่มรายได้', '.side [data-v="opp"]', ''],
      ['ผู้ป่วยใน & เตียง', '.side [data-v="ipd"]', 'adjrw'],
      ['ผู้ป่วยนอก & บริการเคลมแยก', '.side [data-v="op"]', ''],
      ['แพทย์แผนไทย & สมุนไพร', '.side [data-v="herb"]', 'ttm'],
      ['AI Audit ผู้ป่วยใน', '.side [data-v="aud"]', 'ปฏิเสธจ่าย deny นอนสั้น'],
      ['เบาหวาน / ความดัน (NCD)', '.side [data-v="ncd"]', ''],
      ['คัดกรอง & วัคซีน (PP)', '.side [data-v="pp"]', 'ppfs fee schedule'],
      ['Palliative care', '.side [data-v="pal"]', 'ประคับประคอง'],
      ['เทียบผลงานทั้งจังหวัด', '.side [data-v="prov"]', ''],
    ]],
    ['insurance-audit.html', 'ตรวจสอบที่มาตัวเลข (ประกัน)', 'audit', [
      ['เอกสารแนวทางเคลม', '.tabs [data-tab="docs"]', 'อัปโหลด'],
    ]],
  ];
  const INS_ONLY = /^insurance/;
  const GO_KEY = 'tph_cmdk_go';
  const has = k => { try { return !!localStorage.getItem(k); } catch (e) { return false; } };
  const here = () => decodeURIComponent(location.pathname.split('/').pop() || 'index.html').replace(/^([\w-]+)$/, '$1.html');

  // ── ค้นหา ──
  const EN = '1234567890-=qwertyuiop[]\\asdfghjkl;\'zxcvbnm,./!@#$%^&*()_+QWERTYUIOP{}ASDFGHJKL:"ZXCVBNM<>?';
  const TH = 'ๅ/-ภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ+๑๒๓๔ู฿๕๖๗๘๙๐"ฎฑธํ๊ณฯญฐ,ฤฆฏโฌ็๋ษศซ.()ฉฮฺ์?ฒฬฦ';
  const remap = (s, a, b) => [...s].map(c => { const i = a.indexOf(c); return i < 0 ? c : b[i]; }).join('');
  const norm = s => String(s).toLowerCase().replace(/[\u0E47-\u0E4E]/g, '').replace(/\s+/g, ' ').trim();
  function score(it, words) {
    let sum = 0;
    for (const w of words) {
      const s = it.nt.startsWith(w) ? 100 : it.nt.includes(w) ? 60 : it.nk.includes(w) ? 35 : it.np.includes(w) ? 20 : 0;
      if (!s) return 0;
      sum += s;
    }
    return sum / words.length + (it.main ? 5 : 0);
  }
  // สะกดเพี้ยน: สัดส่วนคู่อักษรของคำค้นที่มีในรายการ ≥ 65% = ผิดได้หนึ่งตัวในคำ 7 ตัว (คำสั้นกว่า 4 ตัวไม่เดา)
  function fuzzy(it, words) {
    const hay = it.nt + ' ' + it.nk;
    let sum = 0;
    for (const w of words) {
      if (w.length < 4) return 0;
      let hit = 0;
      for (let i = 0; i < w.length - 1; i++) if (hay.includes(w.slice(i, i + 2))) hit++;
      const r = hit / (w.length - 1);
      if (r < 0.65) return 0;
      sum += r;
    }
    return sum / words.length;
  }
  function search(items, raw) {
    if (!norm(raw)) return items;
    const forms = [raw, remap(raw, EN, TH), remap(raw, TH, EN)].map(f => norm(f).split(' ').filter(Boolean)).filter(f => f.length);
    for (const fn of [score, fuzzy]) {
      const r = items.map((it, i) => ({ it, i, s: Math.max(...forms.map(f => fn(it, f))) })).filter(x => x.s > 0);
      if (r.length) return r.sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.it);
    }
    return [];
  }

  // ── รายการ ──
  const mk = (title, parent, kw, extra) => Object.assign({ title, parent, nt: norm(title), nk: norm(kw), np: norm(parent) }, extra);
  function catalog() {
    const insOnly = !has('tph_auth_v1');
    const cur = here(), mine = [], others = [];
    for (const [file, name, kw, tabs] of PAGES) {
      if (insOnly && !INS_ONLY.test(file)) continue;
      const out = file === cur ? mine : others;
      if (file !== cur) out.push(mk(name, '', kw, { file, main: true }));
      tabs.forEach(([t, sel, k]) => out.push(mk(t, name, k + ' ' + kw, { file, steps: [].concat(sel) })));
    }
    // คำสั่งบนหัวของหน้านี้ (ส่งออก พิมพ์ อัปเดต Bridge ฯลฯ) — ไม่รวมคำสั่งลบ/ล้าง ให้กดจากปุ่มจริงเท่านั้น
    const cmds = [...document.querySelectorAll('.tph-hd-right button')].filter(b => !b.disabled && !b.hidden && b.style.display !== 'none' && b.id !== 'tph-cmdk-btn' && !b.hasAttribute('aria-haspopup'))
      .map(b => [b.textContent.replace(/\s+/g, ' ').trim(), b]).filter(([t]) => t.length > 2 && !/ลบ|ล้าง|รีเซ็ต|reset|delete/i.test(t))
      .map(([t, b]) => mk(t, 'คำสั่งในหน้านี้', '', { run: () => b.click() }));
    return [...mine, ...cmds, ...others];
  }

  // กดปุ่มตามลำดับ — ปุ่มอาจถูกสร้างทีหลัง (รอได้ขั้นละ 6 วินาที)
  async function runSteps(steps) {
    for (const sel of steps) {
      let el = null;
      for (let i = 0; i < 60 && !(el = document.querySelector(sel)); i++) await new Promise(r => setTimeout(r, 100));
      if (!el) return false;
      el.click();
    }
    return true;
  }
  function go(it) {
    close();
    if (it.run) return it.run();
    if (it.file === here()) return it.steps && runSteps(it.steps);
    try {
      if (it.steps) sessionStorage.setItem(GO_KEY, JSON.stringify({ file: it.file, steps: it.steps, t: Date.now() }));
      else sessionStorage.removeItem(GO_KEY);
    } catch (e) {}
    location.href = it.file;
  }
  function resume() {
    let g = null;
    try { g = JSON.parse(sessionStorage.getItem(GO_KEY)); sessionStorage.removeItem(GO_KEY); } catch (e) {}
    if (g && g.file === here() && Date.now() - g.t < 30000) runSteps(g.steps);
  }

  // ── หน้าต่าง ──
  const CSS = `
#tph-cmdk { width: min(620px, calc(100vw - 24px)); max-width: none; margin: 10vh auto auto; padding: 0; border: 0; border-radius: 16px; overflow: hidden;
  background: #fff; color: #203D2C; box-shadow: 0 24px 64px rgba(18,66,40,.35); font: 400 15px 'Noto Sans Thai', 'Sarabun', sans-serif; }
#tph-cmdk::backdrop { background: rgba(18,66,40,.35); }
#tph-cmdk input { display: block; width: 100%; box-sizing: border-box; border: 0; border-bottom: 1px solid #DCE6DF; border-radius: 0; margin: 0; padding: 16px 20px; font: inherit; font-size: 18px; background: #fff; color: inherit; outline: none; }
#tph-cmdk ul { list-style: none; margin: 0; padding: 8px; max-height: min(52vh, 420px); overflow-y: auto; }
#tph-cmdk li { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 10px; cursor: pointer; }
#tph-cmdk li b { font-weight: 600; }
#tph-cmdk li span { color: #5A6E62; font-size: 13px; text-align: right; }
#tph-cmdk li[aria-selected=true] { background: #EDF4EF; box-shadow: inset 3px 0 #C49A22; }
#tph-cmdk .none { padding: 20px; text-align: center; color: #5A6E62; }
#tph-cmdk .foot { border-top: 1px solid #DCE6DF; padding: 8px 20px; font-size: 12px; color: #5A6E62; }
#tph-cmdk-btn { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 4px 12px; border: 1px solid #DCE6DF; border-radius: 10px; background: #F4F7F5; color: #5A6E62; font: 500 13px 'Noto Sans Thai', 'Sarabun', sans-serif; cursor: pointer; white-space: nowrap; }
#tph-cmdk-btn:hover { background: #EDF4EF; color: #1A5E38; }
#tph-cmdk-btn kbd { font: inherit; font-size: 11px; border: 1px solid #DCE6DF; border-radius: 5px; padding: 0 5px; background: #fff; }
@media (max-width: 1100px) { #tph-cmdk-btn kbd { display: none; } }
@media (max-width: 760px) { #tph-cmdk-btn { display: none; } }   /* มือถือไม่มี Ctrl และหัวขึ้นแถวใหม่ */
@media print { #tph-cmdk, #tph-cmdk-btn { display: none !important; } }`;
  let dlg = null, inp, ul, items = [], shown = [], sel = 0;
  function build() {
    dlg = document.createElement('dialog'); dlg.id = 'tph-cmdk'; dlg.setAttribute('aria-label', 'ค้นหาหน้าและคำสั่ง');
    dlg.innerHTML = '<input type="text" role="combobox" aria-expanded="true" aria-controls="tph-cmdk-list" aria-label="ค้นหาหน้าและคำสั่ง" placeholder="ไปที่… เช่น ยากลับบ้าน, DRP, วัคซีน" autocomplete="off" spellcheck="false">'
      + '<ul id="tph-cmdk-list" role="listbox"></ul><div class="none" role="status" hidden>ไม่พบ — ลองใช้คำสั้นลง</div><div class="foot">↑↓ เลือก · Enter เปิด · Esc ปิด · ไม่ได้ค้นชื่อหรือ HN คนไข้</div>';
    document.body.appendChild(dlg);
    inp = dlg.querySelector('input'); ul = dlg.querySelector('ul');
    inp.addEventListener('input', () => { sel = 0; draw(); });
    dlg.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark(); } }
      else if (e.key === 'Enter') { e.preventDefault(); if (shown[sel]) go(shown[sel]); }
      e.stopPropagation();   // ไม่ให้คีย์ลัดของหน้าทำงานตอนพิมพ์ค้นหา
      if (isHotkey(e)) { e.preventDefault(); close(); }
    });
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    ul.addEventListener('click', e => { const li = e.target.closest('li'); if (li) go(shown[+li.dataset.i]); });
  }
  function draw() {
    shown = search(items, inp.value);
    ul.textContent = '';
    shown.forEach((it, i) => {
      const li = document.createElement('li'); li.id = 'tph-cmdk-' + i; li.dataset.i = i; li.setAttribute('role', 'option');
      const b = document.createElement('b'); b.textContent = it.title;
      const s = document.createElement('span'); s.textContent = it.parent;
      li.append(b, s); ul.appendChild(li);
    });
    dlg.querySelector('.none').hidden = shown.length > 0;
    mark();
  }
  function mark() {
    [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === sel)));
    const li = ul.children[sel];
    if (li) { li.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', li.id); } else inp.removeAttribute('aria-activedescendant');
  }
  function open() {
    if (!has('tph_auth_v1') && !(has('tph_ins_auth_v1') && INS_ONLY.test(here()))) return false;
    if (!dlg) build();
    if (dlg.open) return true;
    items = catalog(); sel = 0; inp.value = ''; dlg.showModal(); draw(); inp.focus();
    return true;
  }
  function close() { if (dlg && dlg.open) dlg.close(); }
  const isHotkey = e => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || (!e.code && /^[kา]$/i.test(e.key)));

  const framed = window.top !== window;   // night-meds ในกรอบของ rx-sticker → เปิดที่หน้าแม่
  document.addEventListener('keydown', e => {
    if (!isHotkey(e)) return;
    let ok = false;
    if (framed) { try { ok = window.parent.TphCmdk.open(); } catch (x) {} } else ok = open();
    if (ok) e.preventDefault();
  });

  function start() {
    if (framed) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const right = document.querySelector('.tph-hd-right');
    if (right) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'tph-cmdk-btn'; b.title = 'ค้นหาหน้าและคำสั่ง (Ctrl+K)';
      b.innerHTML = 'ค้นหา <kbd>Ctrl K</kbd>'; b.addEventListener('click', open);
      right.prepend(b);
    }
    setTimeout(resume, 0);   // หลังโค้ด DOMContentLoaded ของหน้า (ที่ตั้งแท็บเริ่มต้น) ทำงานแล้ว
  }
  document.readyState === 'complete' ? start() : window.addEventListener('load', start);

  window.TphCmdk = { open, close, search: q => search(catalog(), q).map(i => i.title), PAGES };
})();
