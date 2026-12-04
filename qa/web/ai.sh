#!/bin/bash
# AI 서버를 모의(mock) 모드로 다시 켠다. 포트 3000, 데이터는 qa/web/.data (저장소에 올라가지 않음)
QA="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$QA/../.." && pwd)"
DATA="${QA_DATA:-$QA/.data}"
mkdir -p "$DATA"
pkill -f "node src/[s]erver.js"
for i in $(seq 20); do curl -sf localhost:3000/api/game/config >/dev/null || break; sleep 0.3; done
cd "$REPO/ai-server"
LLM_MODE=mock DATA_DIR="$DATA" PORT=3000 nohup node src/server.js > "$DATA/ai.log" 2>&1 &
for i in $(seq 30); do curl -sf localhost:3000/api/game/config >/dev/null && exit 0; sleep 0.5; done
echo "AI 서버가 켜지지 않았어요 ($DATA/ai.log 확인)"; exit 1
