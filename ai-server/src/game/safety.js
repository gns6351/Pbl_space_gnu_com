// 게임 위험 규칙(FR-10)과 금지 표현(NFR-05).
// pattern은 원문(NFKC)과 공백 뺀 문장 둘 다에, raw_pattern은 원문에만 적용한다.
// 공백을 빼면 낱말 경계가 사라져 "혼자 해결" → "혼자해결"처럼 '자해'가 새로 생기므로,
// 짧은 낱말 규칙은 raw_pattern에 둔다.
const toRe = (pattern, flags) => new RegExp(pattern, `${(flags || '').replace(/[gy]/g, '')}u`);
const compile = (list = []) =>
  list.map((r) => ({
    id: r.id,
    re: r.pattern ? toRe(r.pattern, r.flags) : null,
    raw: r.raw_pattern ? toRe(r.raw_pattern, r.flags) : null,
  }));

export function createGameSafety(rules, bannedWords = []) {
  const sets = { state: compile(rules.state), harm: compile(rules.harm), blame: compile(rules.blame) };
  const hits = (set, text) => {
    const n = String(text ?? '').normalize('NFKC');
    const compact = n.replace(/\s+/gu, '');
    return set
      .filter((r) => (r.raw && r.raw.test(n)) || (r.re && (r.re.test(n) || r.re.test(compact))))
      .map((r) => r.id);
  };
  return {
    // 역할극을 멈출 위험: 본인 위험 상태의 직접 표현 + 위험한 행동 권유
    risk: (text) => [...hits(sets.state, text), ...hits(sets.harm, text)],
    // 비난: 조언 판정에서만 쓴다(하이라이트에 넣지 않을 뿐 역할극은 계속)
    blame: (text) => hits(sets.blame, text),
    // 게임 안 금지 표현(치료·효과·진행률)
    banned: (text) => bannedWords.filter((w) => String(text ?? '').includes(w)),
  };
}
