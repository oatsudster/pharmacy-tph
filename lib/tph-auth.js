/* login ของฐานข้อมูล (F01, 2026-12-23) — บัญชีตามบทบาทใน Firebase Auth · โหลดต่อจาก firebase-auth-compat ก่อนโค้ดของหน้า
 *
 * MODE  'off'      ยังไม่ใช้ — ทุกอย่างทำงานแบบเดิม (PIN) ไม่เรียก Firebase Auth เลย
 *       'soft'     ชวน login (กด "ภายหลัง" ได้ เตือนอีกวันถัดไป) ใช้ช่วงที่ rules เดิมยังเปิด · PIN เดิมยังใช้ได้
 *       'required' ต้อง login — เปลี่ยนพร้อมกับ deploy firestore.rules.next
 * รหัสผ่านอยู่ใน Firebase เท่านั้น ห้ามใส่ในโค้ด · เครื่องจำ login ไว้จนกดออก
 * หน้าเว็บกันได้แค่หน้าจอ ตัวกันจริงคือ firestore rules
 */
(function () {
  if (window.TphAuth) return;
  const MODE = 'off';
  const DOMAIN = '@pharmacy-tph.firebaseapp.com';
  const PROJECT = 'pharmacy-tph';
  const NAMES = { pharm: 'ห้องยา', ins: 'งานประกัน', nurse: 'พยาบาล' };
  const SNOOZE = 'tph_fbauth_later';
  const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
  // หน้าที่บทบาทอื่นใช้ได้ด้วย — หน้าอื่นทั้งหมด = ห้องยา
  const ROLES = { insurance: ['ins', 'pharm'], 'insurance-audit': ['ins', 'pharm'], 'admin-error-ipd': ['nurse', 'pharm'] }[page] || ['pharm'];
  const on = MODE !== 'off' && !!window.firebase && !!firebase.auth;
  const roleOf = u => u && u.email && u.email.endsWith(DOMAIN) ? u.email.slice(0, -DOMAIN.length) : null;

  // ต้องเริ่ม Auth ทันทีหลัง initializeApp ก่อน Firestore ส่งคำขอแรก ไม่งั้นคำขอแรกไปแบบไม่มีตัวตน
  if (on) {
    const init = firebase.initializeApp;
    firebase.initializeApp = function (cfg, name) {
      const app = init.apply(firebase, arguments);
      if (!name && cfg && cfg.projectId === PROJECT) watch(app);
      return app;
    };
  }
  function watch(app) {
    app.auth().onAuthStateChanged(u => {
      if (ROLES.includes(roleOf(u))) { hide(); return; }
      if (page === 'insurance-login' || (page === 'index' && !localStorage.getItem('tph_auth_v1'))) return;   // หน้านั้นมีช่องใส่รหัสอยู่แล้ว
      ask();
    });
  }
  // คืน 'ok' | 'wrong' (รหัสผิด) | 'busy' (ลองบ่อยเกิน) | 'net' (ต่อไม่ได้/ยังไม่เปิดบัญชี)
  async function login(password, roles) {
    if (!on) return 'net';
    if (!firebase.apps.length) return 'net';
    for (const role of roles || ROLES) {
      try { await firebase.auth().signInWithEmailAndPassword(role + DOMAIN, password); return 'ok'; } catch (e) {
        const c = e && e.code || '';
        if (c === 'auth/too-many-requests') return 'busy';
        if (!/wrong-password|invalid-credential|invalid-login|user-not-found|user-disabled|internal-error|missing-password/.test(c)) return 'net';
      }
    }
    return 'wrong';
  }
  const MSG = { wrong: '❌ รหัสไม่ถูกต้อง', busy: '🔒 ลองผิดหลายครั้ง กรุณารอสักครู่แล้วลองใหม่', net: '⚠️ ต่อระบบ login ไม่ได้ — ตรวจอินเทอร์เน็ตแล้วลองใหม่' };
  async function signOut() {
    if (!on || !firebase.apps.length) return;
    await Promise.race([firebase.auth().signOut().catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
  }

  let box = null;
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  function hide() { if (box) { box.remove(); box = null; } }
  function ask() {
    if (box) return;
    if (MODE === 'soft') { try { if (localStorage.getItem(SNOOZE) === today()) return; } catch (e) {} }
    box = document.createElement('dialog'); box.id = 'tph-auth';
    box.innerHTML = `<style>#tph-auth{border:0;border-radius:16px;padding:28px;width:min(360px,calc(100vw - 32px));box-sizing:border-box;text-align:center;color:#203D2C;font:15px 'Noto Sans Thai','Sarabun',sans-serif;box-shadow:0 24px 64px rgba(18,66,40,.4)}
#tph-auth::backdrop{background:rgba(18,66,40,.55)}#tph-auth h2{font-size:18px;margin:0 0 6px}#tph-auth p{margin:0 0 16px;font-size:13px;color:#5A6E62}
#tph-auth input{width:100%;box-sizing:border-box;padding:12px;font:inherit;font-size:18px;text-align:center;border:2px solid #DCE6DF;border-radius:10px}
#tph-auth .er{min-height:20px;margin:8px 0;font-size:13px;font-weight:600;color:#B43D37}#tph-auth button{width:100%;padding:12px;font:inherit;font-weight:700;border:0;border-radius:10px;cursor:pointer}
#tph-auth .go{background:#1A5E38;color:#fff}#tph-auth .later{background:none;color:#5A6E62;font-weight:500;margin-top:6px}</style>
<form><h2>ยืนยันเครื่องนี้ครั้งเดียว</h2><p>ใส่รหัส${ROLES.map(r => NAMES[r]).join(' หรือ ')} — เครื่องจะจำไว้จนกว่าจะกดออก</p>
<input type="password" autocomplete="current-password" aria-label="รหัสผ่าน"><div class="er" role="alert"></div><button class="go">ยืนยัน</button>${MODE === 'soft' ? '<button type="button" class="later">ภายหลัง</button>' : ''}</form>`;
    const inp = box.querySelector('input'), er = box.querySelector('.er'), go = box.querySelector('.go'), later = box.querySelector('.later');
    // Chrome ให้ Esc ครั้งที่สองปิด dialog ได้แม้ preventDefault → เปิดกลับ
    if (MODE === 'required') { box.addEventListener('cancel', e => e.preventDefault()); box.addEventListener('close', () => { if (box && box.isConnected) { box.showModal(); inp.focus(); } }); }
    if (later) later.addEventListener('click', () => { try { localStorage.setItem(SNOOZE, today()); } catch (e) {} hide(); });
    box.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); if (!inp.value || go.disabled) return;
      go.disabled = true; er.textContent = '';
      const r = await login(inp.value);
      if (r === 'ok') { location.reload(); return; }   // เริ่มฟังข้อมูลใหม่ทั้งหน้าด้วยตัวตนที่ถูกต้อง
      go.disabled = false; er.textContent = MSG[r]; inp.value = ''; inp.focus();
    });
    const show = () => { if (box && !box.isConnected) { document.body.appendChild(box); box.showModal(); inp.focus(); } };
    document.body && document.readyState !== 'loading' ? show() : addEventListener('DOMContentLoaded', show);
  }
  window.TphAuth = { mode: MODE, on, login, signOut, MSG };
})();
