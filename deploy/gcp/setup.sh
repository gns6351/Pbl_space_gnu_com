#!/usr/bin/env bash
# 거울상담소 AI 서버를 Google Cloud e2-micro(Debian 12)에 처음 설치한다.
# 사용: sudo bash setup.sh                    → http://<외부 IP> 로 접속
#       sudo bash setup.sh 내이름.duckdns.org   → https://내이름.duckdns.org (인증서 자동)
# 다시 실행해도 된다. API 키는 처음 한 번만 묻고 /etc/mirror-ai/env(root만 읽기)에 둔다.
set -euo pipefail

DOMAIN="${1:-}"
REPO_URL="${REPO_URL:-https://github.com/gns6351/Pbl_space_gnu_com.git}"
APP_DIR=/opt/mirror
DATA_DIR=/var/lib/mirror-ai
ENV_DIR=/etc/mirror-ai
NODE_MAJOR="${NODE_MAJOR:-22}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

[ "$(id -u)" -eq 0 ] || { echo "sudo bash setup.sh 로 실행해 주세요."; exit 1; }
if [ -n "$DOMAIN" ] && ! [[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]]; then
  echo "도메인 형식이 이상해요: $DOMAIN (예: 내이름.duckdns.org, http:// 없이)"; exit 1
fi
say() { printf '\n== %s\n' "$*"; }

say "1/7 스왑 1GB (e2-micro 메모리 1GB라 npm 설치 중 멈추지 않게)"
if ! swapon --show | grep -q /swapfile; then
  [ -f /swapfile ] || { fallocate -l 1G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; }
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "2/7 기본 패키지·Caddy"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg caddy >/dev/null

say "3/7 Node.js ${NODE_MAJOR} (데비안 기본 Node 18은 너무 오래됨)"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
node -v

say "4/7 실행 계정과 코드 (${APP_DIR})"
id mirror >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin mirror
if [ -d "$APP_DIR/.git" ]; then
  sudo -u mirror git -C "$APP_DIR" pull --ff-only
else
  mkdir -p "$APP_DIR"; chown mirror:mirror "$APP_DIR"
  sudo -u mirror git clone --depth 1 "$REPO_URL" "$APP_DIR"
fi
export npm_config_cache=/var/cache/mirror-npm
install -d -o mirror -g mirror "$npm_config_cache"
(cd "$APP_DIR/ai-server" && sudo -u mirror --preserve-env=npm_config_cache npm ci --omit=dev --no-audit --no-fund)
install -d -o mirror -g mirror -m 700 "$DATA_DIR"

say "5/7 설정 파일 (${ENV_DIR}/env)"
install -d -m 700 "$ENV_DIR"
if [ ! -s "$ENV_DIR/env" ]; then
  KEY="${GEMINI_API_KEY:-}"
  if [ -z "$KEY" ]; then
    read -rsp "Gemini API 키를 붙여 넣고 Enter (화면에 안 보임): " KEY < /dev/tty; echo
  fi
  [ -n "$KEY" ] || { echo "키가 비어 있어요. 다시 실행해 주세요."; exit 1; }
  ( umask 077
    cat > "$ENV_DIR/env" <<EOF
GEMINI_API_KEY=${KEY}
PORT=3000
HOST=127.0.0.1
DATA_DIR=${DATA_DIR}
SESSIONS_PER_IP_PER_HOUR=20
TRUST_PROXY=loopback
EOF
  )
  unset KEY
  echo "저장함 (키 값은 출력하지 않음)"
else
  echo "이미 있음 → 그대로 둠 (키를 바꾸려면: sudo nano ${ENV_DIR}/env 후 sudo systemctl restart mirror-ai)"
fi

say "6/7 서비스 등록 (부팅 시 자동 시작, 죽으면 자동 재시작)"
install -m 644 "$HERE/mirror-ai.service" /etc/systemd/system/mirror-ai.service
systemctl daemon-reload
systemctl enable --now mirror-ai >/dev/null 2>&1
systemctl restart mirror-ai

say "7/7 Caddy (80/443 → 서버 3000, 웹 앱)"
systemctl enable caddy >/dev/null 2>&1
if [ -n "$DOMAIN" ]; then bash "$HERE/caddy-config.sh" "$DOMAIN"; else bash "$HERE/caddy-config.sh" ":80"; fi

say "확인"
for i in $(seq 1 15); do curl -fsS http://127.0.0.1:3000/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:3000/health && echo
IP="$(curl -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip 2>/dev/null || echo '<외부 IP>')"
echo
if [ -n "$DOMAIN" ]; then
  echo "앱 설정 → 서버 주소: https://${DOMAIN}"
  echo "(인증서 발급에 1~2분 걸릴 수 있음. 브라우저로 https://${DOMAIN}/health 확인)"
else
  echo "앱 설정 → 서버 주소: http://${IP}"
  echo "(브라우저로 http://${IP}/health 가 열리면 성공)"
fi
echo "로그 보기: sudo journalctl -u mirror-ai -f"
echo "웹 앱도 열려면: sudo bash /opt/mirror/deploy/gcp/web.sh"
