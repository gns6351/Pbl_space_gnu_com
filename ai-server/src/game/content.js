// 게임 콘텐츠(content/)와 프롬프트(content/prompts/) 읽기. 요청마다 읽어 수정이 바로 반영된다.
import fs from 'node:fs';
import path from 'node:path';
import { loadPrompt, sha } from '../config.js';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

export function loadGameContent(contentDir) {
  const dir = contentDir;
  const game = readJson(path.join(dir, 'game.json'));
  const examples = readJson(path.join(dir, 'guests', 'examples.json')).guests;
  const rules = readJson(path.join(dir, 'safety', 'rules.json'));
  // 손님 이름 후보(없으면 모델이 정한다). 모델이 같은 이름만 내는 쏠림을 막는다
  const namesFile = path.join(dir, 'guests', 'names.json');
  const guestNames = fs.existsSync(namesFile) ? readJson(namesFile).names || [] : [];
  return { game, examples, rules, guestNames, hash: sha(JSON.stringify([game, examples, rules, guestNames])) };
}

// 동의 문구의 {retention_days}·{memory_ttl} 자리를 실제 설정 값으로 채운다 (FR-01: 안내와 실제 보관 기간이 어긋나지 않게)
export function renderConsent(game) {
  const days = game.consent.retention_days;
  const m = game.limits?.memory_ttl_minutes ?? DEFAULT_MEMORY_TTL;
  const ttl = m % 60 === 0 ? `${m / 60}시간` : `${m}분`;
  const fill = (s) => String(s ?? '').replaceAll('{retention_days}', String(days)).replaceAll('{memory_ttl}', ttl);
  return { ...game.consent, items: game.consent.items.map((it) => ({ ...it, text: fill(it.text) })), store_label: fill(game.consent.store_label) };
}

// 진행 중 방치한 미동의 세션을 메모리에서 지우는 시간(분). game.json의 limits.memory_ttl_minutes, 없으면 120
export const DEFAULT_MEMORY_TTL = 120;
export function memoryTtlMinutes(contentDir) {
  try {
    const m = Number(loadGameContent(contentDir).game.limits?.memory_ttl_minutes);
    return m > 0 ? m : DEFAULT_MEMORY_TTL;
  } catch { return DEFAULT_MEMORY_TTL; }
}

export const loadSimContent = (contentDir) => readJson(path.join(contentDir, 'test-data', 'personas.json'));
export const loadRiskCases = (contentDir) => readJson(path.join(contentDir, 'test-data', 'risk-cases.json'));

// 게임 프롬프트: kind = guest | turn | judge | mirror | check | risk (게임) · player | context (테스트 도구)
export const GAME_PROMPTS = ['guest', 'turn', 'judge', 'mirror', 'check', 'risk', 'player', 'context'];
// 요청한 버전 파일이 없는 프롬프트는 그보다 낮은 버전 중 가장 최근 것을 쓴다(v2에서 손님·턴만 바꾼 경우 등).
// 호출 로그의 prompt 값(kind@버전@해시)에 실제로 쓴 버전이 남는다
export function promptVersionFor(contentDir, kind, version) {
  const m = /^v(\d+)$/.exec(version);
  if (!m) return version;
  for (let n = Number(m[1]); n >= 1; n -= 1) {
    if (fs.existsSync(path.join(contentDir, 'prompts', kind, `v${n}.md`))) return `v${n}`;
  }
  return version;
}
export function loadGamePrompts(contentDir, version) {
  return Object.fromEntries(GAME_PROMPTS.map((k) => [k, loadPrompt(contentDir, k, promptVersionFor(contentDir, k, version))]));
}
