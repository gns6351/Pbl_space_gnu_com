#!/usr/bin/env bash
# /etc/caddy/Caddyfile을 이 폴더의 Caddyfile 틀로 다시 쓴다(update.sh·web.sh가 부름).
# 사이트 주소(:80 또는 도메인)는 지금 설정에서 가져오고, 첫 인자로 주면 그 값을 쓴다. 새 설정이 틀리면 기존 설정을 그대로 둔다.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE="${1:-$(grep -m1 -E '^[^#[:space:]].*\{$' /etc/caddy/Caddyfile 2>/dev/null | sed 's/ *{$//' || true)}"
SITE="${SITE:-:80}"
sed "s/__SITE__/${SITE}/" "$HERE/Caddyfile" > /etc/caddy/Caddyfile.new
if caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile >/dev/null 2>&1; then
  mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
  systemctl reload caddy 2>/dev/null || systemctl restart caddy
  echo "Caddy 설정 적용 (${SITE})"
else
  caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile 2>&1 | tail -3 || true
  rm -f /etc/caddy/Caddyfile.new
  echo "※ 새 Caddy 설정이 맞지 않아 기존 설정을 그대로 둠"
  exit 1
fi
