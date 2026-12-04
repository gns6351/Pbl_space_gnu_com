import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import fallbackConfig from '@/data/game-config.json';

// 지훈님 AI 서버(ai-server)와 주고받는 부분. 문서: ai-server/docs/api.md
// 서버 주소
//   웹: 같은 주소의 /api/game (Expo 서버가 AI 서버로 전달)
//   앱: 설정 화면에서 넣은 주소 → 없으면 빌드할 때 넣은 EXPO_PUBLIC_API_URL
//       개발: app/.env (에뮬레이터: http://10.0.2.2:3000/api/game), APK: EAS 환경 변수 또는 설정 화면 (README)
const IS_WEB = Platform.OS === 'web';
const BUILD_BASE = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
const KEY_SERVER = 'mirror.serverUrl';
let base: string | null = null;

/** 서버 주소를 설정 화면에서 바꿀 수 있는지 (웹은 같은 주소를 쓰므로 바꾸지 않는다) */
export const canChangeServer = !IS_WEB;

/** 지금 쓰는 서버 주소 ('' = 설정 안 됨) */
export async function getServerUrl(): Promise<string> {
    if (IS_WEB) return '/api/game';
    if (base !== null) return base;
    const url = (await AsyncStorage.getItem(KEY_SERVER).catch(() => null)) || BUILD_BASE;
    base = url;
    return url;
}

/** 입력한 주소를 API 주소로 맞춘다. 192.168.0.10 → http://192.168.0.10:3000/api/game. 형식이 틀리면 null */
export function normalizeServerUrl(input: string): string | null {
    const m = /^(https?:\/\/)?([A-Za-z0-9.-]+)(:\d{1,5})?(\/\S*)?$/i.exec(input.trim());
    if (!m) return null;
    const scheme = (m[1] || 'http://').toLowerCase();
    const port = m[3] || (m[1] ? '' : ':3000');
    const path = m[4] && m[4] !== '/' ? m[4].replace(/\/+$/, '') : '/api/game';
    return scheme + m[2] + port + path;
}

/** 설정 화면에서 주소를 바꾼다. '' 이면 빌드할 때 넣은 주소로 되돌린다 */
export async function setServerUrl(url: string) {
    if (url) await AsyncStorage.setItem(KEY_SERVER, url);
    else await AsyncStorage.removeItem(KEY_SERVER);
    base = url || BUILD_BASE;
    config = null; // 새 서버의 동의 문구·예시를 다시 받는다
}

// ---------- 서버 연결 테스트 (설정 화면) ----------
const CHECK_TIMEOUT_MS = 8000;

export type ServerCheck =
    | { ok: true; ms: number }
    | { ok: false; reason: 'timeout' | 'unreachable' | 'upstream' | 'http' | 'not-mirror'; status?: number };

/** 이 주소에 거울상담소 서버가 있는지 /config 로 확인하고, 안 되면 이유를 나눠 돌려준다 */
export async function testServer(url: string): Promise<ServerCheck> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CHECK_TIMEOUT_MS);
    const started = Date.now();
    try {
        const res = await fetch(url + '/config', { signal: ctrl.signal, headers: { 'Cache-Control': 'no-store' } });
        const body = await res.json().catch(() => null);
        // 웹: Expo 서버는 답했지만 그 뒤의 AI 서버에 닿지 못함
        if (body?.code === 'UPSTREAM_UNAVAILABLE') return { ok: false, reason: 'upstream', status: res.status };
        if (!res.ok) return { ok: false, reason: 'http', status: res.status };
        if (!Array.isArray(body?.examples) || !body?.consent) return { ok: false, reason: 'not-mirror', status: res.status };
        return { ok: true, ms: Date.now() - started };
    } catch {
        return { ok: false, reason: ctrl.signal.aborted ? 'timeout' : 'unreachable' };
    } finally {
        clearTimeout(timer);
    }
}

/** 이 주소에 거울상담소 서버가 있는지 확인한다 */
export async function checkServer(url: string): Promise<boolean> {
    return (await testServer(url)).ok;
}

/** 연결 테스트 결과를 화면에 보여 줄 안내로 바꾼다 */
export function serverCheckMessage(r: ServerCheck): string {
    if (r.ok) return `연결됐어요. 서버가 ${r.ms}ms 만에 답했어요.`;
    switch (r.reason) {
        case 'timeout': return `${CHECK_TIMEOUT_MS / 1000}초 안에 답이 없어요. ` + (IS_WEB ? '서버가 켜져 있는지 확인해 주세요.' : '서버가 켜져 있는지, 폰과 PC가 같은 와이파이인지 확인해 주세요.');
        case 'upstream': return '앱 서버까지는 닿았지만 AI 서버가 답하지 않아요. AI 서버(ai-server)가 켜져 있는지 확인해 주세요.';
        case 'http': return `서버가 오류로 답했어요 (HTTP ${r.status}). 주소 끝이 /api/game 인지, 서버 로그에 오류가 없는지 확인해 주세요.`;
        case 'not-mirror': return '응답은 왔지만 거울상담소 서버가 아니에요. 주소와 포트(기본 3000)를 확인해 주세요.';
        default: return IS_WEB
            ? '서버에 닿지 못했어요. 페이지를 연 서버가 켜져 있는지 확인해 주세요.'
            : '서버에 닿지 못했어요. 주소가 맞는지, 서버가 켜져 있는지, 같은 와이파이인지 확인해 주세요.';
    }
}

// ---------- 동의 문구·예시 걱정 (FR-01, FR-02) ----------
// 서버 설정(ai-server/content/game.json)이 기준이다. 서버에 닿지 못하면 앱에 넣어 둔 같은 내용을 쓴다
export type GameConfig = {
    consent: { version: number; title: string; items: { id: string; label: string; text: string }[]; store_label: string; retention_days: number };
    examples: { id: string; topic: string; text: string }[];
};
export const FALLBACK_CONFIG: GameConfig = fallbackConfig;
let config: Promise<GameConfig> | null = null;

/** 서버의 동의 문구·예시 걱정. 실패하면 앱에 넣어 둔 값 (다음에 다시 받아 본다) */
export function getConfig(): Promise<GameConfig> {
    config ??= send<Partial<GameConfig>>('GET', '/config').then((c) => {
        if (!c.consent?.items?.length || !c.examples?.length) throw new Error('config');
        return { consent: c.consent, examples: c.examples };
    }).catch(() => {
        config = null;
        return FALLBACK_CONFIG;
    });
    return config;
}

// 이 시간 안에 응답이 없으면 실패로 본다 (ms). 거울 장면은 서버가 20초 안에 끝낸다
const TIMEOUT_MS = 30000;

// ---------- 서버가 돌려주는 화면 상태(view) ----------
export type Stage = 'worry' | 'guest' | 'counsel' | 'mirror' | 'judge' | 'done' | 'help' | 'quit';

export type GameGuest = { name: string; age: string; role: string; background: string; situation: string; source: 'ai' | 'example' };

export type GameTurn = {
    n: number; // 지금 턴 번호. 보낼 때 그대로 돌려준다
    max: number;
    kind: 'normal' | 'advice'; // advice = 조언 요청 턴 (직접 써야 함)
    guest: string; // 손님 대사
    choices: { id: string; text: string }[];
    input: 'choice_or_text' | 'text';
    suggestEnd: boolean; // 손님이 마무리를 제안한 대사
};

export type View = {
    id: string;
    stage: Stage;
    store: boolean;
    worry?: string;
    guest?: GameGuest;
    canReroll?: boolean;
    turn?: GameTurn;
    transcript?: { n: number; guest: string; player: { type: 'choice' | 'text'; text: string }; highlighted: boolean }[];
    highlights?: { id: string; turn: number; text: string }[];
    mirrorOptions?: { id: string; turn: number; guestBefore: string; text: string; guestAfter: string | null }[];
    mirror?: { worry: string; original: string; returned: string | null; shown: 'self' | 'original_only' };
    decision?: { verdict: Verdict; aiDraft: string | null; edited: string | null; final: string };
    help?: { title: string; lines: string[] };
};

export type Verdict = 'accept' | 'modify' | 'hold' | 'reject';

// ---------- 실패 ----------
export class GameError extends Error {
    status: number; // 0이면 서버에 닿지 못함
    code?: string; // 예: AI_RETRY, STALE_TURN, WRONG_STAGE
    retryable: boolean;
    constructor(status: number, message: string, code?: string, retryable = false) {
        super(message);
        this.status = status;
        this.code = code;
        this.retryable = retryable;
    }
}

/** 실패를 화면에 보여 줄 짧은 안내로 바꾼다 */
// 서버에 이 판이 없음 (서버를 다시 켜서 저장 안 한 판이 사라진 경우 등). 다시 시도해도 소용없으니 새 판을 시작한다 (api.md: 404 → 새 판 시작)
export function isSessionGone(e: unknown): boolean {
    return e instanceof GameError && e.code === 'NOT_FOUND';
}

export function errorMessage(e: unknown): string {
    if (!(e instanceof GameError)) return '연결이 잠깐 끊겼어요. 다시 시도해 주세요.';
    if (e.code === 'TIMEOUT') return '응답이 평소보다 오래 걸리고 있어요. 다시 시도해 주세요.';
    if (e.status === 0) return '상담소에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
    if (e.code === 'AI_RETRY') return '손님이 잠깐 생각에 잠겼어요. 다시 시도해 주세요.';
    if (isSessionGone(e)) return '이 상담은 더 이어 갈 수 없어요. 서버가 다시 켜졌을 수 있어요. 처음부터 다시 시작해 주세요.';
    return e.message || '상담소에 잠깐 문제가 생겼어요. 다시 시도해 주세요.';
}

// ---------- 기기 ID, 요청 번호 ----------
// 기기마다 한 번 만들어 저장해 두는 익명 ID (서버의 playerId). 내 캐릭터 번호와는 다르다
const KEY_DEVICE = 'mirror.deviceId';
let deviceId: Promise<string> | null = null;
const randomPart = () => Math.random().toString(36).slice(2, 10);

async function getDeviceId(): Promise<string> {
    deviceId ??= (async () => {
        const saved = await AsyncStorage.getItem(KEY_DEVICE);
        if (saved) return saved;
        const id = `d-${Date.now().toString(36)}-${randomPart()}`;
        await AsyncStorage.setItem(KEY_DEVICE, id);
        return id;
    })().catch(error => { deviceId = null; throw error; });
    return deviceId;
}

/** 버튼을 누를 때마다 새로 만든다. 같은 요청을 다시 보낼 때는 같은 값을 쓴다 (FR-12) */
export const newRequestId = () => `r-${Date.now().toString(36)}-${randomPart()}`;

// ---------- 서버 호출 ----------
async function send<T = View>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object): Promise<T> {
    const server = await getServerUrl();
    if (!server) throw new GameError(503, '서버 주소가 아직 없어요. 설정 → 서버 주소에서 넣어 주세요.', 'API_CONFIG');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

    try {
        const res = await fetch(server + path, {
            method,
            headers: { 'Content-Type': 'application/json', 'x-player-id': await getDeviceId() },
            body: body ? JSON.stringify(body) : undefined,
            signal: ctrl.signal,
        });

        if (res.status === 204) return {} as T;
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new GameError(res.status, '상담소 서버 응답을 읽을 수 없어요. 서버 주소와 실행 상태를 확인해 주세요.', 'API_RESPONSE');
        }
        if (!res.ok) throw new GameError(res.status, data.error ?? '', data.code, data.retryable === true);
        return data as T;

    } catch (e) {
        if (e instanceof GameError) throw e;
        if (ctrl.signal.aborted) throw new GameError(0, '', 'TIMEOUT', true);
        throw new GameError(0, '', 'NETWORK', true);

    } finally {
        clearTimeout(timer);
    }
}

// 그만하기 이전에 시작한 요청의 결과가 다음 화면을 다시 열지 않게 한다.
let generation = 0;
let leaving = false;
let creation: { result: Promise<View>; retry: () => Promise<View> } | null = null;

async function duringGame<T>(request: () => Promise<T>): Promise<T> {
    const current = generation;
    const cancelled = () => new GameError(409, '상담을 닫는 중이에요', 'CANCELLED');
    if (leaving) throw cancelled();
    try {
        const result = await request();
        if (current !== generation) throw cancelled();
        return result;
    } catch (error) {
        if (current !== generation) throw cancelled();
        throw error;
    }
}

function call(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object) {
    return duringGame(() => send(method, path, body));
}

async function createSession(store: boolean, rid = newRequestId()) {
    return duringGame(() => {
        const retry = async () => send('POST', '/sessions', {
            playerId: await getDeviceId(), consent: true, store, requestId: rid,
        });
        const result = retry();
        creation = { result, retry };
        return result;
    });
}

export async function quitGame(id?: string) {
    generation++;
    leaving = true;
    try {
        const pending = creation;
        if (!id && pending) id = (await pending.result.catch(pending.retry)).id;
        if (id) await send('POST', '/sessions/' + id + '/quit', { requestId: newRequestId() });
        creation = null;
    } catch (error) {
        if (!(error instanceof GameError && error.status === 404)) throw error;
        creation = null;
    } finally {
        leaving = false;
    }
}

export async function deleteSession(id: string) {
    try { await send('DELETE', '/sessions/' + id); }
    catch (error) { if (!(error instanceof GameError && error.status === 404)) throw error; }
}

export type SavedSession = { id: string; createdAt: string };
export const listSavedSessions = () => send<{ sessions: SavedSession[] }>('GET', '/saved-sessions');

// 서버 저장에 동의한 판의 반환 문장 카드 (FR-11). verdict: accept·modify·hold·reject
export type ServerCard = {
    id: string; sessionId: string; createdAt: string; worry: string;
    advice?: string | null; returned?: string | null; final?: string | null; verdict?: string | null;
};
export const listServerCards = () => send<{ cards: ServerCard[] }>('GET', '/cards');
/** 서버 카드 삭제: 그 카드의 상담 기록도 함께 지운다. 이미 없으면 지운 것으로 본다 */
export async function deleteServerCard(id: string) {
    try { await send('DELETE', '/cards/' + encodeURIComponent(id)); }
    catch (error) { if (!(error instanceof GameError && error.status === 404)) throw error; }
}

const post = (path: string, body: object, rid = newRequestId()) => call('POST', path, { ...body, requestId: rid });

// 화면에서 부를 함수들. rid를 넘기면 그 번호로 다시 보낸다 (다시 시도할 때)
export const game = {
    /** 새 판 만들기 (FR-01). store: 서버에 대화를 저장할지. 접수 화면의 판별 선택값 */
    create: createSession,
    /** 걱정 보내기 → 손님 생성 또는 도움 안내 */
    worry: async (id: string, input: { worry: string } | { exampleId: string }, rid?: string) => {
        const view = await post(`/sessions/${id}/worry`, input, rid);
        creation = null;
        return view;
    },
    /** 손님 다시 만들기 (1회) */
    reroll: (id: string, rid?: string) => post(`/sessions/${id}/guest/reroll`, {}, rid),
    /** 상담 시작 → 첫 턴 */
    start: (id: string, rid?: string) => post(`/sessions/${id}/start`, {}, rid),
    /** 선택지(choiceId) 또는 직접 쓴 말(text) 보내기 */
    turn: (id: string, n: number, input: { choiceId: string } | { text: string }, rid?: string) =>
    post(`/sessions/${id}/turn`, { turn: n, ...input }, rid),
    /** 마무리 (언제든) → mirror 또는 done */
    end: (id: string, rid?: string) => post(`/sessions/${id}/end`, {}, rid),
    /** 고른 조언을 나에게 하는 말로 바꾸기 → judge */
    mirror: (id: string, highlightId: string, rid?: string) => post(`/sessions/${id}/mirror`, { highlightId }, rid),
    /** 돌아온 말에 대한 판단 → done */
    decision: (id: string, verdict: Verdict, edited?: string, rid?: string) => post(`/sessions/${id}/decision`, { verdict, edited }, rid),
    /** 그만하기 */
    quit: (id: string) => post(`/sessions/${id}/quit`, {}),
    /** 현재 상태 다시 받기 */
    get: (id: string) => call('GET', `/sessions/${id}`),
    /** 이 판의 기록 삭제 */
    remove: (id: string) => call('DELETE', `/sessions/${id}`),
};
