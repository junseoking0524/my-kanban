import test from 'node:test';
import assert from 'node:assert/strict';
import { rowToCard, buildKanbanBrief, nagLines } from '../api/kanban-daily.js';

const R = (id, s, t, due = '', cat = 'company', pri = 'normal') => [id, s, t, '', due, '', '', '[]', '0', cat, pri];

test('시트 행을 카드로 바꾸고 깨진 행은 건너뛴다', () => {
  assert.equal(rowToCard(R('a', 'todo', '할 일'), 'work').title, '할 일');
  assert.equal(rowToCard(['', '', ...R('b', 'todo', '밀린 행')], 'work').id, 'b');
  assert.equal(rowToCard(['todo', '', 'id 없는 행'], 'work'), null);
  assert.equal(rowToCard([], 'work'), null);
  assert.equal(rowToCard(R('c', 'todo', 'x', '', ''), 'personal').category, 'personal');
});

test('마감 지난 카드, 진행 중, 할 일을 나눠서 보여준다', () => {
  const cards = [R('a', 'todo', '심의 받기', '2026-11-05', 'biz'), R('b', 'inprogress', '계산서 발행', '', 'biz'),
    R('c', 'todo', '계약서 검토', '', 'company', 'important'), R('d', 'done', '끝난 일'), R('e', 'todo', '내일 할 일', '2026-12-08')]
    .map((r) => rowToCard(r, 'work'));
  const m = buildKanbanBrief(cards, '2026-12-07');
  assert.match(m.text, /12\/7 \(월\)/);
  assert.match(m.text, /⏰ 오늘·지난 마감 1개\n· \[biz\] 심의 받기 \(32일 지남\)/);
  assert.match(m.text, /🔥 진행 중 1개\n· \[biz\] 계산서 발행/);
  assert.match(m.text, /📋 할 일 2개\n❗ \[회사\] 계약서 검토\n· \[회사\] 내일 할 일 \(내일\)/);
  assert.ok(!m.text.includes('끝난 일'));
  assert.deepEqual(m.counts, { due: 1, inprogress: 1, todo: 2 });
});

test('목록이 길면 자르고 남은 개수를 적는다', () => {
  const cards = Array.from({ length: 25 }, (_, i) => rowToCard(R(`t${i}`, 'todo', `할 일 ${i}`), 'work'));
  assert.match(buildKanbanBrief(cards, '2026-12-07').text, /…외 5개/);
});

test('미진행 건수와 오복이 경고 문구를 넣는다', () => {
  const cards = [R('a', 'todo', '심의 받기', '2026-11-05'), R('b', 'todo', '계약서 검토'), R('c', 'inprogress', '진행 중')]
    .map((r) => rowToCard(r, 'work'));
  const t = buildKanbanBrief(cards, '2026-12-08').text;
  assert.match(t, /미진행 2건/);
  assert.match(t, /오복이/);
  assert.match(t, /⚠️ .*1건/);
  assert.deepEqual(nagLines(0, 0, '2026-12-08'), ['미진행 0건. 오복이가 자랑스러워한다 👏']);
  const days = new Set(['2026-12-08', '2026-12-09', '2026-12-10'].map((d) => nagLines(3, 0, d)[0]));
  assert.equal(days.size, 3);
});
