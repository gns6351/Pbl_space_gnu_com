#!/usr/bin/env bash
# main의 최신 코드로 서버(와 웹 앱이 있으면 웹 앱도)를 바꾼다: sudo bash /opt/mirror/deploy/gcp/update.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "sudo bash update.sh 로 실행해 주세요."; exit 1; }
APP_DIR=/opt/mirror
CONF="$APP_DIR/deploy/gcp"
export npm_config_cache=/var/cache/mirror-npm
install -d -o mirror -g mirror "$npm_config_cache"

sudo -u mirror git -C "$APP_DIR" pull --ff-only
(cd "$APP_DIR/ai-server" && sudo -u mirror --preserve-env=npm_config_cache npm ci --omit=dev --no-audit --no-fund)
install -m 644 "$CONF/mirror-ai.service" /etc/systemd/system/mirror-ai.service
systemctl daemon-reload
systemctl restart mirror-ai

# Caddy 설정을 최신 틀로 (지금 쓰는 주소 :80 또는 도메인은 그대로)
bash "$CONF/caddy-config.sh" || true

for i in $(seq 1 15); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health && echo

# 웹 앱을 한 번이라도 만들었으면 다시 빌드
[ -d /var/www/mirror-web ] && bash "$CONF/web.sh"
echo "업데이트 완료 ($(git -C "$APP_DIR" log -1 --format='%h %s'))"
