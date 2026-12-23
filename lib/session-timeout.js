/**
 * ออกจากระบบ (ปุ่ม 🔒 ออก ทุกหน้า → window.tphLogout)
 * เดิมไฟล์นี้ logout อัตโนมัติเมื่อไม่ได้ใช้งาน 30 นาที (เตือน 2 นาทีก่อน) แล้วต้องใส่รหัสผ่านใหม่
 * — ยกเลิกตามที่ผู้ใช้ขอ 2026-12-18: ไม่มีการหมดเวลาแล้ว ออกจากระบบเฉพาะตอนกดปุ่มออกเอง
 * tphSessionWatch / tphSessionActivity ยังคงไว้ (หน้าเดิมเรียกใช้) แต่ไม่ทำอะไร
 */
(function () {
  const AUTH_KEY    = 'tph_auth_v1';
  const LOGOUT_PAGE = 'index.html';
  const ADMIN_UNLOCK_KEY = 'tph_admin_unlock_v1';   // lib/admin-gate.js

  // หน้าที่ใช้ PIN อื่นด้วย (เช่น หน้างานประกัน) กำหนด <meta name="tph-logout" content="insurance-login.html">
  // ออกจากระบบ = ล้างสิทธิ์ทั้งหมดของแท็บนี้ด้วย (สิทธิ์แอดมินที่ปลดล็อกไว้ใน sessionStorage) — login ใหม่ต้องยืนยันแอดมินใหม่
  // ไม่ล้างข้อมูลที่รอส่ง (คิว ClinicStore ฯลฯ ใน localStorage) เพื่อไม่ให้งานที่ยังไม่ซิงค์หาย
  function doLogout() {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem('tph_ins_auth_v1');
    try { sessionStorage.removeItem(ADMIN_UNLOCK_KEY); } catch (e) {}
    const m = document.querySelector('meta[name="tph-logout"]');
    const leave = () => location.replace(m ? m.content : LOGOUT_PAGE);
    // ออกจากบัญชีฐานข้อมูลด้วย ไม่งั้นคนถัดไปบนเครื่องร่วมยังอ่านข้อมูลได้ (lib/tph-auth.js)
    if (window.TphAuth && TphAuth.on) TphAuth.signOut().then(leave); else leave();
  }

  window.tphLogout = doLogout;
  window.tphSessionWatch = function () {};
  window.tphSessionActivity = function () {};
})();
