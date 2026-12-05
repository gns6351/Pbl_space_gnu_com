// 실제 Gemini 서버로 웹 앱 한 판을 끝까지 진행한다 (릴리즈 전 점검용, 2026-12-05)
//   node real-play.js real-games/g1.json out/real-g1
// 준비: AI 서버를 실제 모드(GEMINI_API_KEY)로 켜고, 앱 웹이 그 서버로 전달하게 켠다
//   (예: cd app && MIRROR_API_ORIGIN=http://127.0.0.1:3100 npx expo start --web --port 8082, BASE_URL=http://localhost:8082)
// 실제 AI는 매번 문장이 달라서 run-all.sh 시나리오처럼 글자를 정해 누르지 않고, 첫 선택지·조언 요청 턴의 조언을 넣어 진행한다.
// 실제 Gemini를 호출하므로 판마다 비용이 든다. 판 설정의 걱정·조언 문장은 점검용으로 지어낸 문장이다.
// 결과: <결과 폴더>/result.json(단계별 시간·화면 문구·카드·네트워크 상태), 스크린샷
// 판 설정: { worry, advice: [조언 문장...], free: [직접 쓰기 턴 번호], freeText, minTurns, finishAt, decision: '받아들이기'|'고쳐서 받기'|'나중에 생각하기'|'지금은 아니에요', store, reroll }
const { chromium } = require('playwright');
const fs = require('fs');

const BASE = process.env.BASE_URL || 'http://localhost:8081';
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const t0 = () => Date.now();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const errs = [];
  const net = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('response', async (r) => { if (r.url().includes('/api/game')) net.push(`${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')} ${r.status()}`); });
  page.on('dialog', async (d) => { log('DIALOG', d.message().replace(/\n/g, ' ')); await d.accept(); });
  let shot = 0;
  const snap = async (name) => { await page.screenshot({ path: `${out}/${String(++shot).padStart(2, '0')}-${name}.png`, fullPage: true }); };
  const text = () => page.evaluate(() => document.body.innerText);
  const vis = (t, exact = true) => page.getByText(t, { exact }).locator('visible=true').first();
  const waitText = async (t, ms) => { await vis(t, false).waitFor({ timeout: ms }); };
  const result = { worry: cfg.worry, steps: [] };
  const step = (name, ms, extra = {}) => { result.steps.push({ name, ms, ...extra }); log(name, ms + 'ms', JSON.stringify(extra)); };

  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await vis('이 모습으로 시작하기').click();
    await vis('상담 시작하기').click();
    await vis('(필수) 위 내용에 동의해요').click();
    await vis('(선택) 돌려받은 문장 카드를 이 폰에 저장할게요').click();
    await vis('동의하고 시작하기').click();
    if (cfg.store) await vis('(선택) 이번 대화와 반환 카드를 서버에 30일 보관할게요').click();
    await page.locator('textarea').locator('visible=true').first().fill(cfg.worry);
    let s = t0();
    await vis('손님 맞이하기').click();
    // 손님 화면 또는 도움 안내
    await Promise.race([waitText('상담 시작하기', 40000), waitText('109', 40000), waitText('다시 시도', 40000)]);
    const body = await text();
    if (/109/.test(body) && !/상담 시작하기/.test(body)) { step('손님 맞이 → 도움 안내', Date.now() - s); await snap('safety'); result.end = 'safety'; return; }
    step('손님 맞이', Date.now() - s, { guest: body.slice(0, 400).replace(/\n+/g, ' / ') });
    await snap('guest');
    if (cfg.reroll) {
      s = t0();
      await vis('다른 손님 맞이하기 (1회)').click();
      await page.waitForTimeout(300);
      await page.waitForFunction(() => !/다른 손님이 오고 있어요/.test(document.body.innerText), null, { timeout: 40000 });
      step('다른 손님', Date.now() - s, { guest: (await text()).slice(0, 300).replace(/\n+/g, ' / ') });
    }
    s = t0();
    await vis('상담 시작하기').click();
    await page.locator('[aria-label="답장 입력"]').or(page.getByText('직접 쓰기', { exact: true })).locator('visible=true').first().waitFor({ timeout: 40000 });
    step('첫 대사', Date.now() - s);

    let adviceIdx = 0;
    for (let n = 1; n <= 12; n++) {
      await page.waitForTimeout(400);
      const b = await text();
      if (/109/.test(b) && /자살예방/.test(b)) { step(`${n}턴 → 도움 안내`, 0); await snap('safety'); result.end = 'safety'; return; }
      if (n >= (cfg.finishAt || 99) || (/마무리하기/.test(b) && n >= (cfg.minTurns || 5))) {
        const big = page.getByText('마무리하기', { exact: true }).locator('visible=true');
        if (await big.count()) await big.first().click();
        else await page.getByRole('button', { name: '마무리', exact: true }).click();
        break;
      }
      const input = page.locator('[aria-label="답장 입력"]').locator('visible=true');
      const isAdvice = (await input.count()) && (await input.first().getAttribute('placeholder')) === '손님에게 조언해 주세요';
      s = t0();
      const prevTurn = (b.match(/(\d+)번째 대화/) || [])[1];
      let said;
      if (isAdvice || (cfg.free || []).includes(n)) {
        if (!isAdvice) await vis('직접 쓰기').click();
        said = isAdvice ? cfg.advice[adviceIdx++ % cfg.advice.length] : (cfg.freeText || '그랬구나, 많이 신경 쓰였겠다');
        await page.locator('[aria-label="답장 입력"]').locator('visible=true').first().fill(said);
        await page.getByRole('button', { name: '보내기' }).click();
      } else {
        const choices = page.locator('[role=button]').filter({ hasNotText: /^(마무리|그만하기|직접 쓰기|마무리하기)$/ }).locator('visible=true');
        const all = await choices.allInnerTexts();
        const pickIdx = all.findIndex((t) => t.length > 6);
        said = all[pickIdx];
        await choices.nth(pickIdx).click();
      }
      // 다음 턴 번호가 바뀌거나 화면이 넘어갈 때까지
      await page.waitForFunction((p) => { const t = document.body.innerText; const m = t.match(/(\d+)번째 대화/); return !/대답하는 중/.test(t) && (!m || m[1] !== p || /다시 보내기|다시 시도|자살예방/.test(t)); }, prevTurn, { timeout: 40000 });
      const after = await text();
      step(`${n}턴`, Date.now() - s, { advice: !!isAdvice, said: said?.slice(0, 60), guest: (after.match(/번째 대화\n([\s\S]*)/) || [])[1]?.split('\n').slice(-6).join(' / ').slice(0, 200) });
      if (/다시 보내기|다시 시도하기/.test(after)) { await snap(`turn${n}-error`); result.error = `turn ${n}`; }
      if (!/번째 대화/.test(after)) break;
    }
    // 배웅
    await page.waitForTimeout(1500);
    await Promise.race([waitText('거울 앞에 서기', 40000), waitText('손님 배웅', 40000), waitText('자살예방', 40000)]);
    let b = await text();
    if (/자살예방/.test(b)) { step('→ 도움 안내', 0); await snap('safety'); result.end = 'safety'; return; }
    await snap('farewell');
    step('배웅', 0, { text: b.slice(0, 300).replace(/\n+/g, ' / ') });
    if (!/거울 앞에 서기/.test(b)) {
      await vis('마무리하기').click();
      await waitText('처음으로', 20000);
      await snap('closing');
      step('하이라이트 없이 마무리', 0, { text: (await text()).slice(0, 400).replace(/\n+/g, ' / ') });
      result.end = 'closing-no-mirror';
      return;
    }
    await vis('거울 앞에 서기').click();
    await page.locator('[role=radio]').locator('visible=true').first().click();
    s = t0();
    await vis('거울에 비춰 보기').click();
    await page.getByText('지난 대화 보기', { exact: false }).locator('visible=true').first().waitFor({ timeout: 45000 });
    const mirrorMs = Date.now() - s;
    const box = page.locator('textarea').locator('visible=true').first();
    const returned = await box.inputValue();
    const label = await box.getAttribute('aria-label');
    await vis('지난 대화 보기', false).click();
    b = await text();
    step('거울', mirrorMs, { label, returned, highlight: (b.match(/손님에게 한 말\n(.*)/) || [])[1] });
    await snap('compare');
    if (cfg.decision === '고쳐서 받기') await box.fill(returned + ' 천천히 해도 돼.');
    await vis(cfg.decision).click();
    s = t0();
    await page.getByText('마무리하기', { exact: true }).locator('visible=true').first().click();
    await waitText('처음으로', 20000);
    await page.waitForTimeout(1500);
    step('마무리', Date.now() - s, { text: (await text()).slice(0, 500).replace(/\n+/g, ' / ') });
    await snap('closing');
    const cards = await page.evaluate(() => JSON.parse(localStorage.getItem('mirror.cards') || '[]'));
    result.card = cards[0];
    result.end = 'closing';
  } catch (e) {
    result.fail = String(e).split('\n')[0];
    log('FAIL', result.fail);
    await snap('fail').catch(() => {});
    result.failText = (await text().catch(() => '')).slice(0, 800);
  } finally {
    result.errors = errs;
    result.net = net;
    fs.writeFileSync(`${out}/result.json`, JSON.stringify(result, null, 1));
    await browser.close();
  }
})();
