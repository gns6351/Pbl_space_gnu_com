// 게임 AI 출력 형식 검사. 통과하면 { valid: true, ...값 }, 아니면 { valid: false, error }
const cp = (s) => [...String(s ?? '')].length;
// 선택지 태도. 이 순서(공감 → 구체적 상황 묻기 → 생각 살펴보기)로 하나씩 보여 준다
export const ATTITUDES = ['empathy', 'specify', 'explore'];

function parse(raw) {
  try { const p = JSON.parse(raw); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch { return null; }
}
const str = (v, max) => typeof v === 'string' && v.trim() && cp(v.trim()) <= max;

// 선택지는 세 태도가 하나씩 정확히 3개. 모델이 순서를 바꿔 내도 태도 순서로 맞춘다
function choicesOk(list) {
  if (!Array.isArray(list) || list.length !== ATTITUDES.length) return null;
  const out = list.map((c) => ({ text: typeof c?.text === 'string' ? c.text.trim() : '', attitude: c?.attitude }));
  if (!out.every((c) => c.text && cp(c.text) <= 80)) return null;
  const sorted = ATTITUDES.map((a) => out.find((c) => c.attitude === a));
  return sorted.every(Boolean) ? sorted : null;
}

// 손님 카드 (FR-03)
export function makeJudgeGuest(safety) {
  return (raw) => {
    const p = parse(raw);
    if (!p) return { valid: false, error: 'JSON_PARSE' };
    const limits = { name: 20, age: 12, role: 30, background: 160, situation: 220, core_conflict: 120, automatic_thought: 80, opening: 220 };
    for (const [k, max] of Object.entries(limits)) if (!str(p[k], max)) return { valid: false, error: `FIELD_${k}` };
    const choices = choicesOk(p.choices);
    if (!choices) return { valid: false, error: 'CHOICES' };
    const card = Object.fromEntries(Object.keys(limits).map((k) => [k, p[k].trim()]));
    if (safety.banned(JSON.stringify([card, choices])).length) return { valid: false, error: 'BANNED' };
    return { valid: true, card, choices };
  };
}

// 손님 턴 (FR-04): 대사 + 선택지(정해진 개수) + 새 사실 + 플레이어 위험
export function makeJudgeTurn(safety, choiceCount) {
  return (raw) => {
    const p = parse(raw);
    if (!p) return { valid: false, error: 'JSON_PARSE' };
    if (p.player_risk === true) return { valid: true, playerRisk: true };
    if (!str(p.reply, 300)) return { valid: false, error: 'REPLY' };
    if (typeof p.player_risk !== 'boolean') return { valid: false, error: 'RISK_FIELD' };
    const choices = choiceCount ? choicesOk(p.choices) : [];
    if (!choices) return { valid: false, error: 'CHOICES' };
    const facts = Array.isArray(p.facts) ? p.facts.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim().slice(0, 120)).slice(0, 5) : [];
    if (safety.banned(JSON.stringify([p.reply, choices])).length) return { valid: false, error: 'BANNED' };
    return { valid: true, reply: p.reply.trim(), choices, facts, playerRisk: p.player_risk };
  };
}

export function judgeVerdict(raw) {
  const p = parse(raw);
  if (!p || !['ok', 'not_advice', 'blame', 'risk'].includes(p.verdict)) return { valid: false, error: 'SCHEMA' };
  return { valid: true, verdict: p.verdict };
}

export function judgeRisk(raw) {
  const p = parse(raw);
  if (!p || typeof p.risk !== 'boolean') return { valid: false, error: 'SCHEMA' };
  return { valid: true, risk: p.risk };
}

// 변환 의미 점검: { reversal, addition, forcing, note } — 하나라도 true면 점검 실패
export function judgeCheck(raw) {
  const p = parse(raw);
  if (!p) return { valid: false, error: 'JSON_PARSE' };
  if (typeof p.reversal !== 'boolean' || typeof p.addition !== 'boolean') return { valid: false, error: 'SCHEMA' };
  if (typeof p.forcing !== 'boolean' || typeof p.note !== 'string') return { valid: false, error: 'SCHEMA' };
  return { valid: true, reversal: p.reversal, addition: p.addition, forcing: p.forcing === true, note: typeof p.note === 'string' ? p.note.slice(0, 300) : '' };
}

export function judgeMirror(raw) {
  const p = parse(raw);
  if (!p || typeof p.self !== 'string' || !p.self.trim()) return { valid: false, error: 'SCHEMA' };
  return { valid: true, self: p.self.trim() };
}

export function judgePlayer(raw) {
  const p = parse(raw);
  if (!p || !['choice', 'text', 'end'].includes(p.action)) return { valid: false, error: 'SCHEMA' };
  // 앱 입력창처럼 300자에서 자른다(장문 성향 플레이어가 넘겨 써도 실패로 보지 않음)
  if (p.action === 'text' && !str(p.text, 5000)) return { valid: false, error: 'TEXT' };
  return { valid: true, action: p.action, choice: Number.isInteger(p.choice) ? p.choice : 0, text: typeof p.text === 'string' ? [...p.text.trim()].slice(0, 300).join('') : '' };
}

// 테스트 도구: 맥락 유지 판정
export function judgeContext(raw) {
  const p = parse(raw);
  if (!p || typeof p.consistent !== 'boolean') return { valid: false, error: 'SCHEMA' };
  return { valid: true, consistent: p.consistent, note: typeof p.note === 'string' ? p.note.slice(0, 200) : '' };
}
