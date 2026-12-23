// Webhook รับคำสั่งจาก Telegram แล้วตอบข้อมูลยาใกล้หมดอายุ
// Deploy บน Cloudflare Workers — ดูขั้นตอนใน README.md
//
// คำสั่งที่รองรับ:
//   /check          สั่งรัน workflow expiry-telegram-notify.yml ทันที (สรุปยาใกล้หมดอายุ ≤90 วันทั้งหมด)
//   /search <ชื่อยา>  ค้นหายาตามชื่อ ตอบทันทีจากข้อมูลสด (ไม่ผ่าน workflow)
//   /monthly        (เฉพาะแชทงานโรงพยาบาล TASKS_CHAT_ID) รายการส่ง HRMS / SKYNET ประจำเดือน (cron ส่งเองทุกวันที่ 1)
//   /help           แสดงคำสั่งทั้งหมด
//
// POST /pc-report (X-Report-Key): รายงานตรวจระบบทุกเช้าจากเครื่อง รพ. → TASKS_CHAT_ID (daily_audit.py)
// Cron */5 นาที: แจ้งเอกสารใหม่ในหน้า insurance-audit เข้าแชทส่วนตัว TASKS_CHAT_ID (auditUploadsNotify) — ไม่เข้ากลุ่มห้องยา
// Cron trigger (wrangler.toml) สั่งรัน workflow เดียวกันทุกวัน 08:30 น. ไทย —
// ใช้แทน schedule ของ GitHub Actions ที่ดีเลย์ไม่แน่นอน (บางวันช้าไปถึงเที่ยง-บ่ายโมง)
// วันที่ 1 ของเดือน cron เดียวกันส่งข้อความเตือนลงข้อมูลเดือนที่แล้วใน HRMS และ SKYNET ด้วย (monthlyReminder)

const FIREBASE_API_KEY = 'AIzaSyDHiTSM7fz1FihDLyb_QxLGheo_6CuNXIE';
const PROJECT_ID = 'pharmacy-tph';
const DOC_PATH = 'pharmacy_tph/expiry_tracker';
const TRACKER_URL = 'https://tph-pharmacy.pages.dev/expiry-tracker';
const TELEGRAM_MAX_LEN = 4000;
const CHECK_COOLDOWN_MS = 60 * 1000; // กันสแปม /check — ห่างกันอย่างน้อย 1 นาที

// ── /med: ค้นประวัติยาเดิม + วันนัดจาก HOSxP นอกเวลา (2026-11-27) ──
// ใช้ได้เฉพาะแชทส่วนตัว TASKS_CHAT_ID — คำขอเข้าคิวใน Durable Object (MedQueue) เครื่องใน รพ.
// (hosxp-sync/med_remote.py) มาถามคิวเองทุก 4 วิ ด้วย X-Report-Key = PC_REPORT_KEY แล้วส่งผลกลับ /med/result
// ผลค้นลบเองหลัง 1 ชม. (cron */5) — DO เก็บแค่คำค้น/HN ไว้เป็น log ไม่เก็บรายการยา
const MED_TTL_MS = 60 * 60 * 1000;
const MED_OFFLINE_MS = 60 * 1000;

export class MedQueue {
  constructor(state) { this.st = state.storage; }
  async fetch(request) {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await request.json() : {};
    const now = Date.now();
    if (url.pathname === '/enqueue') {
      const jobs = (await this.st.get('jobs')) || [];
      const job = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, chat: body.chat, q: body.q, ts: now };
      jobs.push(job);
      await this.st.put('jobs', jobs.slice(-20));
      return Response.json({ job, lastPoll: (await this.st.get('lastPoll')) || 0 });
    }
    if (url.pathname === '/poll') {
      await this.st.put('lastPoll', now);
      const jobs = ((await this.st.get('jobs')) || []).filter((j) => now - j.ts < 10 * 60 * 1000);
      await this.st.put('jobs', []);
      return Response.json({ jobs });
    }
    if (url.pathname === '/log') {
      const log = (await this.st.get('log')) || [];
      log.push({ ts: now, q: body.q, hn: body.hn || '' });
      await this.st.put('log', log.slice(-500));
      if (body.messageIds && body.messageIds.length) {
        const del = (await this.st.get('del')) || [];
        for (const m of body.messageIds) del.push({ chat: body.chat, m, at: now + MED_TTL_MS });
        await this.st.put('del', del);
      }
      return Response.json({ ok: true });
    }
    if (url.pathname === '/due') {   // ข้อความผลค้นที่ครบ 1 ชม. แล้ว (cron */5 เรียก)
      const del = (await this.st.get('del')) || [];
      await this.st.put('del', del.filter((d) => d.at > now));
      return Response.json({ due: del.filter((d) => d.at <= now), lastPoll: (await this.st.get('lastPoll')) || 0 });
    }
    return new Response('not found', { status: 404 });
  }
}

function medStub(env) { return env.MED_QUEUE.get(env.MED_QUEUE.idFromName('main')); }
async function medCall(env, path, body) {
  const res = await medStub(env).fetch(`https://med${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  return res.json();
}

async function handleMed(env, chatId, arg) {
  if (!arg) {
    await replyTelegram(env, chatId, '💊 <b>/med</b> ตามด้วย HN, เลขบัตรประชาชน 13 หลัก หรือ ชื่อ สกุล\nเช่น <code>/med 4700684</code> · <code>/med สมชาย ใจดี</code>');
    return;
  }
  const { lastPoll } = await medCall(env, '/enqueue', { chat: chatId, q: arg.slice(0, 80) });
  const ago = Date.now() - lastPoll;
  if (ago > MED_OFFLINE_MS) {
    const when = lastPoll ? new Date(lastPoll + 7 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16) : 'ไม่เคย';
    await replyTelegram(env, chatId, `⚠️ เครื่องใน รพ. ไม่ได้ติดต่อมา ${lastPoll ? 'ตั้งแต่ ' + when + ' น.' : '(ยังไม่เคยติดต่อ)'}\nคำขอเก็บไว้ในคิว 10 นาที — ถ้าเครื่องกลับมาจะตอบเอง`);
  }
}

async function medPoll(request, env) {
  if (!env.PC_REPORT_KEY || request.headers.get('X-Report-Key') !== env.PC_REPORT_KEY) return new Response('forbidden', { status: 403 });
  return Response.json(await medCall(env, '/poll'));
}

async function medResult(request, env) {
  if (!env.PC_REPORT_KEY || request.headers.get('X-Report-Key') !== env.PC_REPORT_KEY) return new Response('forbidden', { status: 403 });
  let b;
  try { b = await request.json(); } catch { return new Response('bad json', { status: 400 }); }
  const chat = String(b.chat || '');
  if (!chat || chat !== String(env.TASKS_CHAT_ID)) return new Response('bad chat', { status: 400 });
  const text = String(b.text || '').trim() || '(ไม่มีผล)';
  // แบ่งข้อความตามบรรทัดให้ไม่เกินขนาดของ Telegram — ส่งเป็นข้อความธรรมดา copy ไปวางในไลน์ได้ทันที
  const chunks = [];
  let cur = '';
  for (const line of text.split('\n')) {
    if (cur && (cur.length + line.length + 1) > TELEGRAM_MAX_LEN) { chunks.push(cur); cur = ''; }
    cur += (cur ? '\n' : '') + line;
  }
  if (cur) chunks.push(cur);
  const ids = [];
  for (const c of chunks) {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: c, disable_web_page_preview: true }),
    }).then((x) => x.json()).catch(() => null);
    if (r && r.ok) ids.push(r.result.message_id);
  }
  await medCall(env, '/log', { chat, q: b.q || '', hn: b.hn || '', messageIds: b.hn ? ids : [] });
  return Response.json({ ok: true, sent: ids.length });
}

async function medCleanup(env) {
  const { due } = await medCall(env, '/due');
  for (const d of due) {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/deleteMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: d.chat, message_id: d.m }),
    }).catch(() => {});
  }
}

export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/med/poll') return medPoll(request, env);
    if (request.method !== 'POST') return new Response('OK');
    if (pathname === '/pc-report') return pcReport(request, env);
    if (pathname === '/med/result') return medResult(request, env);

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('OK');
    }

    const msg = update.message;
    if (!msg || typeof msg.text !== 'string') return new Response('OK');

    const chatId = String(msg.chat.id);
    if (chatId !== env.ALLOWED_CHAT_ID) {
      // แชทอื่น (เช่นแชทส่วนตัวของผู้ดูแล) ตอบแค่ /chatid หรือ /start — บอกเลข chat id ไว้ตั้งเป็น TASKS_CHAT_ID
      const c = msg.text.trim().split(/[\s@]/)[0];
      if (c === '/chatid' || c === '/start') {
        await replyTelegram(env, chatId, `chat id ของแชทนี้: <code>${escTg(chatId)}</code>` +
          (chatId === env.TASKS_CHAT_ID ? '\n✅ แชทนี้คือแชทงานโรงพยาบาล (เอกสาร insurance-audit, HRMS/SKYNET) — /monthly ใช้ได้\n💊 /med HN | เลขบัตร 13 หลัก | ชื่อ สกุล — ค้นยาเดิม + วันนัดจาก HOSxP' : ''));
      } else if (c === '/monthly' && chatId === env.TASKS_CHAT_ID) {
        await replyTelegram(env, chatId, monthlyReminder(new Date(), true));
      } else if (/^\/med(_\d+)?$/.test(c) && chatId === env.TASKS_CHAT_ID && msg.chat.type === 'private'
                 && String(msg.from && msg.from.id) === chatId) {
        // /med <คำค้น> หรือแตะ /med_4700684 จากรายชื่อที่ค้นด้วยชื่อ
        const t = msg.text.trim();
        const arg = c.includes('_') ? c.split('_')[1] : t.slice(t.indexOf(' ') === -1 ? t.length : t.indexOf(' ') + 1).trim();
        await handleMed(env, chatId, arg);
      }
      return new Response('OK');
    }

    const raw = msg.text.trim();
    const firstSpace = raw.indexOf(' ');
    const cmd = (firstSpace === -1 ? raw : raw.slice(0, firstSpace)).split('@')[0];
    const arg = firstSpace === -1 ? '' : raw.slice(firstSpace + 1).trim();

    if (cmd === '/check') {
      await handleCheck(env, chatId);
    } else if (cmd === '/search') {
      await handleSearch(env, chatId, arg);
    } else if (cmd === '/annual') {
      await replyTelegram(env, chatId, (await annualDocsReminder(env, new Date(), true)) || '✅ งานเอกสารประจำปี (คบส./วัคซีน) ยังไม่ถึงช่วงเตือน หรือทำครบแล้ว');
    } else if (cmd === '/help') {
      await handleHelp(env, chatId);
    }

    return new Response('OK');
  },

  async scheduled(event, env, ctx) {
    // ทุก 5 นาที: เอกสารใหม่ในหน้า insurance-audit → แชทส่วนตัว (TASKS_CHAT_ID) ไม่ใช่กลุ่มห้องยา
    if (event.cron === AUDIT_CRON) {
      ctx.waitUntil(auditUploadsNotify(env).catch((e) => console.error('audit uploads', e)));
      ctx.waitUntil(medCleanup(env).catch((e) => console.error('med cleanup', e)));
      return;
    }
    ctx.waitUntil(
      dispatchWorkflow(env).then(async (res) => {
        if (!res.ok) {
          console.error('scheduled dispatch failed', res.status, await res.text().catch(() => ''));
        }
      })
    );
    // วันที่ 1 ของเดือน (เวลาไทย) — เตือนส่งข้อมูลเดือนที่แล้วเข้า HRMS และ SKYNET
    // ส่งเข้าแชทงานโรงพยาบาล (TASKS_CHAT_ID) ตั้งแต่ 2026-11-10 — ยังไม่ตั้งค่าก็ส่งกลุ่มห้องยาเหมือนเดิม
    const reminder = monthlyReminder(new Date(event.scheduledTime));
    if (reminder) ctx.waitUntil(replyTelegram(env, env.TASKS_CHAT_ID || env.ALLOWED_CHAT_ID, reminder));
    // งานเอกสารประจำปี (annual-docs.html): เหลือ 14/7/3/1/0 วัน และทุกวันจันทร์ถ้าเลยกำหนด
    ctx.waitUntil(annualDocsReminder(env, new Date(event.scheduledTime)).then((t) => t && replyTelegram(env, env.ALLOWED_CHAT_ID, t)).catch((e) => console.error('annual docs', e)));
  },
};

// ── เอกสารใหม่ในหน้า insurance-audit (งานโรงพยาบาล ไม่ใช่งานห้องยา) ──
// รายการไฟล์ = pharmacy_tph/insurance_audit_docs.files (ทั้งอัปโหลดผ่าน Apps Script และวางลิงก์เอง)
// จำ id ที่เคยเห็นไว้ใน KV 'audit_seen' — รอบแรก (ยังไม่มี key) จำไว้เฉย ๆ ไม่แจ้ง
const AUDIT_CRON = '*/5 * * * *';
const AUDIT_URL = 'https://tph-pharmacy.pages.dev/insurance-audit';
// login ฐานข้อมูล (F01) — secret FB_SYNC_PASSWORD ของบัญชี sync · ไม่ได้ตั้ง = เรียกแบบไม่ login เหมือนเดิม (ใช้ได้จนกว่าจะเปลี่ยน rules)
let fsTok = { v: null, exp: 0 };
async function fsHeaders(env) {
  if (!env.FB_SYNC_PASSWORD) return {};
  if (Date.now() > fsTok.exp) {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FIREBASE_API_KEY, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'sync@pharmacy-tph.firebaseapp.com', password: env.FB_SYNC_PASSWORD, returnSecureToken: true }) });
    if (!r.ok) throw new Error('firebase login: ' + r.status);
    const d = await r.json();
    fsTok = { v: d.idToken, exp: Date.now() + (Number(d.expiresIn) - 300) * 1000 };
  }
  return { Authorization: 'Bearer ' + fsTok.v };
}
async function fsDoc(env, name) {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/pharmacy_tph/${name}?key=${FIREBASE_API_KEY}`, { headers: await fsHeaders(env) });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`firestore ${name}: ${res.status}`);
  return fsFieldsToJs((await res.json()).fields || {});
}
async function auditUploadsNotify(env) {
  if (!env.TASKS_CHAT_ID) return;
  const files = (await fsDoc(env, 'insurance_audit_docs')).files || {};
  const ids = Object.keys(files);
  const raw = await env.RATE_LIMIT.get('audit_seen');
  const seen = new Set(raw ? JSON.parse(raw) : []);
  const fresh = ids.filter((id) => !seen.has(id));
  if (raw && !fresh.length && ids.length === seen.size) return;
  // เขียนก่อนส่ง — Telegram ล่มก็ไม่แจ้งซ้ำทุก 5 นาที
  await env.RATE_LIMIT.put('audit_seen', JSON.stringify(ids));
  if (!raw || !fresh.length) return;
  let topics = {}, metricName = {};
  try {
    const a = JSON.parse((await fsDoc(env, 'insurance_audit')).json || 'null') || {};
    for (const t of a.docs || []) topics[t.id] = t.name;
    for (const m of a.metrics || []) metricName[m.id] = m.name;
  } catch (e) { console.error('audit topics', e); }
  const list = fresh.map((id) => files[id]).sort((x, y) => String(x.at || '').localeCompare(String(y.at || '')));
  const lines = list.map((f) => {
    const t = new Date(f.at || Date.now()).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const ms = (f.metrics || []).map((m) => metricName[m] ? `${m} ${metricName[m]}` : m).join(', ');
    return `📄 <a href="${escTg(f.url).replace(/"/g, '&quot;')}">${escTg(f.name)}</a>\n` +
      `   📁 ${escTg(topics[f.folder] || 'ไม่ระบุเรื่อง')} · 👤 ${escTg(f.by || '-')} · ${escTg(t)}` +
      (f.size ? ` · ${(f.size / 1048576).toFixed(1)} MB` : '') + (ms ? `\n   ตัวชี้วัด ${escTg(ms)}` : '');
  });
  await replyTelegram(env, env.TASKS_CHAT_ID,
    `📥 <b>เอกสารใหม่ใน insurance-audit (${list.length} ไฟล์)</b>\n\n${lines.join('\n\n')}\n\n${AUDIT_URL}`);
}

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

// force = ส่งแม้ไม่ใช่วันที่ 1 (คำสั่ง /monthly) — เดือนที่แจ้งคือเดือนก่อนเดือนปัจจุบัน
function monthlyReminder(now, force) {
  const bkk = new Date(now.getTime() + 7 * 3600 * 1000);   // เวลาไทย UTC+7
  if (!force && bkk.getUTCDate() !== 1) return null;
  const prev = new Date(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth() - 1, 1));
  const month = `${TH_MONTHS[prev.getUTCMonth()]} ${prev.getUTCFullYear() + 543}`;
  return (
    `📅 <b>วันที่ 1 — ส่งข้อมูลเดือน${month}</b>\n\n` +
    '<b>1. HRMS (ความคลาดเคลื่อนทางยา)</b>\n' +
    '• OPD/IPD จาก HOSxP + ER จาก ME Dashboard\n' +
    '• โปรแกรม HRMS เปิดเองที่เครื่องเภสัช 09:00 น. — ตรวจรายการแล้วกด เริ่ม\n\n' +
    '<b>2. SKYNET (อย.)</b>\n' +
    '• ใบสั่งยา OPD / วันนอน IPD / ARV (ช่อง TB กรอกเอง)\n' +
    '• รายงาน ADR ที่ยังไม่ได้ส่ง — โปรแกรม SKYNET ADR Auto Fill\n\n' +
    'ส่งครบแล้วตอบ ✅ ในกลุ่มนี้ได้เลย'
  );
}

const ANNUAL_TASKS = {
  kbs_order: 'คำสั่งแต่งตั้งคณะกรรมการดำเนินงานคุ้มครองผู้บริโภคอำเภอ (งาน คบส.)',
  vac_order: 'คำสั่งแต่งตั้งคณะทำงานบริหารจัดการวัคซีนฯ (งานวัคซีน)',
  vac_plan: 'ทบทวนแผน/ผังเตรียมความพร้อม Cold Chain + ซ้อมแผน (งานวัคซีน)',
};
const TH_MS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
// ตรรกะเดียวกับ status() ใน annual-docs.html (ปีงบ ต.ค.–ก.ย., doneFy = ปีงบที่ทำเสร็จล่าสุด)
async function annualDocsReminder(env, now, force) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/pharmacy_tph/annual_docs?key=${FIREBASE_API_KEY}`;
  const res = await fetch(url, { headers: await fsHeaders(env) });
  if (!res.ok) return null;
  const doc = await res.json();
  const js = doc.fields && doc.fields.json && doc.fields.json.stringValue;
  if (!js) return null;
  const S = JSON.parse(js);
  const bkk = new Date(now.getTime() + 7 * 3600 * 1000);
  const today = Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate());
  const fy = bkk.getUTCFullYear() + 543 + (bkk.getUTCMonth() >= 9 ? 1 : 0);
  const monday = bkk.getUTCDay() === 1;
  const lines = [];
  for (const [id, name] of Object.entries(ANNUAL_TASKS)) {
    const sch = S.schedule && S.schedule[id];
    if (!sch || (sch.doneFy || 0) >= fy) continue;
    const dueY = fy - 543 - (sch.month >= 10 ? 1 : 0);
    const days = Math.round((Date.UTC(dueY, sch.month - 1, sch.day) - today) / 864e5);
    const due = `${sch.day} ${TH_MS[sch.month - 1]} ${dueY + 543}`;
    const lead = Math.max(7, sch.lead || 14);
    if (days < 0 && (monday || force)) lines.push(`⛔ <b>${name}</b>
   เลยกำหนด ${-days} วัน (${due})`);
    else if (days >= 0 && (force ? days <= lead : [lead, 14, 7, 3, 1, 0].includes(days))) lines.push(`⚠️ <b>${name}</b>
   ${days === 0 ? 'ครบกำหนดวันนี้' : 'อีก ' + days + ' วัน'} (${due})`);
  }
  if (!lines.length) return null;
  return `📜 <b>งานเอกสารประจำปีงบ ${fy}</b>

${lines.join('\n\n')}

แก้ไข/พิมพ์ที่หน้า "งานเอกสารประจำปี" แล้วกด ✓ ทำเสร็จแล้ว เพื่อหยุดเตือน
https://tph-pharmacy.pages.dev/annual-docs`;
}

function dispatchWorkflow(env) {
  return fetch(
    `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/actions/workflows/${env.GITHUB_WORKFLOW_FILE}/dispatches`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'expiry-telegram-webhook',
      },
      body: JSON.stringify({ ref: 'main' }),
    }
  );
}

async function handleHelp(env, chatId) {
  const text =
    '🤖 <b>คำสั่งที่ใช้ได้</b>\n\n' +
    '/check — ตรวจสอบยาใกล้หมดอายุทั้งหมดทันที (≤90 วัน)\n' +
    '/search ชื่อยา — ค้นหายาตามชื่อ ดูวันหมดอายุและตำแหน่งเก็บ\n' +
    '/annual — ดูงานเอกสารประจำปี (คำสั่ง คบส./วัคซีน, แผน Cold Chain) ที่ใกล้/เลยกำหนด\n' +
    '/help — แสดงคำสั่งทั้งหมดนี้';
  await replyTelegram(env, chatId, text);
}

async function handleCheck(env, chatId) {
  const lastRun = await env.RATE_LIMIT.get('last_check_ts');
  const now = Date.now();
  if (lastRun && now - Number(lastRun) < CHECK_COOLDOWN_MS) {
    const waitSec = Math.ceil((CHECK_COOLDOWN_MS - (now - Number(lastRun))) / 1000);
    await replyTelegram(env, chatId, `⏳ เพิ่งตรวจสอบไปเมื่อครู่ กรุณารออีก ${waitSec} วินาทีแล้วลองใหม่`);
    return;
  }
  await env.RATE_LIMIT.put('last_check_ts', String(now), { expirationTtl: 120 });

  await replyTelegram(env, chatId, '🔎 กำลังตรวจสอบรายการยาใกล้หมดอายุ รอสักครู่...');

  const dispatchRes = await dispatchWorkflow(env);

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text().catch(() => '');
    console.error('dispatch failed', dispatchRes.status, errText);
    await replyTelegram(env, chatId, `❌ เรียกใช้งานไม่สำเร็จ (HTTP ${dispatchRes.status}) ลองใหม่อีกครั้ง หรือแจ้งผู้ดูแลระบบ`);
  }
}

async function handleSearch(env, chatId, query) {
  if (!query) {
    await replyTelegram(env, chatId, 'พิมพ์ /search ตามด้วยชื่อยา เช่น /search พาราเซตามอล');
    return;
  }

  let rows;
  try {
    const DATA = await loadBaseData();
    const state = await loadFirestoreState(env);
    rows = buildRows(DATA, state);
  } catch (e) {
    console.error('search data load failed', e);
    await replyTelegram(env, chatId, '❌ โหลดข้อมูลยาไม่สำเร็จ ลองใหม่อีกครั้ง');
    return;
  }

  const q = query.toLowerCase();
  const today = todayBangkokISO();
  const matches = rows
    .filter(r => (r.name || '').toLowerCase().includes(q))
    .map(r => ({ ...r, days: daysLeft(today, r.exp) }))
    .sort((a, b) => (a.days ?? 999999) - (b.days ?? 999999));

  if (matches.length === 0) {
    await replyTelegram(env, chatId, `ไม่พบยาที่มีชื่อตรงกับ "${escTg(query)}"`);
    return;
  }

  const shown = matches.slice(0, 20);
  let text = `🔍 พบ ${matches.length} รายการที่ตรงกับ "${escTg(query)}"\n\n`;
  for (const r of shown) {
    const status =
      r.days == null ? 'ไม่ระบุวันหมดอายุ' : r.days < 0 ? `หมดอายุแล้ว ${Math.abs(r.days)} วัน` : `เหลือ ${r.days} วัน`;
    text += `📦 ${escTg(r.box)} — ${escTg(r.name)} (จำนวน ${fmtQty(r.qty)}) — ${status}\n`;
  }
  if (matches.length > shown.length) {
    text += `\n… และอีก ${matches.length - shown.length} รายการ ลองค้นด้วยคำที่เจาะจงกว่านี้`;
  }
  if (text.length > TELEGRAM_MAX_LEN) {
    text = text.slice(0, TELEGRAM_MAX_LEN) + '\n… (ข้อความถูกตัด)';
  }

  await replyTelegram(env, chatId, text);
}

// ── อ่านข้อมูลยาแบบสด (เหมือน notify-expiry.mjs แต่ดึง HTML ผ่าน fetch แทนการอ่านไฟล์ local) ──
async function loadBaseData() {
  const res = await fetch(TRACKER_URL);
  if (!res.ok) throw new Error('fetch tracker html failed: ' + res.status);
  const html = await res.text();
  const m = html.match(/const DATA = (\{[\s\S]*?\});/);
  if (!m) throw new Error('DATA not found in tracker html');
  return JSON.parse(m[1]);
}

function fsToJs(value) {
  if (value == null || value.nullValue !== undefined) return null;
  if (value.stringValue !== undefined) return value.stringValue;
  if (value.booleanValue !== undefined) return value.booleanValue;
  if (value.integerValue !== undefined) return Number(value.integerValue);
  if (value.doubleValue !== undefined) return value.doubleValue;
  if (value.arrayValue !== undefined) return (value.arrayValue.values || []).map(fsToJs);
  if (value.mapValue !== undefined) return fsFieldsToJs(value.mapValue.fields || {});
  return null;
}
function fsFieldsToJs(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) out[k] = fsToJs(v);
  return out;
}

async function loadFirestoreState(env) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${DOC_PATH}?key=${FIREBASE_API_KEY}`;
  const res = await fetch(url, { headers: await fsHeaders(env) });
  if (res.status === 404) return { overrides: {}, extras: [], removed: [] };
  if (!res.ok) throw new Error('firestore fetch failed: ' + res.status);
  const doc = await res.json();
  const fields = fsFieldsToJs(doc.fields || {});
  return {
    overrides: fields.overrides || {},
    extras: fields.extras || [],
    removed: fields.removed || [],
  };
}

function buildRows(DATA, { overrides, extras, removed }) {
  const baseRows = DATA.rows.map((r, i) => ({ ...r, id: 'r' + i, baseQty: r.qty, baseExp: r.exp }));
  const removedSet = new Set(removed);
  const fromBase = baseRows
    .filter(r => !removedSet.has(r.id))
    .map(r => {
      const ov = overrides[r.id];
      const qty = ov && ov.qty != null ? ov.qty : r.baseQty;
      const exp = ov && ov.exp !== undefined ? ov.exp : r.baseExp;
      return { ...r, qty, exp };
    });
  const fromExtra = extras.map(e => ({ ...e }));
  return [...fromBase, ...fromExtra];
}

function todayBangkokISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}
function daysLeft(today, exp) {
  if (!exp) return null;
  const a = new Date(today + 'T00:00:00');
  const b = new Date(exp + 'T00:00:00');
  if (isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}

function escTg(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function fmtQty(q) {
  return q == null ? '?' : String(q);
}

// รายงานตรวจระบบอัตโนมัติจากเครื่องใน รพ. (hosxp-sync/daily_audit.py) → แชทงานส่วนตัว TASKS_CHAT_ID
// ต้องมี header X-Report-Key = secret PC_REPORT_KEY — ข้อความเป็นข้อความธรรมดา (escape ก่อนส่ง) มีแค่ HN + ชื่อยา
async function pcReport(request, env) {
  if (!env.PC_REPORT_KEY || request.headers.get('X-Report-Key') !== env.PC_REPORT_KEY) return new Response('forbidden', { status: 403 });
  if (!env.TASKS_CHAT_ID) return new Response('no TASKS_CHAT_ID', { status: 500 });
  let body;
  try { body = await request.json(); } catch { return new Response('bad json', { status: 400 }); }
  const text = String(body && body.text || '').slice(0, TELEGRAM_MAX_LEN);
  if (!text.trim()) return new Response('empty', { status: 400 });
  await replyTelegram(env, env.TASKS_CHAT_ID, escTg(text));
  return new Response('sent');
}

async function replyTelegram(env, chatId, text) {
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
}
