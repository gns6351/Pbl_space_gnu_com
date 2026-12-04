// 시나리오 하나 실행: node step.js scenarios/<이름>.json [결과 폴더]
// 한 브라우저 세션에서 동작을 순서대로 하고, 단계마다 화면 글자(콘솔)·스크린샷(결과 폴더)을 남긴다.
// 실패 기준은 "동작을 하지 못한 단계"(STEP n FAIL)뿐이다. 화면 글자·PW/EVAL 값이 맞는지는 로그를 읽고 판단한다.
// 환경 변수: BASE_URL(기본 http://localhost:8081). sh 단계에는 REPO(저장소 루트)·QA(이 폴더)·QA_DATA(모의 서버 데이터 폴더)를 넘긴다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const QA = __dirname;
const REPO = path.resolve(QA, '../..');
const BASE = (process.env.BASE_URL || 'http://localhost:8081').replace(/\/$/, '');
const shEnv = { ...process.env, REPO, QA, QA_DATA: process.env.QA_DATA || path.join(QA, '.data') };

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('사용법: node step.js scenarios/<이름>.json [결과 폴더]'); process.exit(2); }
  const actions = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = process.argv[3] || path.join(QA, 'out', path.basename(file, '.json'));
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const net = [];
  page.on('request', (r) => { if (r.url().includes('/api/game')) net.push({ t: Date.now(), m: r.method(), u: r.url().replace(/^https?:\/\/[^/]+/, ''), b: r.postData() }); });
  page.on('response', async (r) => { if (r.url().includes('/api/game')) { let body = ''; try { body = (await r.text()).slice(0, 400); } catch {} net.push({ t: Date.now(), status: r.status(), u: r.url().replace(/^https?:\/\/[^/]+/, ''), body }); } });
  let dialogMode = 'accept';
  page.on('dialog', async (d) => { console.log('DIALOG', d.type(), JSON.stringify(d.message()), dialogMode); if (dialogMode === 'accept') await d.accept(); else await d.dismiss(); });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  let i = 0;
  let failed = 0;
  for (const a of actions) {
    i++;
    try {
      if (a.dialog) dialogMode = a.dialog;
      if (a.click) await page.getByText(a.click, { exact: !!a.exact }).locator('visible=true').nth(a.nth || 0).click({ timeout: 8000 });
      if (a.role) await page.getByRole(a.role, { name: a.name, exact: !!a.exact }).nth(a.nth || 0).click({ timeout: 8000 });
      if (a.fill) await page.locator(a.fill).locator('visible=true').nth(a.nth || 0).fill(a.value, { timeout: 8000 });
      if (a.sh) require('child_process').execSync(a.sh, { stdio: 'inherit', shell: '/bin/bash', env: shEnv });
      if (a.route === 'abort') await page.route('**/api/game/**', (r) => r.abort());
      if (a.route === 'off') await page.unroute('**/api/game/**');
      if (a.goto) await page.goto(BASE + a.goto, { waitUntil: 'networkidle' });
      if (a.pw) console.log('PW', i, JSON.stringify(await (new Function('page', 'return (async () => {' + a.pw + '})()'))(page)));
      if (a.back) await page.goBack({ waitUntil: 'networkidle' }).catch(() => {});
      if (a.eval) console.log('EVAL', i, JSON.stringify(await page.evaluate(a.eval)));
    } catch (e) {
      failed++;
      console.log(`STEP ${i} FAIL`, JSON.stringify(a), String(e).split('\n')[0]);
    }
    await page.waitForTimeout(a.wait ?? 1200);
    if (a.shot !== false) {
      const txt = (await page.evaluate(() => [...document.querySelectorAll('body *')]
        .filter((e) => e.children.length === 0 && e.offsetParent !== null && e.innerText && e.getBoundingClientRect().width > 0 && !e.closest('[aria-hidden="true"]'))
        .map((e) => e.innerText).join('\n'))).replace(/\n{2,}/g, '\n');
      console.log(`----- ${i} ${a.label || ''} @ ${page.url().replace(BASE, '')}\n${txt.slice(0, a.max || 1500)}`);
      await page.screenshot({ path: `${out}/${String(i).padStart(2, '0')}.png`, fullPage: true });
    }
  }
  fs.writeFileSync(`${out}/net.json`, JSON.stringify(net, null, 1));
  console.log('ERRORS', JSON.stringify(errs.slice(0, 10)));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
