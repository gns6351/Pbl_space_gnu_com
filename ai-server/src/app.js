// Express 앱: 거울상담소 게임 API(/api/game)와 상태 확인(/health)
import express from 'express';
import { loadSettings } from './config.js';
import { createLlm } from './llm/client.js';
import { createGameRouter } from './game/router.js';
import { GAME_MOCKS } from './game/mocks.js';

// overrides: 설정 덮어쓰기(테스트용) · deps.geminiClient: 가짜 Gemini 클라이언트(테스트용) · deps.llm: LLM 객체 직접 주입
export function createApp(overrides = {}, deps = {}) {
  const settings = loadSettings(overrides);
  const llm = deps.llm || createLlm(settings, { client: deps.geminiClient, mocks: GAME_MOCKS });

  const app = express();
  app.disable('x-powered-by');
  if (settings.trustProxy) app.set('trust proxy', settings.trustProxy);
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' });
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'JSON으로 보내 주세요' });
    next();
  });

  app.get('/health', (req, res) => res.json({ ok: true, llmMode: settings.llmMode }));

  // 공개 서버: IP당 한 시간 상담 시작 수 제한 (SESSIONS_PER_IP_PER_HOUR, 0이면 끔)
  if (settings.sessionsPerIpPerHour > 0) app.post('/api/game/sessions', sessionLimiter(settings.sessionsPerIpPerHour));

  const gameRouter = createGameRouter({ settings, llm });
  app.use('/api/game', gameRouter);

  app.use((req, res) => res.status(404).json({ error: '없는 주소예요' }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON 형식이 잘못됐어요' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: '요청이 너무 커요' });
    console.error(err);
    res.status(500).json({ error: '서버 오류가 났어요' });
  });

  app.locals.game = { settings, llm, store: gameRouter.locals.store };
  return app;
}

// IP별로 최근 한 시간의 상담 시작 시각을 기억하고, 한도를 넘으면 429로 거절한다(메모리만 사용, 재시작하면 초기화)
export function sessionLimiter(perHour, now = () => Date.now()) {
  const HOUR = 60 * 60 * 1000;
  const hits = new Map();
  return (req, res, next) => {
    const t = now();
    const key = req.ip || 'unknown';
    const recent = (hits.get(key) || []).filter((x) => t - x < HOUR);
    if (recent.length >= perHour) {
      hits.set(key, recent);
      return res.status(429).json({ error: '짧은 시간에 상담을 너무 많이 시작했어요. 잠시 뒤에 다시 시작해 주세요.', code: 'RATE_LIMITED' });
    }
    recent.push(t);
    hits.set(key, recent);
    if (hits.size > 10000) for (const [k, v] of hits) if (!v.some((x) => t - x < HOUR)) hits.delete(k);
    next();
  };
}
