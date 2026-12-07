import { google } from 'googleapis';
import { authorized, sendTelegram, kstDate } from '../lib/telegram.js';

// 칸반 아침 브리핑: 오늘 마감·지난 마감, 진행 중, 할 일 카드를 텔레그램으로 보낸다 (읽기 전용).
//   GET /api/kanban-daily          Authorization: Bearer <CRON_SECRET 또는 NOTIFY_SECRET>
//   GET /api/kanban-daily?dry=1    보내지 않고 메시지만 돌려줌
// 환경변수: SHEET_ID, GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, CRON_SECRET

// 시트 컬럼: A id | B colId | C title | D note | E dueDate | F labelId | G calEventId | H tags | I progress | J category | K priority | L sortOrder
const CAT_KO = { company: '회사', biz: 'biz', personal: '개인', obok: '오복이', blog: '0bokpapa', carrot: '당근' };
const CAT_ORDER = ['company', 'biz', 'personal', 'obok', 'blog', 'carrot'];
const STATUS_IDS = new Set(['todo', 'inprogress', 'done', 'check', 'carry', 'memo']);
const LIMIT = { overdue: 10, inprogress: 15, todo: 20 };

export function rowToCard(r, board) {
  if (!r || !r.length) return null;
  let k = 0; // 예전 append 버그로 오른쪽으로 밀린 행은 앞쪽 빈 칸을 걷어낸다 (api/cards.js 와 같은 규칙)
  while (k < r.length && String(r[k] ?? '').trim() === '') k++;
  const t = r.slice(k);
  if (!t.length || STATUS_IDS.has(String(t[0]).trim())) return null;
  const [id, colId, title, , dueDate, , , , progress, category, priority] = t;
  if (!id || !String(title || '').trim()) return null;
  return {
    id, board, title: String(title).trim(), status: String(colId || 'todo').trim(),
    due: /^\d{4}-\d{2}-\d{2}/.test(String(dueDate || '')) ? String(dueDate).slice(0, 10) : '',
    progress: Number(progress) || 0,
    category: String(category || '').trim() || (board === 'personal' ? 'personal' : 'company'),
    important: String(priority || '').trim() === 'important',
  };
}

const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dow = (d) => DOW[new Date(d + 'T00:00:00Z').getUTCDay()];
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400e3);

function line(c, today, { showProgress = false } = {}) {
  const bits = [];
  if (c.due) {
    const d = daysBetween(today, c.due);
    bits.push(d < 0 ? `${-d}일 지남` : d === 0 ? '오늘' : d === 1 ? '내일' : `~${md(c.due)}`);
  }
  if (showProgress && c.progress) bits.push(`${c.progress}%`);
  return `${c.important ? '❗' : '·'} [${CAT_KO[c.category] || c.category}] ${c.title}${bits.length ? ` (${bits.join(', ')})` : ''}`;
}

function sortCards(a, b) {
  const da = a.due || '9999', db = b.due || '9999';
  return (b.important - a.important) || da.localeCompare(db) || (CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category));
}

function section(title, cards, limit, today, opts) {
  if (!cards.length) return [];
  const shown = cards.slice(0, limit).map((c) => line(c, today, opts));
  if (cards.length > limit) shown.push(`  …외 ${cards.length - limit}개`);
  return ['', `${title} ${cards.length}개`, ...shown];
}

// 미진행(아직 시작 안 한 할 일 + 마감 지난 카드) 경고 문구. 날짜마다 돌아가며 바뀐다.
const NAG = [
  (n) => `미진행 ${n}건이 있다. 꼭 확인해라. 오복이가 보고 있다 👀`,
  (n) => `미진행 ${n}건. 오늘 안 하면 오복이가 다 기억한다.`,
  (n) => `미진행 ${n}건. 오복이 아빠, 핑계는 안 통한다.`,
  (n) => `미진행 ${n}건 쌓여 있다. 오복이가 지켜보는 중이다. 하나라도 끝내라.`,
  (n) => `미진행 ${n}건. 오복이 앞에서 부끄럽지 않게 오늘 처리해라.`,
  (n) => `미진행 ${n}건. 오복이가 "아빠 이거 언제 해?"라고 묻고 있다.`,
  (n) => `미진행 ${n}건. 미루면 내일의 오복이 아빠가 운다.`,
];
const NAG_OVERDUE = [
  (m) => `⚠️ 마감 지난 것만 ${m}건이다. 오복이가 실망하기 전에 오늘 끝내라.`,
  (m) => `⚠️ 마감 넘긴 ${m}건. 오복이가 이미 눈치챘다.`,
  (m) => `⚠️ 마감 지난 ${m}건. 오늘도 미루면 오복이한테 다 이른다.`,
];
export function nagLines(notStarted, overdue, today) {
  const day = Math.floor(new Date(today + 'T00:00:00Z').getTime() / 86400e3);
  const n = notStarted + overdue;
  if (!n) return ['미진행 0건. 오복이가 자랑스러워한다 👏'];
  const out = [NAG[day % NAG.length](n)];
  if (overdue) out.push(NAG_OVERDUE[day % NAG_OVERDUE.length](overdue));
  return out;
}

export function buildKanbanBrief(cards, today = kstDate(0)) {
  const open = cards.filter((c) => c.status === 'todo' || c.status === 'inprogress');
  const due = open.filter((c) => c.due && c.due <= today).sort(sortCards);
  const dueIds = new Set(due.map((c) => c.id + c.board));
  const inprogress = open.filter((c) => c.status === 'inprogress' && !dueIds.has(c.id + c.board)).sort(sortCards);
  const todo = open.filter((c) => c.status === 'todo' && !dueIds.has(c.id + c.board)).sort(sortCards);
  const soon = todo.filter((c) => c.due && daysBetween(today, c.due) <= 3).length;
  const lines = [
    `[칸반 아침 브리핑] ${md(today)} (${dow(today)})`,
    `진행 중 ${open.filter((c) => c.status === 'inprogress').length} · 할 일 ${open.filter((c) => c.status === 'todo').length}` +
      (due.length ? ` · 오늘/지난 마감 ${due.length}` : '') + (soon ? ` · 3일 내 마감 ${soon}` : ''),
    '',
    ...nagLines(todo.length, due.filter((c) => c.due < today).length, today),
    ...section('⏰ 오늘·지난 마감', due, LIMIT.overdue, today, { showProgress: true }),
    ...section('🔥 진행 중', inprogress, LIMIT.inprogress, today, { showProgress: true }),
    ...section('📋 할 일', todo, LIMIT.todo, today),
  ];
  if (!open.length) lines.push('', '열린 카드가 없습니다.');
  return { text: lines.join('\n'), counts: { due: due.length, inprogress: inprogress.length, todo: todo.length } };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const auth = authorized(req);
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
  const env = process.env;
  const dry = String(req.query?.dry || '') === '1';
  const missing = ['SHEET_ID', 'GOOGLE_CLIENT_EMAIL', 'GOOGLE_PRIVATE_KEY', ...(dry ? [] : ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'])].filter((k) => !env[k]);
  if (missing.length) return res.status(503).json({ error: '환경변수 없음: ' + missing.join(', ') });
  try {
    const gauth = new google.auth.GoogleAuth({
      credentials: { client_email: env.GOOGLE_CLIENT_EMAIL, private_key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n') },
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    const sheets = google.sheets({ version: 'v4', auth: gauth });
    const r = await sheets.spreadsheets.values.batchGet({ spreadsheetId: env.SHEET_ID, ranges: ['work!A2:L2000', 'personal!A2:L2000'] });
    const [work, personal] = (r.data.valueRanges || []).map((v) => v.values || []);
    const cards = [...work.map((x) => rowToCard(x, 'work')), ...personal.map((x) => rowToCard(x, 'personal'))].filter(Boolean);
    const msg = buildKanbanBrief(cards);
    if (dry) return res.status(200).json({ ok: true, dry: true, ...msg });
    const id = await sendTelegram(msg.text);
    return res.status(200).json({ ok: true, ...msg.counts, message_id: id });
  } catch (err) {
    const text = `[칸반 아침 브리핑] 카드 읽기 실패: ${String(err?.message || err).slice(0, 300)}`;
    if (!dry && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) { try { await sendTelegram(text); } catch { /* 무시 */ } }
    return res.status(502).json({ error: text });
  }
}
