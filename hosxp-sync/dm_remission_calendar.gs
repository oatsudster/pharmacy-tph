// Google Apps Script — รับนัดคลินิก DM remission จาก dm_remission_calendar.py แล้วลง Google Calendar (2026-12-17)
// วิธีติดตั้ง (ครั้งเดียว): script.google.com → New project → วางไฟล์ %LOCALAPPDATA%\HOSxPBridge\dm-calendar.gs
// (สำเนานี้ที่ใส่ key แล้ว) → Deploy → New deployment → Web app: Execute as = Me, Who has access = Anyone
// → อนุญาตสิทธิ์ Calendar → คัดลอก URL .../exec ใส่ "url" ใน %LOCALAPPDATA%\HOSxPBridge\dm-calendar.json
// แตะเฉพาะ event ในปฏิทินหลักที่ชื่อขึ้นต้น title ที่ส่งมา ("คลินิก DM remission")

var KEY = '__DM_CAL_KEY__';
var REMIND_MIN = [10080, 1440, 60];   // ล่วงหน้า 1 สัปดาห์ / 1 วัน / 1 ชั่วโมง

function at_(date, hhmm) { return new Date(date + 'T' + hhmm + ':00+07:00'); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  var p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  if (!p || p.key !== KEY) return out_({ ok: false, error: 'bad key' });
  var title = String(p.title || '');
  if (title.length < 5) return out_({ ok: false, error: 'bad title' });
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var cal = CalendarApp.getDefaultCalendar();
    var ours = function (ev) { return ev.getTitle().indexOf(title) === 0; };
    var want = {}, n = { created: 0, updated: 0, deleted: 0 };
    (p.events || []).forEach(function (x) {
      want[x.date] = true;
      var start = at_(x.date, x.start), end = at_(x.date, x.end);
      var evs = cal.getEventsForDay(at_(x.date, '12:00')).filter(ours);
      var ev = evs[0];
      for (var i = 1; i < evs.length; i++) { evs[i].deleteEvent(); n.deleted++; }   // ซ้ำในวันเดียวกัน
      if (!ev) {
        ev = cal.createEvent(x.title, start, end, { description: x.description, location: 'รพ.ถ้ำพรรณรา' });
        ev.setVisibility(CalendarApp.Visibility.PRIVATE);
        n.created++;
      } else {
        if (ev.getTitle() !== x.title) ev.setTitle(x.title);
        ev.setDescription(x.description);
        if (ev.getStartTime().getTime() !== start.getTime() || ev.getEndTime().getTime() !== end.getTime()) ev.setTime(start, end);
        n.updated++;
      }
      ev.removeAllReminders();
      REMIND_MIN.forEach(function (m) { ev.addPopupReminder(m); });
    });
    // วันที่ไม่มีนัดเหลือแล้ว (เลื่อน/ยกเลิก) → ลบ event ของเรา ตั้งแต่วันนี้ไป 2 ปี
    var from = at_(p.from, '00:00'), to = new Date(from.getTime() + 730 * 86400000);
    cal.getEvents(from, to).filter(ours).forEach(function (ev) {
      var d = Utilities.formatDate(ev.getStartTime(), 'Asia/Bangkok', 'yyyy-MM-dd');
      if (!want[d]) { ev.deleteEvent(); n.deleted++; }
    });
    n.ok = true;
    return out_(n);
  } finally {
    lock.releaseLock();
  }
}
