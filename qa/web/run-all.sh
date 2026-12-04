#!/bin/bash
# 시나리오 전부(또는 인자로 준 것만) 실행: bash run-all.sh [이름 ...]
# 먼저 앱 웹(localhost:8081)을 켜 두어야 한다: cd app && npx expo start --web --port 8081
# 결과: out/<이름>.log(화면 글자), out/<이름>/(스크린샷·네트워크 기록), out/summary.txt(이름과 실패 단계 수)
QA="$(cd "$(dirname "$0")" && pwd)"
cd "$QA"
mkdir -p out
names=("$@")
[ ${#names[@]} -eq 0 ] && names=($(ls scenarios/*.json | xargs -n1 basename | sed 's/\.json$//'))
: > out/summary.txt
bash ai.sh || exit 1
for n in "${names[@]}"; do
  # 서버를 끄거나 세션을 잃게 하는 시나리오는 깨끗한 서버에서 시작
  case $n in nf-*|a15) bash ai.sh >/dev/null;; esac
  timeout 400 node step.js "scenarios/$n.json" "out/$n" > "out/$n.log" 2>&1
  fails=$(grep -c 'STEP .* FAIL' "out/$n.log")
  echo "$n $fails" | tee -a out/summary.txt
done
bad=$(awk '$2 != 0' out/summary.txt | wc -l)
echo "시나리오 ${#names[@]}개 중 실패 단계가 있는 시나리오 ${bad}개"
[ "$bad" -eq 0 ]
