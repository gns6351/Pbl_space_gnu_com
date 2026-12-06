// app.json을 그대로 쓴다. 서버에 올릴 웹 버전을 만들 때만(MIRROR_WEB_SPA=1, deploy/gcp/web.sh)
// 웹 출력을 정적 한 페이지(single)로 바꾼다. 그때 /api/game은 Expo 서버 대신 Caddy가 AI 서버로 넘긴다.
module.exports = ({ config }) => (process.env.MIRROR_WEB_SPA ? { ...config, web: { ...config.web, output: 'single' } } : config);
