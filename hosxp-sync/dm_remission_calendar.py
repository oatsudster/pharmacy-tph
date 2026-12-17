"""นัดคลินิก DM remission → Google Calendar อัตโนมัติ (ผู้ใช้ขอ 2026-12-17)

อ่านนัดคลินิก NCDs remission (oapp.clinic='032') ที่ยังไม่ถึงวันและไม่ถูกยกเลิก จาก HOSxP (SELECT อย่างเดียว)
รวมเป็น 1 event ต่อวันนัด (ชื่อ "คลินิก DM remission (N ราย)" + รายชื่อ HN/ชื่อ/lab ที่สั่งในรายละเอียด)
แล้วส่งให้ Google Apps Script (hosxp-sync/dm_remission_calendar.gs) ที่ deploy เป็น Web app ในบัญชี Google ของผู้ใช้
Apps Script สร้าง/แก้ event ให้ตรงกับ HOSxP และลบ event วันที่ไม่มีนัดเหลือแล้ว (เฉพาะ event ชื่อขึ้นต้น "คลินิก DM remission")

ส่งเฉพาะเมื่อรายการนัดเปลี่ยน (เทียบกับ state) — หรือ --force
  python dm_remission_calendar.py          # Task Scheduler "TPH DM Remission Calendar"
  python dm_remission_calendar.py --dry    # แสดงสิ่งที่จะส่ง ไม่ส่ง
ตั้งค่า: %LOCALAPPDATA%\\HOSxPBridge\\dm-calendar.json = { "url": "https://script.google.com/macros/s/.../exec", "key": "..." }
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import secrets
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hosxp_monthly_sync as hx  # noqa: E402  (db.json / log ร่วมกัน)

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(hx.HOME, 'dm-calendar.json')
STATE_FILE = os.path.join(hx.HOME, 'dm-calendar-state.json')
GS_TEMPLATE = os.path.join(HERE, 'dm_remission_calendar.gs')
GS_FILLED = os.path.join(hx.HOME, 'dm-calendar.gs')
hx.LOG_FILE = os.path.join(hx.HOME, 'dm-calendar.log')
log = hx.log
s = hx.s

DM_CLINIC = '032'
TITLE = 'คลินิก DM remission'


def load_json(path, default):
    try:
        with open(path, encoding='utf-8-sig') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, obj):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def fetch(db):
    return hx.q(db, "SELECT a.hn, CONCAT(IFNULL(p.pname,''),IFNULL(p.fname,''),' ',IFNULL(p.lname,'')) AS nm, "
                    "a.nextdate, a.nexttime, a.note FROM oapp a LEFT JOIN patient p ON p.hn=a.hn "
                    "WHERE a.clinic=%s AND a.nextdate>=CURDATE() AND (a.oapp_status_id IS NULL OR a.oapp_status_id=1) "
                    "ORDER BY a.nextdate, a.hn", (DM_CLINIC,))


def lab_of(note):
    """ "F/U DM remission 28 ธค 69+lab DM, K" → "lab DM, K" — ส่วนหลัง + คือ lab ที่สั่ง"""
    note = (note or '').strip()
    if '+' in note:
        return note.split('+', 1)[1].strip()
    return note.replace('F/U DM remission', '').strip()


def hhmm(v):
    """oapp.nexttime มาจาก pymysql เป็น timedelta (8:00:00) — ทำเป็น "08:00"; ว่าง/0 = 08:00"""
    if isinstance(v, dt.timedelta):
        m = int(v.total_seconds()) // 60
        return f'{m // 60:02d}:{m % 60:02d}' if m else '08:00'
    if isinstance(v, dt.time):
        return v.strftime('%H:%M')
    parts = str(v or '').split(':')
    if len(parts) >= 2 and parts[0].isdigit() and parts[1].isdigit() and (int(parts[0]) or int(parts[1])):
        return f'{int(parts[0]):02d}:{int(parts[1]):02d}'
    return '08:00'


def th_date(iso):
    d = dt.date.fromisoformat(iso)
    m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][d.month - 1]
    return f'{d.day} {m} {(d.year + 543) % 100:02d}'


def build_events(rows):
    by_date = {}
    for r in rows:
        date = s(r['nextdate'])
        t = hhmm(r['nexttime'])
        e = by_date.setdefault(date, {'date': date, 'start': t, 'patients': {}})
        e['start'] = min(e['start'], t)
        e['patients'][r['hn']] = {'hn': r['hn'], 'name': (r['nm'] or '').strip(), 'lab': lab_of(r['note'])}
    events = []
    for date in sorted(by_date):
        e = by_date[date]
        pts = list(e['patients'].values())
        lines = [f"{i}. HN {p['hn']} {p['name']}" + (f" — {p['lab']}" if p['lab'] else '') for i, p in enumerate(pts, 1)]
        events.append({'date': date, 'start': e['start'], 'end': '12:00' if e['start'] < '12:00' else e['start'],
                       'title': f'{TITLE} ({len(pts)} ราย)',
                       'description': f"นัด F/U คลินิก NCDs remission (HOSxP clinic {DM_CLINIC}) วันที่ {th_date(date)} เวลา {e['start']}\n\n"
                                      + '\n'.join(lines)
                                      + f"\n\nอัปเดตอัตโนมัติจาก HOSxP {dt.datetime.now():%d/%m/%Y %H:%M} — บันทึก visit ที่หน้า dm-remission.html",
                       'hns': [p['hn'] for p in pts]})
    return events


def ensure_config():
    """ครั้งแรก: สร้าง key + ไฟล์ Apps Script ที่ใส่ key แล้ว ให้ผู้ใช้วางใน script.google.com"""
    cfg = load_json(CONFIG_FILE, {})
    if not cfg.get('key'):
        cfg['key'] = secrets.token_urlsafe(24)
        cfg.setdefault('url', '')
        save_json(CONFIG_FILE, cfg)
    with open(GS_TEMPLATE, encoding='utf-8') as f:
        gs = f.read().replace('__DM_CAL_KEY__', cfg['key'])
    with open(GS_FILLED, 'w', encoding='utf-8') as f:
        f.write(gs)
    return cfg


def post(url, payload):
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    # Apps Script รัน doPost แล้ว 302 ไปหน้าผลลัพธ์ — urllib ตามไปด้วย GET ได้ผลเป็น JSON
    req = urllib.request.Request(url, data=body, method='POST',
                                 headers={'Content-Type': 'application/json', 'User-Agent': 'tph-dm-calendar/1.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry', action='store_true', help='แสดงสิ่งที่จะส่ง ไม่ส่ง')
    ap.add_argument('--force', action='store_true', help='ส่งแม้รายการนัดไม่เปลี่ยน')
    args = ap.parse_args()
    cfg = ensure_config()

    db = hx.db_connect()
    try:
        rows = fetch(db)
    finally:
        db.close()
    events = build_events(rows)
    sig = hashlib.sha256(json.dumps([[e['date'], e['start'], e['description'].rsplit('\n\n', 1)[0]] for e in events],
                                    ensure_ascii=False).encode('utf-8')).hexdigest()
    if args.dry:
        print(json.dumps(events, ensure_ascii=False, indent=1))
        return
    state = load_json(STATE_FILE, {})
    if not cfg.get('url'):
        log(f'ยังไม่ได้ใส่ url ใน {CONFIG_FILE} — deploy {GS_FILLED} เป็น Web app ก่อน')
        return
    if state.get('sig') == sig and not args.force:
        log(f'นัดไม่เปลี่ยน ({len(events)} วัน)')
        return
    res = post(cfg['url'], {'key': cfg['key'], 'title': TITLE, 'from': dt.date.today().isoformat(), 'events': events})
    if not res.get('ok'):
        log(f'Apps Script ตอบผิดพลาด: {res}')
        sys.exit(1)
    new = sorted({hn for e in events for hn in e['hns']} - set(state.get('hns', [])))
    log(f"ส่งแล้ว {len(events)} วัน: สร้าง {res.get('created', 0)} แก้ {res.get('updated', 0)} ลบ {res.get('deleted', 0)}"
        + (f" · นัดใหม่ HN {', '.join(new)}" if state.get('hns') is not None and new else ''))
    save_json(STATE_FILE, {'sig': sig, 'hns': sorted({hn for e in events for hn in e['hns']}),
                           'at': dt.datetime.now().isoformat(timespec='seconds')})


if __name__ == '__main__':
    main()
