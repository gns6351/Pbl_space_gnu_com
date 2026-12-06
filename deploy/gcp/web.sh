#!/usr/bin/env bash
# Expo 앱의 웹 버전을 빌드해 같은 서버(Caddy)에서 연다: sudo bash /opt/mirror/deploy/gcp/web.sh
# 처음 한 번은 3~10분(패키지 설치), 이후 update.sh가 코드가 바뀔 때마다 다시 빌드한다.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "sudo bash web.sh 로 실행해 주세요."; exit 1; }
APP_DIR=/opt/mirror
WEB_DIR=/var/www/mirror-web
OUT="$APP_DIR/app/dist"   # app/.gitignore에 있음
export npm_config_cache=/var/cache/mirror-npm
install -d -o mirror -g mirror "$npm_config_cache"

echo "== 1/3 앱 패키지 설치"
(cd "$APP_DIR/app" && sudo -u mirror --preserve-env=npm_config_cache npm ci --no-audit --no-fund)

echo "== 2/3 웹 빌드 (메모리 1GB VM이라 작업자 1개로)"
rm -rf "$OUT"
(cd "$APP_DIR/app" && sudo -u mirror env npm_config_cache="$npm_config_cache" MIRROR_WEB_SPA=1 EXPO_NO_TELEMETRY=1 NODE_OPTIONS=--max-old-space-size=900 \
  npx expo export -p web --max-workers 1 --output-dir "$OUT" >/dev/null)
[ -s "$OUT/index.html" ] || { echo "빌드 결과에 index.html이 없어요."; exit 1; }

echo "== 3/3 교체"
install -d -m 755 "$(dirname "$WEB_DIR")"
rm -rf "$WEB_DIR.new"; cp -r "$OUT" "$WEB_DIR.new"; chmod -R a+rX "$WEB_DIR.new"
rm -rf "$WEB_DIR.old"; [ -d "$WEB_DIR" ] && mv "$WEB_DIR" "$WEB_DIR.old"; mv "$WEB_DIR.new" "$WEB_DIR"; rm -rf "$WEB_DIR.old"
bash "$(dirname "${BASH_SOURCE[0]}")/caddy-config.sh"   # 웹 앱을 여는 Caddy 설정으로
SITE="$(grep -m1 -E '^[^#[:space:]].*\{$' /etc/caddy/Caddyfile | sed 's/ *{$//')"
echo "웹 앱 준비됨 → 브라우저로 열기: $( [ "$SITE" = ':80' ] && echo 'http://<외부 IP>' || echo "https://$SITE" )"
