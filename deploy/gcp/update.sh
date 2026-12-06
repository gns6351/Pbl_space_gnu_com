#!/usr/bin/env bash
# main의 최신 코드로 서버를 바꾼다: sudo bash /opt/mirror/deploy/gcp/update.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "sudo bash update.sh 로 실행해 주세요."; exit 1; }
APP_DIR=/opt/mirror
sudo -u mirror git -C "$APP_DIR" pull --ff-only
(cd "$APP_DIR/ai-server" && sudo -u mirror npm ci --omit=dev --no-audit --no-fund)
install -m 644 "$APP_DIR/deploy/gcp/mirror-ai.service" /etc/systemd/system/mirror-ai.service
systemctl daemon-reload
systemctl restart mirror-ai
for i in $(seq 1 15); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health && echo
echo "업데이트 완료 ($(git -C "$APP_DIR" log -1 --format='%h %s'))"
