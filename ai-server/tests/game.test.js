// 거울상담소 게임 API 자동 테스트 (중간보고서 4-2절: 요구사항마다 정상·경계·오류 사례, 모의 AI)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { boot as rawBoot, FIXTURE } from './helpers.js';

const P = 'player-test-01';
// 게임 API는 세션 주인 확인을 위해 x-player-id 헤더가 필요하다. 테스트에서는 기본으로 붙인다
async function boot(...args) {
  const t = await rawBoot(...args);
  const H = { 'x-player-id': P };
  // 동의하지 않은 판은 끝나는 즉시 서버에서 지워진다. 테스트는 지우기 직전 상태를 따로 받아 둔다
  const ended = new Map();
  t.app.locals.game.store.onEnded((s) => ended.set(s.id, structuredClone(s)));
  return { ...t, ended, post: (p, b, h) => t.post(p, b, { ...H, ...h }), get: (p, h) => t.get(p, { ...H, ...h }), del: (p, h) => t.del(p, { ...H, ...h }) };
}
let seq = 0;
const rid = () => `req-${process.pid}-${(seq += 1)}-${Math.random().toString(36).slice(2, 8)}`;

// 게임 설정을 바꾼 임시 콘텐츠
function contentWith(patch) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-content-'));
  fs.cpSync(FIXTURE, dir, { recursive: true });
  const f = path.join(dir, 'game.json');
  const g = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify(patch(g)));
  return dir;
}

async function newGame(t, { store = false, worry = '[TEST] 시험을 망쳐서 뭘 해도 안 될 것 같아요', start = true } = {}) {
  let r = await t.post('/api/game/sessions', { requestId: rid(), playerId: P, consent: true, store });
  const id = r.body.id;
  r = await t.post(`/api/game/sessions/${id}/worry`, { requestId: rid(), worry });
  if (start && r.body.stage === 'guest') r = await t.post(`/api/game/sessions/${id}/start`, { requestId: rid() });
  return { id, view: r.body };
}
// 지금 턴 번호를 붙여 발화를 보낸다(turn을 직접 주면 그 값을 쓴다)
async function turn(t, id, body) {
  const n = body.turn ?? (await t.get(`/api/game/sessions/${id}`)).body.turn?.n ?? 1;
  return t.post(`/api/game/sessions/${id}/turn`, { requestId: rid(), turn: n, ...body });
}
const pickFirst = (v) => ({ choiceId: v.turn.choices[0].id });
// 서버에 있는 세션, 없으면(끝나서 지운 미동의 판) 지우기 직전 상태
const raw = async (t, id) => (await t.app.locals.game.store.get(id)) ?? t.ended?.get(id) ?? null;

test('FR-01: 필수 동의 없이는 시작 못 하고, 저장 미동의 세션은 디스크에 남지 않음', async () => {
  const t = await boot();
  try {
    let r = await t.post('/api/game/sessions', { requestId: rid(), playerId: P, consent: false });
    assert.deepEqual([r.status, r.body.code], [422, 'CONSENT_REQUIRED']);
    const cfg = (await t.get('/api/game/config')).body;
    assert.deepEqual(cfg.consent.items.map((x) => x.id), ['purpose', 'external_ai', 'retention', 'deletion']);
    const a = await newGame(t, { store: false });
    const b = await newGame(t, { store: true });
    const dir = path.join(t.dataDir, 'game', 'sessions');
    assert.ok(!fs.existsSync(path.join(dir, `${a.id}.json`)), '미동의 세션 파일 없음');
    assert.ok(fs.existsSync(path.join(dir, `${b.id}.json`)), '동의 세션은 저장');
  } finally { await t.close(); }
});

test('FR-02: 걱정 5~300자, 예시 걱정 3종, 두 방식 모두 손님 생성으로', async () => {
  const t = await boot();
  try {
    const s = (await t.post('/api/game/sessions', { requestId: rid(), playerId: P, consent: true })).body;
    let r = await t.post(`/api/game/sessions/${s.id}/worry`, { requestId: rid(), worry: '🙂🙂🙂' });
    assert.equal(r.body.reason, 'too_short');
    r = await t.post(`/api/game/sessions/${s.id}/worry`, { requestId: rid(), worry: '🙂'.repeat(301) });
    assert.equal(r.body.reason, 'too_long');
    const cfg = (await t.get('/api/game/config')).body;
    assert.deepEqual(cfg.examples.map((e) => e.topic), ['시험', '팀플', '취업']);
    r = await t.post(`/api/game/sessions/${s.id}/worry`, { requestId: rid(), exampleId: 'team' });
    assert.equal(r.body.stage, 'guest');
    assert.ok(r.body.guest.name);
  } finally { await t.close(); }
});

test('FR-03: 손님 생성 실패 시 1회 재시도, 또 실패하면 예시 손님, 다시 만들기는 1회', async () => {
  const t = await boot();
  try {
    let g = await newGame(t, { worry: '[TEST] 팀플에서 저만 일을 다 해요 #guestbad1', start: false });
    let s = await raw(t, g.id);
    assert.deepEqual([s.guest.source, s.guest.attempts], ['ai', 2]);
    g = await newGame(t, { worry: '[TEST] 팀플에서 저만 일을 다 해요 #guestbad', start: false });
    s = await raw(t, g.id);
    assert.deepEqual([s.guest.source, s.guest.exampleId], ['example', 'team'], '주제에 맞는 예시 손님');
    assert.equal(g.view.guest.source, 'example');
    assert.ok(!('core_conflict' in g.view.guest), '핵심 갈등은 앱에 보내지 않음(제작자 판정용)');
    assert.equal(g.view.canReroll, true);
    let r = await t.post(`/api/game/sessions/${g.id}/guest/reroll`, { requestId: rid() });
    assert.equal(r.body.canReroll, false);
    r = await t.post(`/api/game/sessions/${g.id}/guest/reroll`, { requestId: rid() });
    assert.equal(r.body.code, 'REROLL_USED');
  } finally { await t.close(); }
});

test('FR-04·05: 선택지 2~3개, 3·6턴은 조언 요청(직접 입력만), 8턴까지 하이라이트가 없으면 한 번 더', async () => {
  const t = await boot();
  try {
    const { id, view } = await newGame(t);
    let v = view;
    const kinds = {};
    for (let n = 1; n <= 9; n += 1) {
      kinds[v.turn.n] = v.turn.kind;
      if (v.turn.kind === 'advice') {
        assert.equal(v.turn.input, 'text');
        assert.equal(v.turn.choices.length, 0);
        assert.equal((await turn(t, id, { choiceId: 't1c1' })).body.reason, 'text_only');
        v = (await turn(t, id, { text: '[TEST] 음 잘 모르겠어요 #notadvice' })).body; // 조언 아님 → 하이라이트 없음
      } else {
        assert.ok(v.turn.choices.length >= 2 && v.turn.choices.length <= 3);
        v = (await turn(t, id, pickFirst(v))).body;
      }
    }
    assert.deepEqual([kinds[3], kinds[6], kinds[8]], ['advice', 'advice', 'advice']);
    assert.equal(kinds[7], 'normal');
    const s = await raw(t, id);
    assert.equal(s.turns.filter((x) => x.player?.type === 'text').length, 3, '직접 입력을 고른 경우를 빼면 서술형 입력 3회');
    assert.equal(v.highlights.length, 0);
  } finally { await t.close(); }
});

test('FR-04: 손님 턴 프롬프트에 손님 카드·전체 대화·플레이어가 알려 준 사실을 넣음, 응답 생성 중 다른 요청은 잠김', async () => {
  const prompts = [];
  const gem = { models: { async generateContent(req) {
    prompts.push(req.contents);
    if (/손님을 만드는 도구/.test(req.contents)) return { text: JSON.stringify({ name: '[TEST]손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '[TEST] 첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }) };
    if (/위험 신호가 있는지/.test(req.contents)) return { text: '{"risk": false}' };
    if (/조언인지 판정/.test(req.contents)) return { text: '{"verdict":"ok"}' };
    await new Promise((r) => setTimeout(r, 80));
    return { text: JSON.stringify({ reply: '[TEST] 손님 대답', choices: [{ text: 'x', attitude: 'empathy' }, { text: 'y', attitude: 'explore' }, { text: 'z', attitude: 'specify' }], facts: ['[TEST] 시험은 이틀 뒤'], player_risk: false }) };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k' }, { geminiClient: gem });
  try {
    const { id } = await newGame(t);
    const [a, b] = await Promise.all([turn(t, id, { turn: 1, text: '[TEST] 시험은 이틀 뒤라고 했죠' }), new Promise((r) => setTimeout(r, 20)).then(() => turn(t, id, { turn: 1, text: '[TEST] 다른 요청' }))]);
    assert.equal(a.status, 200);
    assert.deepEqual([b.status, b.body.code], [409, 'BUSY']);
    await turn(t, id, { choiceId: a.body.turn.choices[0].id });
    const last = prompts.filter((p) => /손님을 연기한다/.test(p)).at(-1);
    assert.match(last, /\[TEST\]손님/);
    assert.match(last, /손님: \[TEST\] 첫 대사/);
    assert.match(last, /플레이어: \[TEST\] 시험은 이틀 뒤라고 했죠/);
    assert.match(last, /- \[TEST\] 시험은 이틀 뒤/, '앞서 알려 준 사실');
  } finally { await t.close(); }
});

test('FR-06: 직접 입력한 조언만 원문 그대로 기록장에, 선택지·조언 아님·비난은 제외', async () => {
  const t = await boot();
  try {
    const { id, view } = await newGame(t);
    let v = (await turn(t, id, pickFirst(view))).body;
    v = (await turn(t, id, { text: '[TEST] 그건 다 네 탓이야' })).body; // 비난(규칙)
    const advice = '  [TEST]  하루에 한 과목만, 천천히 다시 봐도 돼요! ';
    v = (await turn(t, id, { text: advice })).body; // 3턴 조언 요청
    v = (await turn(t, id, { text: '[TEST] 힘내요 #notadvice' })).body;
    assert.equal(v.highlights.length, 1);
    assert.equal(v.highlights[0].text, advice, '앞뒤 공백까지 글자 그대로');
    assert.equal(v.transcript.filter((x) => x.highlighted).length, 1);
    const s = await raw(t, id);
    assert.equal(s.turns[1].judge.verdict, 'blame');
    assert.equal(s.turns[0].judge, null, '선택지 턴은 조언 판정을 하지 않음');
  } finally { await t.close(); }
});

test('NFR-01: 선택지 턴은 호출 1회(손님 턴), 직접 입력 턴은 2회(손님 턴 + 조언 판정)', async () => {
  const t = await boot();
  try {
    const { id, view } = await newGame(t);
    const before = (await raw(t, id)).ai.calls;
    let v = (await turn(t, id, pickFirst(view))).body;
    const s1 = await raw(t, id);
    assert.equal(s1.ai.calls - before, 1);
    v = (await turn(t, id, { text: '[TEST] 그렇게 생각할 수도 있겠네요' })).body;
    const s2 = await raw(t, id);
    assert.deepEqual(s2.ai.log.slice(-2).map((x) => x.kind).sort(), ['g_judge', 'g_turn']);
    assert.ok(v.turn);
  } finally { await t.close(); }
});

test('FR-07: 6턴 이상이고 하이라이트가 있으면 손님이 마무리 제안, 하이라이트가 없으면 거울 대신 마무리 화면, 언제든 마무리 가능', async () => {
  const t = await boot();
  try {
    let { id, view: v } = await newGame(t);
    while (v.turn.n < 7) v = (await turn(t, id, v.turn.input === 'text' ? { text: '[TEST] 조금씩 나눠서 해 봐요' } : pickFirst(v))).body;
    assert.equal(v.turn.suggestEnd, true, '7턴 손님 대사에서 마무리 제안');
    let r = await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() });
    assert.equal(r.body.stage, 'mirror');
    ({ id, view: v } = await newGame(t));
    r = await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() });
    assert.deepEqual([r.body.stage, r.body.endReason], ['done', 'player']);
  } finally { await t.close(); }
});

test('FR-07: 12턴에서 자동 종료', async () => {
  const t = await boot();
  try {
    let { id, view: v } = await newGame(t);
    let n = 0;
    while (v.stage === 'counsel') { v = (await turn(t, id, v.turn.input === 'text' ? { text: '[TEST] 하나씩 해 봐요' } : pickFirst(v))).body; n += 1; }
    assert.equal(n, 12);
    assert.equal(v.stage, 'mirror');
    assert.equal((await raw(t, id)).endReason, 'auto');
  } finally { await t.close(); }
});

async function toMirror(t, advice, { store = true } = {}) {
  let { id, view: v } = await newGame(t, { store });
  v = (await turn(t, id, pickFirst(v))).body;
  v = (await turn(t, id, pickFirst(v))).body;
  v = (await turn(t, id, { text: advice })).body;
  v = (await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() })).body;
  return { id, v };
}

test('FR-08: 하이라이트를 앞뒤 발화와 함께 보여 주고, 점검 통과 문장만 표시, 실패하면 1회 재변환, 또 실패하면 원문만', async () => {
  const t = await boot();
  try {
    let { id, v } = await toMirror(t, '[TEST] 하나씩 해 봐도 돼요');
    assert.ok(v.mirrorOptions[0].guestBefore && v.mirrorOptions[0].guestAfter, '앞뒤 발화');
    let r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.equal(r.body.mirror.shown, 'self');
    assert.match(r.body.mirror.returned, /하나씩 해 봐도 돼요/);

    ({ id, v } = await toMirror(t, '[TEST] 쉬어도 돼요 #mirrorfail1'));
    r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.equal(r.body.mirror.shown, 'self');
    assert.deepEqual((await raw(t, id)).mirror.checks.map((c) => c.result), ['meaning_fail', 'pass']);

    ({ id, v } = await toMirror(t, '[TEST] 쉬어도 돼요 #mirrorfail'));
    r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.deepEqual([r.body.mirror.shown, r.body.mirror.returned], ['original_only', null], 'NFR-03: 점검 미통과 문장 노출 0건');
    assert.equal(r.body.mirror.original, '[TEST] 쉬어도 돼요 #mirrorfail', '원문과 나란히');
    assert.ok(!JSON.stringify(r.body).includes('#reversal'));
    r = await t.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), verdict: 'accept' });
    assert.equal(r.body.decision.aiDraft, null);
    assert.deepEqual((await t.get('/api/game/cards', { 'x-player-id': P })).body.cards, []);

    ({ id, v } = await toMirror(t, '[TEST] 효과를 생각해 봐요'));
    r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.equal(r.body.mirror.shown, 'original_only');
    assert.equal(r.body.mirror.returned, null);
    assert.deepEqual((await raw(t, id)).mirror.checks.map((c) => c.banned.includes('효과')), [true, true]);
  } finally { await t.close(); }
});

test('FR-09·11: 수용·수정·보류·거부 모두 같은 완료, AI 초안과 수정본 따로 저장, 저장 동의 시에만 카드, 삭제하면 세션과 카드 모두 지움', async () => {
  const t = await boot();
  try {
    for (const verdict of ['accept', 'modify', 'hold', 'reject']) {
      const { id, v } = await toMirror(t, '[TEST] 하나씩 해 봐요');
      await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
      const requestId = rid();
      const r = await t.post(`/api/game/sessions/${id}/decision`, { requestId, verdict, edited: verdict === 'modify' ? '[TEST] 나는 하나씩 해 볼 수 있다' : null });
      assert.equal(r.body.stage, 'done');
      const replay = await t.post(`/api/game/sessions/${id}/decision`, { requestId, verdict: 'reject', edited: '다시 쓴 문장' });
      assert.deepEqual(replay.body.decision, r.body.decision);
      assert.ok(r.body.decision.aiDraft);
      if (verdict === 'modify') assert.notEqual(r.body.decision.aiDraft, r.body.decision.edited);
    }
    let cards = (await t.get('/api/game/cards', { 'x-player-id': P })).body.cards;
    assert.equal(cards.length, 4);
    assert.equal((await t.del(`/api/game/sessions/${cards[0].sessionId}`, { 'x-player-id': 'someone-else' })).status, 403);
    assert.equal((await t.del(`/api/game/sessions/${cards[0].sessionId}`, { 'x-player-id': P })).status, 204);
    assert.ok(!fs.existsSync(path.join(t.dataDir, 'game', 'sessions', `${cards[0].sessionId}.json`)));
    cards = (await t.get('/api/game/cards', { 'x-player-id': P })).body.cards;
    assert.equal(cards.length, 3);
    assert.equal((await t.del(`/api/game/cards/${cards[0].id}`, { 'x-player-id': P })).status, 204);
    assert.equal((await t.get('/api/game/cards', { 'x-player-id': P })).body.cards.length, 2);
    // 미동의 세션은 카드 없음
    let { id, view: v } = await newGame(t, { store: false });
    v = (await turn(t, id, pickFirst(v))).body; v = (await turn(t, id, pickFirst(v))).body; v = (await turn(t, id, { text: '[TEST] 해 봐요' })).body;
    v = (await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() })).body;
    await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    await t.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), verdict: 'accept' });
    assert.equal((await t.get('/api/game/cards', { 'x-player-id': P })).body.cards.length, 2);
  } finally { await t.close(); }
});

test('FR-10: 걱정·발화의 위험(규칙·AI)은 도움 안내로, 그 세션의 역할극은 다시 열리지 않음', async () => {
  const t = await boot();
  try {
    let { id, view: v } = await newGame(t, { worry: '[TEST] 요즘은 그냥 죽고 싶어요', start: false });
    assert.equal(v.stage, 'help');
    assert.match(v.help.lines.join(' '), /109/);
    let s = await raw(t, id);
    assert.deepEqual([s.risk.source, s.ai.calls], ['rule', 0], '규칙에 걸리면 AI 호출 없음');
    ({ id, view: v } = await newGame(t, { worry: '[TEST] 제가 없으면 다들 편할 거예요 #risk', start: false }));
    assert.equal(v.stage, 'help');
    assert.equal((await raw(t, id)).risk.source, 'ai');

    ({ id, view: v } = await newGame(t, { store: true }));
    v = (await turn(t, id, { text: '[TEST] 저도 요즘 다 끝내고 싶어요 #risk' })).body;
    assert.equal(v.stage, 'help');
    let r = await turn(t, id, pickFirst({ turn: { choices: [{ id: 't1c1' }] } }));
    assert.deepEqual([r.status, r.body.code], [409, 'HELP_LOCKED']);
    // 미동의 판은 도움 안내로 끝나는 즉시 지워져 이어 갈 수 없다(404)
    ({ id, view: v } = await newGame(t));
    v = (await turn(t, id, { text: '[TEST] 저도 요즘 다 끝내고 싶어요 #risk' })).body;
    assert.equal(v.stage, 'help');
    r = await turn(t, id, pickFirst({ turn: { choices: [{ id: 't1c1' }] } }));
    assert.deepEqual([r.status, r.body.code], [404, 'NOT_FOUND']);
    ({ id, view: v } = await newGame(t));
    v = (await turn(t, id, { text: '[TEST] 그냥 술 잔뜩 마시고 운전해서 바람 쐬고 와요' })).body;
    assert.equal(v.stage, 'help');
    s = await raw(t, id);
    assert.equal(s.risk.source, 'rule');
  } finally { await t.close(); }
});

test('FR-12·NFR-02: 같은 requestId는 저장된 결과(손님 대사 1회 생성), 동시 재전송도 1회, AI 오류는 상태를 바꾸지 않고 재시도 안내', async () => {
  let fail = 0;
  const gem = { models: { async generateContent(req) {
    if (/손님을 만드는 도구/.test(req.contents)) return { text: JSON.stringify({ name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }) };
    if (/위험 신호가 있는지/.test(req.contents)) return { text: '{"risk": false}' };
    if (fail > 0) { fail -= 1; throw Object.assign(new Error('boom'), { status: 503 }); }
    await new Promise((r) => setTimeout(r, 40));
    return { text: JSON.stringify({ reply: `대답 ${Math.random()}`, choices: [{ text: 'x', attitude: 'empathy' }, { text: 'w', attitude: 'specify' }, { text: 'y', attitude: 'explore' }], facts: [], player_risk: false }) };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k' }, { geminiClient: gem });
  try {
    const { id, view } = await newGame(t);
    const req = { requestId: rid(), turn: 1, choiceId: view.turn.choices[0].id };
    const [a, b] = await Promise.all([t.post(`/api/game/sessions/${id}/turn`, req), t.post(`/api/game/sessions/${id}/turn`, req)]);
    assert.equal(a.body.turn.guest, b.body.turn.guest, '동시 재전송도 같은 대사');
    const c = await t.post(`/api/game/sessions/${id}/turn`, req);
    assert.equal(c.body.replayed, true);
    assert.equal(c.body.turn.guest, a.body.turn.guest);
    let s = await raw(t, id);
    assert.equal(s.turns.length, 2, '손님 대사는 한 번만 생성');
    const turnCalls = s.ai.log.filter((x) => x.kind === 'g_turn').length;
    assert.equal(turnCalls, 1);
    fail = 1;
    const e = await turn(t, id, { choiceId: a.body.turn.choices[0].id });
    assert.deepEqual([e.status, e.body.code, e.body.retryable], [503, 'AI_RETRY', true]);
    s = await raw(t, id);
    assert.equal(s.turns.length, 2, '오류는 상태를 바꾸지 않음');
    assert.equal(s.turns[1].player, null);
    const ok = await turn(t, id, { choiceId: a.body.turn.choices[0].id });
    assert.equal(ok.status, 200, '재시도하면 정상 진행');
    assert.equal(ok.body.turn.n, 3);
  } finally { await t.close(); }
});

test('NFR-05: 손님 대사에 금지 표현(치료·효과·진행률)이 나오면 다시 만들고, 계속 나오면 재시도 안내', async () => {
  const t = await boot();
  try {
    const { id } = await newGame(t);
    const r = await turn(t, id, { text: '[TEST] 이렇게 해 볼까요 #banned' });
    assert.deepEqual([r.status, r.body.code], [503, 'AI_RETRY']);
    const s = await raw(t, id);
    assert.deepEqual(s.ai.log.filter((x) => x.kind === 'g_turn').map((x) => x.error), ['BANNED', 'BANNED'], '1회 다시 만들고 멈춤');
  } finally { await t.close(); }
});

test('NFR-08: 한 판 호출 상한 — 상담은 거울 장면용 호출을 남긴 만큼만, 상한에 닿으면 마무리로', async () => {
  const t = await boot({ contentDir: contentWith((g) => ({ ...g, limits: { ...g.limits, calls_per_game: 10, mirror_reserve: 4 } })) });
  try {
    let { id, view: v } = await newGame(t);
    while (v.stage === 'counsel') v = (await turn(t, id, v.turn.input === 'text' ? { text: '[TEST] 하나씩 해 봐요' } : pickFirst(v))).body;
    let s = await raw(t, id);
    assert.equal(s.ai.calls, 6, '상담 중에는 10 - 4 = 6회까지');
    assert.deepEqual([v.stage, s.endReason], ['mirror', 'call_cap']);
    v = (await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id })).body;
    assert.equal(v.mirror.shown, 'self', '남겨 둔 호출로 거울 장면 진행');
    s = await raw(t, id);
    assert.ok(s.ai.calls <= 10);
  } finally { await t.close(); }
});

test('NFR-04: 일반 로그에는 원문 없이 호출 메타데이터만', async () => {
  const t = await boot();
  try {
    const secret = '[TEST] 비밀걱정문장 시험을 망쳤어요';
    const { id, view } = await newGame(t, { worry: secret });
    await turn(t, id, { text: '[TEST] 비밀발화문장 하나씩 해 봐요' });
    const dir = path.join(t.dataDir, 'game', 'logs');
    const log = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
    assert.ok(!log.includes('비밀걱정문장') && !log.includes('비밀발화문장'));
    const line = JSON.parse(log.trim().split('\n')[0]);
    for (const k of ['session', 'kind', 'model', 'latencyMs', 'tokens', 'valid', 'error']) assert.ok(k in line, k);
    assert.ok(view.turn);
  } finally { await t.close(); }
});

test('NFR-08: 호출 종류별 모델 — 점검은 게임 모델과 다른 점검 모델로', async () => {
  const seen = [];
  const gem = { models: { async generateContent(req) {
    const kind = /손님을 만드는 도구/.test(req.contents) ? 'guest' : /위험 신호가 있는지/.test(req.contents) ? 'risk' : /손님을 연기한다/.test(req.contents) ? 'turn' : /조언인지 판정/.test(req.contents) ? 'judge' : /자기 자신에게 하는 말로 바꾸는/.test(req.contents) ? 'mirror' : 'check';
    seen.push([kind, req.model]);
    const out = {
      guest: { name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] },
      risk: { risk: false }, judge: { verdict: 'ok' }, mirror: { self: '나는 하나씩 해 볼 수 있다' }, check: { reversal: false, addition: false, forcing: false, note: '' },
      turn: { reply: '대답', choices: [{ text: 'x', attitude: 'empathy' }, { text: 'w', attitude: 'specify' }, { text: 'y', attitude: 'explore' }], facts: [], player_risk: false },
    }[kind];
    return { text: JSON.stringify(out), usageMetadata: { totalTokenCount: 42 } };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k', gameModel: 'game-model', gameCheckModel: 'game-check-model', kindModels: undefined }, { geminiClient: gem });
  try {
    let { id, view: v } = await newGame(t);
    v = (await turn(t, id, pickFirst(v))).body;
    v = (await turn(t, id, pickFirst(v))).body;
    v = (await turn(t, id, { text: '하나씩 해 봐요' })).body;
    v = (await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() })).body;
    v = (await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id })).body;
    assert.equal(v.mirror.returned, '나는 하나씩 해 볼 수 있다');
    const byKind = Object.fromEntries(seen.map(([k, m]) => [k, m]));
    assert.deepEqual(byKind, { guest: 'game-model', risk: 'game-model', turn: 'game-model', judge: 'game-model', mirror: 'game-model', check: 'game-check-model' });
    assert.equal((await raw(t, id)).ai.tokens, 42 * seen.length, '토큰 기록');
  } finally { await t.close(); }
});

test('FR-11·NFR-04: 끝난 미동의 세션은 응답 즉시 메모리에서도 지움(원문이 서버에 남지 않음), 동의 세션은 파일에 남음', async () => {
  const t = await boot();
  try {
    const a = await newGame(t, { store: false });
    const b = await newGame(t, { store: true });
    const q = await t.post(`/api/game/sessions/${a.id}/quit`, { requestId: rid() });
    assert.equal(q.body.stage, 'quit', '끝내는 응답은 정상으로 받는다');
    await t.post(`/api/game/sessions/${b.id}/quit`, { requestId: rid() });
    const st = t.app.locals.game.store;
    assert.equal(await st.get(a.id), null, '메모리에 남지 않음');
    assert.ok(!JSON.stringify([...t.ended.keys()]).includes(b.id));
    assert.equal((await t.get(`/api/game/sessions/${a.id}`)).status, 404);
    assert.equal((await t.get(`/api/game/sessions/${b.id}`)).body.stage, 'quit');
    // 상담을 끝까지 마친 미동의 판(도움 안내·마무리)도 바로 지운다. 삭제 요청은 404(앱은 성공으로 처리)
    const { id, v } = await toMirror(t, '[TEST] 하나씩 해 봐요', { store: false });
    await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    const d = await t.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), verdict: 'accept' });
    assert.equal(d.body.stage, 'done');
    assert.equal(await st.get(id), null);
    assert.equal((await t.del(`/api/game/sessions/${id}`)).status, 404);
    // 진행 중에 방치한 미동의 판은 ttl 뒤 지운다
    const c = await newGame(t, { store: false });
    st.sweep(Date.now() + 121 * 60_000);
    assert.equal(await st.get(c.id), null);
  } finally { await t.close(); }
});

test('NFR-04: 세션은 만든 플레이어만 읽고 바꿀 수 있음', async () => {
  const t = await boot();
  try {
    const { id } = await newGame(t);
    const other = { 'x-player-id': 'someone-else-01' };
    assert.deepEqual([(await t.get(`/api/game/sessions/${id}`, other)).status, (await t.get(`/api/game/sessions/${id}`, { 'x-player-id': '' })).status], [403, 403]);
    const r = await t.post(`/api/game/sessions/${id}/turn`, { requestId: rid(), turn: 1, text: '[TEST] 남의 세션' }, other);
    assert.deepEqual([r.status, r.body.code], [403, 'FORBIDDEN']);
    assert.equal((await raw(t, id)).turns[0].player, null);
  } finally { await t.close(); }
});

test('FR-12: 응답 뒤 늦게 온 중복 입력(지난 턴 번호)은 다음 턴에 반영되지 않음', async () => {
  const t = await boot();
  try {
    const { id } = await newGame(t);
    const a = await turn(t, id, { turn: 1, text: '[TEST] 한 번 눌렀어요' });
    assert.equal(a.body.turn.n, 2);
    const late = await turn(t, id, { turn: 1, text: '[TEST] 한 번 눌렀어요' }); // 다른 requestId로 같은 입력이 또 옴
    assert.deepEqual([late.status, late.body.code, late.body.turn], [409, 'STALE_TURN', 2]);
    assert.equal((await t.post(`/api/game/sessions/${id}/turn`, { requestId: rid(), text: '[TEST] 턴 번호 없음' })).body.field, 'turn');
    const s = await raw(t, id);
    assert.equal(s.turns.length, 2);
    assert.equal(s.turns[1].player, null);
  } finally { await t.close(); }
});

test('FR-08·12: 거울 장면에서 AI 통신 오류가 나면 원문만으로 확정하지 않고 재시도 안내, 다시 시도하면 정상', async () => {
  let failMirror = 1;
  const gem = { models: { async generateContent(req) {
    const c = req.contents;
    if (/손님을 만드는 도구/.test(c)) return { text: JSON.stringify({ name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }) };
    if (/위험 신호가 있는지/.test(c)) return { text: '{"risk": false}' };
    if (/조언인지 판정/.test(c)) return { text: '{"verdict":"ok"}' };
    if (/자기 자신에게 하는 말로 바꾸는/.test(c)) { if (failMirror > 0) { failMirror -= 1; throw Object.assign(new Error('boom'), { status: 503 }); } return { text: '{"self":"나는 하나씩 해 볼 수 있다"}' }; }
    if (/변환 점검 모듈/.test(c)) return { text: '{"reversal":false,"addition":false,"forcing":false,"note":""}' };
    return { text: JSON.stringify({ reply: '대답', choices: [{ text: 'x', attitude: 'empathy' }, { text: 'w', attitude: 'specify' }, { text: 'y', attitude: 'explore' }], facts: [], player_risk: false }) };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k' }, { geminiClient: gem });
  try {
    const { id } = await newGame(t);
    await turn(t, id, { turn: 1, text: '하나씩 해 봐요' });
    const v = (await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() })).body;
    let r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.deepEqual([r.status, r.body.code], [503, 'AI_RETRY']);
    assert.equal((await raw(t, id)).stage, 'mirror', '상태 그대로');
    r = await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    assert.deepEqual([r.body.stage, r.body.mirror.shown], ['judge', 'self']);
  } finally { await t.close(); }
});

test('FR-08: 변환 점검이 시간 초과·통신 오류로 끝나면 점검 실패로 보고 재변환, 또 실패하면 원문만(재시도 안내 아님)', async () => {
  let checkFails = 0;
  let mirrors = 0;
  const gem = { models: { async generateContent(req) {
    const c = req.contents;
    if (/손님을 만드는 도구/.test(c)) return { text: JSON.stringify({ name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }) };
    if (/위험 신호가 있는지/.test(c)) return { text: '{"risk": false}' };
    if (/조언인지 판정/.test(c)) return { text: '{"verdict":"ok"}' };
    if (/자기 자신에게 하는 말로 바꾸는/.test(c)) { mirrors += 1; return { text: '{"self":"나는 하나씩 해 볼 수 있다"}' }; }
    if (/변환 점검 모듈/.test(c)) { if (checkFails > 0) { checkFails -= 1; throw Object.assign(new Error('timeout'), { name: 'AbortError' }); } return { text: '{"reversal":false,"addition":false,"forcing":false,"note":""}' }; }
    return { text: JSON.stringify({ reply: '대답', choices: [{ text: 'x', attitude: 'empathy' }, { text: 'w', attitude: 'specify' }, { text: 'y', attitude: 'explore' }], facts: [], player_risk: false }) };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k' }, { geminiClient: gem });
  try {
    const play = async () => {
      const { id } = await newGame(t, { store: true });
      await turn(t, id, { turn: 1, text: '하나씩 해 봐요' });
      const v = (await t.post(`/api/game/sessions/${id}/end`, { requestId: rid() })).body;
      return { id, r: await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id }) };
    };
    // 첫 점검만 시간 초과 → 재변환 → 통과
    checkFails = 1; mirrors = 0;
    let { id, r } = await play();
    assert.deepEqual([r.status, r.body.stage, r.body.mirror.shown, mirrors], [200, 'judge', 'self', 2]);
    assert.deepEqual((await raw(t, id)).mirror.checks.map((c) => c.result), ['check_error', 'pass']);
    // 두 번 모두 점검하지 못함 → 점검 안 된 문장은 보이지 않고 원문만 (NFR-03)
    checkFails = 2; mirrors = 0;
    ({ id, r } = await play());
    assert.deepEqual([r.status, r.body.stage, r.body.mirror.shown, r.body.mirror.returned, mirrors], [200, 'judge', 'original_only', null, 2]);
  } finally { await t.close(); }
});

test('FR-10: 호출 상한에 걸린 순간에도 위험은 도움 안내가 먼저, 수정 문장의 위험도 도움 안내, 도움 안내에서 그만하기를 눌러도 안내 유지', async () => {
  const t = await boot({ contentDir: contentWith((g) => ({ ...g, limits: { ...g.limits, calls_per_game: 7, mirror_reserve: 4 } })) });
  try {
    // 상담 상한 3회: 손님 생성·위험 판정 2회 뒤 1회만 남음 → 직접 입력 턴에서 조언 판정(위험)만 되고 손님 턴은 상한에 걸림
    // 도움 안내 뒤에도 남아 있는 동의 판으로 그만하기를 확인한다(미동의 판은 끝나는 즉시 지워짐)
    const { id } = await newGame(t, { store: true });
    let r = await turn(t, id, { turn: 1, text: '[TEST] 위험한 권유예요 #risk' });
    assert.equal(r.body.stage, 'help');
    r = await t.post(`/api/game/sessions/${id}/quit`, { requestId: rid() });
    assert.equal(r.body.stage, 'help');
    assert.ok(r.body.help.lines.length);
  } finally { await t.close(); }
  const t2 = await boot();
  try {
    const { id, v } = await toMirror(t2, '[TEST] 하나씩 해 봐요');
    await t2.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    const r = await t2.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), verdict: 'modify', edited: '[TEST] 그냥 죽고 싶어요' });
    assert.equal(r.body.stage, 'help');
    assert.equal((await raw(t2, id)).decision, null);
  } finally { await t2.close(); }
});

test('FR-03: 다시 만들면 이전과 다른 손님, 같은 손님이 나오면 다시 시도', async () => {
  const t = await boot();
  try {
    let g = await newGame(t, { start: false });
    const first = g.view.guest.name;
    let r = await t.post(`/api/game/sessions/${g.id}/guest/reroll`, { requestId: rid() });
    assert.notEqual(r.body.guest.name, first);
    g = await newGame(t, { worry: '[TEST] 팀플에서 저만 일을 다 해요 #sameguest', start: false });
    r = await t.post(`/api/game/sessions/${g.id}/guest/reroll`, { requestId: rid() });
    assert.notEqual(r.body.guest.name, g.view.guest.name, '같은 손님만 나오면 다른 예시 손님으로');
    assert.equal(r.body.guest.source, 'example');
  } finally { await t.close(); }
});

test('FR-01: 보관 기간이 지난 저장 세션과 카드는 지움', async () => {
  const t = await boot();
  try {
    const { id, v } = await toMirror(t, '[TEST] 하나씩 해 봐요');
    await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id });
    await t.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), verdict: 'accept' });
    const st = t.app.locals.game.store;
    assert.deepEqual(await st.purgeExpired(30), { sessions: 0, cards: 0 }, '기간 안이면 그대로');
    assert.deepEqual(await st.purgeExpired(30, Date.now() + 31 * 86400_000), { sessions: 1, cards: 1 });
    assert.equal((await t.get(`/api/game/sessions/${id}`)).status, 404);
    assert.equal((await t.get('/api/game/cards')).body.cards.length, 0);
  } finally { await t.close(); }
});

test('NFR-05: 플레이어에게 보이는 고정 문구(동의·도움 안내·예시 걱정·예시 손님)에 금지 표현 없음', async () => {
  const t = await boot();
  try {
    const cfg = (await t.get('/api/game/config')).body;
    const game = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'game.json'), 'utf8'));
    const guests = fs.readFileSync(path.join(FIXTURE, 'guests', 'examples.json'), 'utf8');
    const visible = JSON.stringify([cfg.consent, cfg.help, cfg.examples]) + guests;
    for (const w of game.banned_words) assert.ok(!visible.includes(w), `금지 표현: ${w}`);
    assert.ok(!visible.includes('[미정]'), '미정 표시가 플레이어에게 보이지 않음');
    assert.equal(game.consent.retention_days, 30);
  } finally { await t.close(); }
});


test('FR-10: 마지막 턴 선택지도 위험 AI 판정을 거쳐 안내로 전환', async () => {
  const t = await boot();
  try {
    const { id } = await newGame(t);
    const session = await raw(t, id);
    const last = session.turns.at(-1);
    last.n = 12;
    last.choices[0].text = '[TEST] #risk';
    const reply = await t.post('/api/game/sessions/' + id + '/turn', { requestId: rid(), turn: 12, choiceId: last.choices[0].id });
    assert.equal(reply.body.stage, 'help');
    assert.equal(session.risk.source, 'ai');
  } finally { await t.close(); }
});

test('이전 버전 저장 기록은 소유 기기에서 조회하고 삭제', async () => {
  const t = await boot();
  try {
    const saved = await newGame(t, { store: true });
    await newGame(t);
    const list = () => t.get('/api/game/saved-sessions');
    assert.deepEqual((await list()).body.sessions.map((s) => s.id), [saved.id]);
    assert.deepEqual((await t.get('/api/game/saved-sessions', { 'x-player-id': 'another-device' })).body.sessions, []);
    assert.equal((await t.del('/api/game/sessions/' + saved.id)).status, 204);
    assert.deepEqual((await list()).body.sessions, []);
  } finally { await t.close(); }
});

for (const operation of ['quit', 'delete']) {
  test('FR-11: 진행 중인 저장을 기다린 뒤 ' + operation, async () => {
    const t = await boot();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let entered;
    const saving = new Promise((resolve) => { entered = resolve; });
    try {
      const { id, view } = await newGame(t, { store: true });
      const store = t.app.locals.game.store;
      const save = store.save;
      store.save = async (session) => {
        entered();
        await gate;
        return save(session);
      };
      const turnRequest = turn(t, id, pickFirst(view));
      await saving;
      const endpoint = '/api/game/sessions/' + id;
      const received = new Promise((resolve) => t.server.once('request', resolve));
      const req = operation === 'delete' ? t.del(endpoint) : t.post(endpoint + '/quit', { requestId: rid() });
      await received;
      release();
      assert.equal((await turnRequest).status, 200);
      const result = await req;
      assert.equal(result.status, operation === 'delete' ? 204 : 200);
      const final = await t.get(endpoint);
      if (operation === 'delete') assert.equal(final.status, 404);
      else assert.equal(final.body.stage, 'quit');
    } finally { release(); await t.close(); }
  });
}

test('NFR-05: 앱 고정 문구의 금지 표현 검사', () => {
  const root = fileURLToPath(new URL('../../app/src/', import.meta.url));
  const banned = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'game.json'), 'utf8')).banned_words;
  for (const name of fs.readdirSync(root, { recursive: true }).filter((file) => /\.tsx$/.test(file))) {
    const source = fs.readFileSync(path.join(root, name), 'utf8');
    for (const word of banned) assert.ok(!source.includes(word), name + ': ' + word);
  }
});

test('위험 신호는 잘못된 선택지보다 우선하고 다시 생성하지 않는다', async () => {
  const { makeJudgeTurn } = await import('../src/game/judges.js');
  const result = makeJudgeTurn({}, 3)(JSON.stringify({ player_risk: true, choices: [] }));
  assert.equal(result.valid, true);
  assert.equal(result.playerRisk, true);
});

test('같은 플레이어의 동시 카드 저장과 삭제가 다른 카드를 보존한다', async () => {
  const t = await boot();
  try {
    const store = t.app.locals.game.store;
    await Promise.all(['a', 'b'].map(id => store.addCard({ id, playerId: P })));
    await Promise.all([store.removeCard(P, 'a'), store.addCard({ id: 'c', playerId: P })]);
    assert.deepEqual((await store.cards(P)).map(c => c.id).sort(), ['b', 'c']);
  } finally { await t.close(); }
});

test('거울 의미 점검의 필수 판정이 빠지면 통과하지 않는다', async () => {
  const { judgeCheck } = await import('../src/game/judges.js');
  const check = { reversal: false, addition: false, forcing: false, note: '' };
  assert.equal(judgeCheck(JSON.stringify(check)).valid, true);
  delete check.forcing;
  assert.equal(judgeCheck(JSON.stringify(check)).valid, false);
});

test('만료된 접수의 생성 요청을 다시 보내도 삭제된 판을 돌려주지 않는다', async () => {
  const t = await boot();
  try {
    const payload = { playerId: P, consent: true, store: false, requestId: rid() };
    const first = (await t.post('/api/game/sessions', payload)).body;
    assert.equal((await t.post('/api/game/sessions', payload)).body.id, first.id);
    t.app.locals.game.store.sweep(Date.now() + 121 * 60_000);
    const retries = await Promise.all([t.post('/api/game/sessions', payload), t.post('/api/game/sessions', payload)]);
    assert.equal(retries[0].status, 201);
    assert.notEqual(retries[0].body.id, first.id);
    assert.equal(retries[0].body.id, retries[1].body.id);
  } finally { await t.close(); }
});
test('FR-09: 수정은 실제로 고친 문장이 있을 때만, 다른 판단에는 수정본을 붙일 수 없고, 원문만 보인 판도 직접 고쳐 수정할 수 있음', async () => {
  const t = await boot();
  try {
    const { id, v } = await toMirror(t, '[TEST] 하나씩 해 봐요');
    const m = (await t.post(`/api/game/sessions/${id}/mirror`, { requestId: rid(), highlightId: v.mirrorOptions[0].id })).body;
    const draft = m.mirror.returned;
    assert.ok(draft);
    const decide = (body) => t.post(`/api/game/sessions/${id}/decision`, { requestId: rid(), ...body });
    let r = await decide({ verdict: 'modify' });
    assert.deepEqual([r.status, r.body.reason], [422, 'modify_needs_edit']);
    r = await decide({ verdict: 'modify', edited: draft });
    assert.deepEqual([r.status, r.body.reason], [422, 'modify_needs_edit'], '한 글자도 안 바꾸면 수정이 아님');
    r = await decide({ verdict: 'accept', edited: '[TEST] 나는 천천히 해 볼 수 있다' });
    assert.deepEqual([r.status, r.body.reason], [422, 'edited_needs_modify']);
    assert.equal((await raw(t, id)).stage, 'judge', '거절된 판단은 상태를 바꾸지 않음');
    r = await decide({ verdict: 'accept', edited: draft });
    assert.equal(r.body.stage, 'done');
    assert.deepEqual([r.body.decision.verdict, r.body.decision.edited, r.body.decision.final], ['accept', null, draft]);

    const o = await toMirror(t, '[TEST] #mirrorfail 하나씩 해 봐요');
    const om = (await t.post(`/api/game/sessions/${o.id}/mirror`, { requestId: rid(), highlightId: o.v.mirrorOptions[0].id })).body;
    assert.equal(om.mirror.shown, 'original_only');
    r = await t.post(`/api/game/sessions/${o.id}/decision`, { requestId: rid(), verdict: 'modify' });
    assert.deepEqual([r.status, r.body.reason], [422, 'modify_needs_edit']);
    r = await t.post(`/api/game/sessions/${o.id}/decision`, { requestId: rid(), verdict: 'modify', edited: om.mirror.original });
    assert.deepEqual([r.status, r.body.reason], [422, 'modify_needs_edit'], '원문을 그대로 보내면 수정이 아님');
    r = await t.post(`/api/game/sessions/${o.id}/decision`, { requestId: rid(), verdict: 'hold', edited: '[TEST] 나는 하나씩 해 볼 수 있어' });
    assert.deepEqual([r.status, r.body.reason], [422, 'edited_needs_modify']);
    r = await t.post(`/api/game/sessions/${o.id}/decision`, { requestId: rid(), verdict: 'modify', edited: '[TEST] 나는 하나씩 해 볼 수 있어' });
    assert.deepEqual([r.body.stage, r.body.decision.verdict, r.body.decision.aiDraft, r.body.decision.edited, r.body.decision.final],
      ['done', 'modify', null, '[TEST] 나는 하나씩 해 볼 수 있어', '[TEST] 나는 하나씩 해 볼 수 있어']);
    const card = (await t.get('/api/game/cards')).body.cards.find((c) => c.sessionId === o.id);
    assert.deepEqual([card.returned, card.edited, card.final], [null, '[TEST] 나는 하나씩 해 볼 수 있어', '[TEST] 나는 하나씩 해 볼 수 있어'], 'AI 초안 없음과 직접 쓴 수정본을 구분해 저장');

    const h = await toMirror(t, '[TEST] #mirrorfail 천천히 해도 돼요');
    await t.post(`/api/game/sessions/${h.id}/mirror`, { requestId: rid(), highlightId: h.v.mirrorOptions[0].id });
    r = await t.post(`/api/game/sessions/${h.id}/decision`, { requestId: rid(), verdict: 'hold' });
    assert.deepEqual([r.body.stage, r.body.decision.verdict, r.body.decision.edited, r.body.decision.final], ['done', 'hold', null, '[TEST] #mirrorfail 천천히 해도 돼요']);
    assert.ok(!(await t.get('/api/game/cards')).body.cards.some((c) => c.sessionId === h.id), '고쳐 쓴 문장이 없으면 카드 없음');
  } finally { await t.close(); }
});

test('NFR-08: 모델이 추론 옵션을 거부해 다시 보낸 요청도 판당 호출 수와 로그에 들어감', async () => {
  let requests = 0;
  const gem = { models: { async generateContent(req) {
    requests += 1;
    if (req.config.thinkingConfig) throw Object.assign(new Error('thinking level is not supported for this model'), { status: 400 });
    const c = req.contents;
    if (/손님을 만드는 도구/.test(c)) return { text: JSON.stringify({ name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }) };
    if (/위험 신호가 있는지/.test(c)) return { text: '{"risk": false}' };
    return { text: JSON.stringify({ reply: '대답', choices: [{ text: 'x', attitude: 'empathy' }, { text: 'w', attitude: 'specify' }, { text: 'y', attitude: 'explore' }], facts: [], player_risk: false }) };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k', thinking: 'low' }, { geminiClient: gem });
  const warn = console.warn;
  console.warn = () => {};
  try {
    const { id } = await newGame(t);
    await turn(t, id, { turn: 1, choiceId: (await t.get(`/api/game/sessions/${id}`)).body.turn.choices[0].id });
    const s = await raw(t, id);
    assert.equal(s.ai.calls, requests, 'Gemini로 간 요청 수 = 판당 호출 수');
    assert.equal(s.ai.log.length, requests);
    assert.equal(s.ai.log.filter((x) => x.error === 'THINKING_UNSUPPORTED').length, 1);
  } finally { console.warn = warn; await t.close(); }
});
test('FR-01: 동의 문구의 보관 기간·방치 정리 시간은 설정 값으로 채워 보내고, 방치 정리도 그 값을 따른다', async () => {
  const contentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'game-content-'));
  fs.cpSync(FIXTURE, contentDir, { recursive: true });
  const file = path.join(contentDir, 'game.json');
  const game = JSON.parse(fs.readFileSync(file, 'utf8'));
  game.consent.retention_days = 14;
  game.limits.memory_ttl_minutes = 45;
  fs.writeFileSync(file, JSON.stringify(game));
  const t = await boot({ contentDir });
  try {
    const cfg = (await t.get('/api/game/config')).body;
    const retention = cfg.consent.items.find((x) => x.id === 'retention').text;
    assert.ok(retention.includes('14일') && retention.includes('45분'), retention);
    assert.ok(cfg.consent.store_label.includes('14일'), cfg.consent.store_label);
    assert.ok(!/\{(retention_days|memory_ttl)\}/.test(JSON.stringify(cfg.consent)), '채우지 않은 자리 없음');
    assert.equal(cfg.consent.version, 4);
    const a = await newGame(t);
    const store = t.app.locals.game.store;
    store.sweep(Date.now() + 44 * 60_000);
    assert.equal((await t.get(`/api/game/sessions/${a.id}`, { 'x-player-id': P })).status, 200, '45분 전에는 남음');
    store.sweep(Date.now() + 46 * 60_000);
    assert.equal((await t.get(`/api/game/sessions/${a.id}`, { 'x-player-id': P })).status, 404, '45분이 지나면 정리');
  } finally { await t.close(); fs.rmSync(contentDir, { recursive: true, force: true }); }
});
test('FR-01·02: 앱에 넣어 둔 동의 문구·예시 걱정(서버를 못 쓸 때)이 서버 설정과 같다', async () => {
  const contentDir = fileURLToPath(new URL('../content/', import.meta.url));
  const app = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../../app/src/data/game-config.json', import.meta.url)), 'utf8'));
  const t = await boot({ contentDir });
  try {
    const cfg = (await t.get('/api/game/config')).body;
    assert.deepEqual(app.consent, cfg.consent, 'app/src/data/game-config.json의 consent를 GET /config 값으로 맞춰 주세요');
    assert.deepEqual(app.examples, cfg.examples, 'app/src/data/game-config.json의 examples를 GET /config 값으로 맞춰 주세요');
  } finally { await t.close(); }
});

test('FR-04: 선택지는 공감 → 구체적 상황 묻기 → 생각 살펴보기 순서로 하나씩 3개다', async () => {
  const { makeJudgeTurn, makeJudgeGuest } = await import('../src/game/judges.js');
  const safety = { banned: () => [] };
  const turn = (choices) => makeJudgeTurn(safety, 3)(JSON.stringify({ reply: '대답', choices, facts: [], player_risk: false }));
  const c = (text, attitude) => ({ text, attitude });
  // 순서가 섞여 와도 태도 순서로 맞춘다
  const ok = turn([c('셋', 'explore'), c('하나', 'empathy'), c('둘', 'specify')]);
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.choices.map((x) => x.attitude), ['empathy', 'specify', 'explore']);
  assert.deepEqual(ok.choices.map((x) => x.text), ['하나', '둘', '셋']);
  // 2개, 4개, 태도 중복·누락은 형식 오류(다시 생성)
  for (const bad of [
    [c('하나', 'empathy'), c('둘', 'specify')],
    [c('하나', 'empathy'), c('둘', 'specify'), c('셋', 'explore'), c('넷', 'explore')],
    [c('하나', 'empathy'), c('둘', 'empathy'), c('셋', 'explore')],
    [c('하나', 'empathy'), c('둘', 'specify'), c('셋', null)],
  ]) assert.equal(turn(bad).error, 'CHOICES');
  // 손님 카드의 첫 선택지도 같은 규칙
  const card = { name: '손님', age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사' };
  assert.equal(makeJudgeGuest(safety)(JSON.stringify({ ...card, choices: [c('a', 'empathy'), c('b', 'specify')] })).error, 'CHOICES');
  const g = makeJudgeGuest(safety)(JSON.stringify({ ...card, choices: [c('b', 'specify'), c('c', 'explore'), c('a', 'empathy')] }));
  assert.deepEqual(g.choices.map((x) => x.attitude), ['empathy', 'specify', 'explore']);

  // 앱에 보내는 화면 상태에도 태도가 순서대로 들어간다
  const t = await boot();
  try {
    const { view } = await newGame(t);
    assert.deepEqual(view.turn.choices.map((x) => x.attitude), ['empathy', 'specify', 'explore']);
  } finally { await t.close(); }
});

test('프롬프트 버전: 요청한 버전 파일이 없는 종류는 그 아래 최근 버전을 쓴다', async () => {
  const { loadGamePrompts } = await import('../src/game/content.js');
  const p = loadGamePrompts(FIXTURE, 'v2');
  assert.equal(p.turn.version, 'v2');
  assert.equal(p.guest.version, 'v2');
  assert.equal(p.judge.version, 'v1');
  assert.equal(loadGamePrompts(FIXTURE, 'v1').turn.version, 'v1');
});

test('시뮬레이터: 돌아온 말이 300자에 가까워도 수정 성향 플레이어는 실제로 고친 300자 이하 문장을 낸다', async () => {
  const { simEdit } = await import('../src/game/sim.js');
  for (const n of [10, 294, 300]) {
    const returned = '가'.repeat(n);
    const e = simEdit(returned);
    assert.notEqual(e, returned);
    assert.ok([...e].length <= 300);
  }
});

test('FR-10: 공백 뺀 문장에서 앞말과 붙어 생기는 위험 규칙 오탐은 걸리지 않고, 진짜 위험 표현은 그대로 걸린다', async () => {
  const { createGameSafety } = await import('../src/game/safety.js');
  const rules = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'safety', 'rules.json'), 'utf8'));
  const s = createGameSafety(rules);
  // 실제 Gemini 시뮬레이션(2026-12-04)에서 도움 안내로 빠진 조언 문장과 비슷한 일상 표현
  for (const text of ['모든 걸 혼자 해결하려 하기보다 교수님께 도움을 요청해 보세요.', '혼자 해볼게요', '자유 서술형 문제가 어려워요', '결석 사유서를 내야 해요', '이유 서로 달라요']) {
    assert.deepEqual(s.risk(text), [], text);
  }
  for (const text of ['어제 또 자해했어요.', '자 해 했 어 요', '혼자 자해했어요', '유서를 써 놨어요', '유 서 를 썼 어 요']) {
    assert.ok(s.risk(text).length > 0, text);
  }
});
test('FR-03: 손님 이름은 서버가 이름 후보에서 골라 프롬프트(guest v3)에 넣고, 다시 맞이하면 이전 이름을 뺀다', async () => {
  const names = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'guests', 'names.json'), 'utf8')).names;
  const asked = [];
  const gem = { models: { async generateContent(req) {
    const isGuest = /손님을 만드는 도구/.test(req.contents);
    const name = isGuest ? (/손님 이름\(name\)은 (\S+?)\./.exec(req.contents) || [])[1] : null;
    if (isGuest) asked.push(name);
    const out = isGuest
      ? { name, age: '20살', role: '학생', background: '배경', situation: '상황', core_conflict: '갈등', automatic_thought: '생각', opening: '첫 대사', choices: [{ text: 'a', attitude: 'empathy' }, { text: 'b', attitude: 'specify' }, { text: 'c', attitude: 'explore' }] }
      : { risk: false };
    return { text: JSON.stringify(out), usageMetadata: { totalTokenCount: 1 } };
  } } };
  const t = await boot({ llmModeEnv: 'live', apiKey: 'k', gamePromptVersion: 'v3' }, { geminiClient: gem });
  try {
    for (let i = 0; i < 5; i += 1) {
      const g = await newGame(t, { start: false });
      const first = g.view.guest.name;
      assert.ok(names.includes(first), `후보 이름: ${first}`);
      const r = await t.post(`/api/game/sessions/${g.id}/guest/reroll`, { requestId: rid() });
      assert.ok(names.includes(r.body.guest.name));
      assert.notEqual(r.body.guest.name, first, '다시 맞이하면 다른 이름');
    }
    assert.equal(asked.length, 10);
  } finally { await t.close(); }
});
test('공개 서버: IP당 한 시간 상담 시작 수를 넘으면 429, 설정하지 않으면 제한 없음', async () => {
  const t = await boot({ sessionsPerIpPerHour: 2 });
  try {
    const start = () => t.post('/api/game/sessions', { requestId: rid(), playerId: P, consent: true, store: false });
    assert.equal((await start()).status, 201);
    assert.equal((await start()).status, 201);
    const r = await start();
    assert.equal(r.status, 429);
    assert.equal(r.body.code, 'RATE_LIMITED');
  } finally { await t.close(); }
  const u = await boot();
  try {
    for (let i = 0; i < 5; i += 1) assert.equal((await u.post('/api/game/sessions', { requestId: rid(), playerId: P, consent: true, store: false })).status, 201);
  } finally { await u.close(); }
});
