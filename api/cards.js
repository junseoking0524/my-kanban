import { google } from 'googleapis';

const SHEET_ID = process.env.SHEET_ID;

// 캘린더 라벨 → 캘린더 ID 매핑
const CALENDAR_MAP = {
  family:   'j5219s5glr8n823suh66oss4uc@group.calendar.google.com',
  junseok:  'jvi1v3t6b645cum5is31h9vfn8@group.calendar.google.com',
  default:  'gogoist0524@gmail.com',
  business: '333e5d8a6fc310fbb2095f16e93957f85fe72a1f02dd963061fea9a3192ba4b8@group.calendar.google.com',
  noupdate: null,
};

async function getAuth() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/calendar',
    ],
  });
  return auth;
}

// 시트 컬럼: A id | B colId | C title | D note | E dueDate | F labelId | G calEventId
//           H tags(JSON) | I progress | J category | K priority | L sortOrder
const LAST_COL = 'N';
const gridChecked = new Set();

// 탭의 열 수가 12(L)보다 적으면 쓰기가 'exceeds grid limits'로 실패하므로 미리 늘려 둔다
async function ensureGrid(sheets, sheetName) {
  if (gridChecked.has(sheetName)) return;
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: SHEET_ID,
    fields: 'sheets.properties(sheetId,title,gridProperties)',
  });
  const tab = meta.data.sheets.find(s => s.properties.title === sheetName);
  if (!tab) throw new Error(`'${sheetName}' 탭을 시트에서 찾을 수 없어요`);
  const have = tab.properties.gridProperties?.columnCount || 0;
  const haveRows = tab.properties.gridProperties?.rowCount || 0;
  const requests = [];
  if (have < 14) requests.push({ appendDimension: { sheetId: tab.properties.sheetId, dimension: 'COLUMNS', length: 14 - have } });
  if (haveRows < 2000) requests.push({ appendDimension: { sheetId: tab.properties.sheetId, dimension: 'ROWS', length: 2000 - haveRows } });
  if (requests.length) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID, requestBody: { requests } });
  }
  gridChecked.add(sheetName);
}

const headerChecked = new Set();

const STATUS_IDS = new Set(['todo', 'inprogress', 'done', 'hold', 'check', 'carry', 'memo']);

// 예전 append 버그로 오른쪽으로 밀려 저장된 행을 읽을 때 앞쪽 빈 칸을 걷어낸다.
// id가 없는 행(첫 값이 상태값)은 주소를 알 수 없으므로 빈 행처럼 건너뛴다.
function normalizeRow(r) {
  if (!r) return [];
  let k = 0;
  while (k < r.length && String(r[k] ?? '').trim() === '') k++;
  if (k === r.length) return [];
  const t = k > 0 ? r.slice(k) : r;
  if (STATUS_IDS.has(String(t[0]).trim())) return [];
  return t;
}

const isBlankRow = r => !r || r.every(v => String(v ?? '').trim() === '');

// values.append는 표 위치를 추측해서 열이 밀려 저장될 수 있어, 빈 행을 직접 찾아 A열부터 쓴다.
// 쓴 뒤에 id를 다시 읽어 확인하고, 다른 기기와 겹쳤으면 다음 빈 행으로 재시도한다.
async function insertRow(sheets, sheetName, row) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: `${sheetName}!A2:${LAST_COL}2000`,
    });
    const raw = resp.data.values || [];
    let idx = raw.findIndex(isBlankRow);
    if (idx === -1) idx = raw.length;
    const rowNum = idx + 2;
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${sheetName}!A${rowNum}:${LAST_COL}${rowNum}`,
      valueInputOption: 'RAW',
      requestBody: { values: [row] },
    });
    const chk = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: `${sheetName}!A${rowNum}`,
    });
    if (String(chk.data.values?.[0]?.[0] ?? '') === String(row[0])) return rowNum;
  }
  throw new Error('시트에 저장하지 못했어요 (동시 저장 충돌). 잠시 후 다시 시도해 주세요');
}

function rowToCard(r) {
  let tags = [];
  try { tags = r[7] ? JSON.parse(r[7]) : []; } catch { tags = []; }
  let offers=[];
  try { const parsed=JSON.parse(r[13]||'[]'); if(Array.isArray(parsed)) offers=parsed; } catch {}
  return {
    price: r[12]!==undefined&&String(r[12]).trim()!==''&&Number.isFinite(Number(r[12]))?Number(r[12]):null,
    offers,
    id: r[0],
    colId: r[1],
    title: r[2],
    note: r[3] || '',
    dueDate: r[4] || '',
    labelId: r[5] || '',
    calEventId: r[6] || '',
    tags,
    progress: Number(r[8]) || 0,
    category: r[9] || '',
    priority: r[10] || 'normal',
    sortOrder: r[11] !== undefined && String(r[11]).trim() !== '' && Number.isFinite(Number(r[11])) ? Number(r[11]) : null,
  };
}

function cardToRow(c, calEventId) {
  return [
    c.id, c.colId || '', c.title || '', c.note || '', c.dueDate || '', c.labelId || '',
    calEventId || '', JSON.stringify(c.tags || []), c.progress ?? 0, c.category || '', c.priority || 'normal', typeof c.sortOrder === 'number' && Number.isFinite(c.sortOrder) ? c.sortOrder : '',
    typeof c.price==='number'&&Number.isFinite(c.price)&&c.price>=0?c.price:'', JSON.stringify(c.offers||[]),
  ];
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const pad = n => String(n).padStart(2, '0');

// 날짜만 있으면 종일 일정(종료일은 다음날), 시간이 있으면 1시간짜리 일정 (KST)
function eventTimes(due) {
  if (due.length > 10) {
    const start = `${due.slice(0, 10)}T${due.slice(11, 16)}:00`;
    const end = new Date(new Date(`${start}+09:00`).getTime() + 3600000 + 9 * 3600000);
    const endStr = `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}T${pad(end.getUTCHours())}:${pad(end.getUTCMinutes())}:00`;
    return {
      start: { dateTime: start, timeZone: 'Asia/Seoul' },
      end: { dateTime: endStr, timeZone: 'Asia/Seoul' },
    };
  }
  const d = new Date(`${due}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  const next = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return { start: { date: due }, end: { date: next } };
}

// 어느 캘린더에 넣을지: 업무(회사) → DS 대상 업무 캘린더, Biz → 기본 캘린더, 개인 → 준석 개인 스케쥴.
// 패널에서 라벨(가족/준석/대상업무/미분류)을 직접 골랐으면 그 선택을 따르고,
// 비어 있거나 '기본'이면 구분(category)으로 정한다.
function calendarKey(c, boardName) {
  const explicit = ['family', 'junseok', 'business', 'noupdate'];
  if (explicit.includes(c.labelId)) return c.labelId;
  const cat = c.category || (boardName === 'personal' ? 'personal' : 'company');
  return cat === 'company' ? 'business' : cat === 'biz' ? 'default' : 'junseok';
}

async function insertEvent(calendar, c, boardName) {
  if (!c.dueDate) return '';
  const key = calendarKey(c, boardName);
  if (!CALENDAR_MAP[key]) return '';
  try {
    const event = await calendar.events.insert({
      calendarId: CALENDAR_MAP[key],
      requestBody: { summary: c.title, description: c.note || '', ...eventTimes(c.dueDate) },
    });
    return `${key}:${event.data.id}`;
  } catch (e) {
    console.error('Calendar insert error:', e.message);
    return '';
  }
}

async function deleteEvent(calendar, calEventId) {
  if (!calEventId) return;
  try {
    const [labelId, eventId] = calEventId.split(':');
    const calId = CALENDAR_MAP[labelId];
    if (calId && eventId) await calendar.events.delete({ calendarId: calId, eventId });
  } catch (e) {
    console.error('Calendar delete error:', e.message);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const auth = await getAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const calendar = google.calendar({ version: 'v3', auth });
  const { boardId, id } = req.query;
  if (['POST','PUT'].includes(req.method)) {
    const c=req.body||{};
    const validAmount=v=>v===null||v===undefined||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000000000);
    if(!validAmount(c.price)||(c.offers!==undefined&&(!Array.isArray(c.offers)||c.offers.length>50||c.offers.some(o=>!o||typeof o.id!=='string'||typeof o.shop!=='string'||typeof o.url!=='string'||typeof o.note!=='string'||!validAmount(o.price)||!validAmount(o.shipping)))))return res.status(400).json({error:'가격 또는 구매처 정보를 확인해 주세요.'});
  }
  const sheetName = boardId === 'personal' ? 'personal' : 'work';
  const readRows = async () => {
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range: `${sheetName}!A2:${LAST_COL}2000`,
    });
    return (resp.data.values || []).map(normalizeRow);
  };

  try {
    await ensureGrid(sheets, sheetName);

    // 확장 컬럼 헤더(H1:N1)를 탭별로 보장
    if (!headerChecked.has(sheetName)) {
      try {
        await sheets.spreadsheets.values.update({
          spreadsheetId: SHEET_ID,
          range: `${sheetName}!H1:N1`,
          valueInputOption: 'RAW',
          requestBody: { values: [['tags', 'progress', 'category', 'priority', 'sortOrder', 'price', 'offers']] },
        });
        headerChecked.add(sheetName);
      } catch (e) { console.error('Header update error:', e.message); }
    }

    // GET: 전체 카드 불러오기
    if (req.method === 'GET') {
      const rows = await readRows();
      return res.status(200).json(rows.filter(r => r[0]).map(rowToCard));
    }

    // Ordering writes only the new column: no content or calendar changes.
    if (req.method === 'PATCH') {
      const items=req.body?.items;
      if (!Array.isArray(items) || !items.length || items.length>1999 || new Set(items.map(i=>i?.id)).size!==items.length || items.some(i=>!i || typeof i.id!=='string' || typeof i.sortOrder!=='number' || !Number.isFinite(i.sortOrder) || i.sortOrder<0 || i.sortOrder>1000000))
        return res.status(400).json({error:'Invalid card order'});
      const rows=await readRows();
      const index=new Map(rows.map((row,n)=>[String(row[0]),n+2]));
      if(items.some(i=>!index.has(i.id)))return res.status(409).json({error:'Card list changed. Reload before reordering.'});
      await sheets.spreadsheets.values.batchUpdate({spreadsheetId:SHEET_ID,requestBody:{valueInputOption:'RAW',data:items.map(i=>({range:`${sheetName}!L${index.get(i.id)}`,values:[[i.sortOrder]]}))}});
      return res.status(200).json({ok:true});
    }

    // POST: 카드 추가 (+ 캘린더 등록)
    if (req.method === 'POST') {
      const c = { ...req.body, id: req.body.id || newId() };
      const calEventId = await insertEvent(calendar, c, sheetName);
      await insertRow(sheets, sheetName, cardToRow(c, calEventId));
      return res.status(200).json({ ok: true, card: { ...c, calEventId } });
    }

    // PUT: 카드 수정 (캘린더 관련 값이 바뀐 경우에만 캘린더 갱신)
    if (req.method === 'PUT') {
      const c = req.body;
      const rows = await readRows();
      const rowIdx = rows.findIndex(r => r[0] === c.id);
      if (rowIdx === -1) return res.status(404).json({ error: 'Not found' });
      const rowNum = rowIdx + 2;
      const old = rowToCard(rows[rowIdx]);
      if(c.sortOrder===undefined)c.sortOrder=old.sortOrder;
      if(c.price===undefined)c.price=old.price;
      if(c.offers===undefined)c.offers=old.offers;
      let calEventId = old.calEventId;

      const newKey = calendarKey(c, sheetName);
      const oldKey = (old.calEventId || '').split(':')[0];
      const calChanged =
        old.title !== (c.title || '') || old.note !== (c.note || '') ||
        old.dueDate !== (c.dueDate || '') || old.labelId !== (c.labelId || '') ||
        (c.dueDate && !old.calEventId) || (old.calEventId && oldKey !== newKey);
      if (calChanged) {
        await deleteEvent(calendar, old.calEventId);
        calEventId = await insertEvent(calendar, c, sheetName);
      }

      await sheets.spreadsheets.values.update({
        spreadsheetId: SHEET_ID,
        range: `${sheetName}!A${rowNum}:${LAST_COL}${rowNum}`,
        valueInputOption: 'RAW',
        requestBody: { values: [cardToRow(c, calEventId)] },
      });
      return res.status(200).json({ ok: true, card: { ...c, calEventId } });
    }

    // DELETE: 카드 삭제 + 캘린더 이벤트 삭제
    if (req.method === 'DELETE') {
      const rows = await readRows();
      const rowIdx = rows.findIndex(r => String(r[0]).trim() === String(id).trim());
      // 이미 지워진 카드는 성공으로 처리 (중복 요청 대비)
      if (rowIdx === -1) return res.status(200).json({ ok: true, alreadyGone: true });
      const rowNum = rowIdx + 2;
      await deleteEvent(calendar, rows[rowIdx][6] || '');
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SHEET_ID,
        range: `${sheetName}!A${rowNum}:${LAST_COL}${rowNum}`,
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('Handler error:', e.message);
    return res.status(500).json({ error: e.message });
  }
}


