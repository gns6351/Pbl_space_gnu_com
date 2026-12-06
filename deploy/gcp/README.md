# Google Cloud e2-micro에 AI 서버 올리기 (무료 등급)

e2-micro VM 한 대(무료 등급)에 `ai-server`를 올리고, 앞에 Caddy를 두어 80/443으로 받는다.
원하면 Expo 앱의 웹 버전도 같은 주소에 올려 브라우저에서 바로 할 수 있다(4-1).
서버는 메모리와 파일(`/var/lib/mirror-ai`)에 상담을 저장하므로 **VM 한 대를 계속 켜 두는 방식**이 맞다.

```
휴대폰 앱 ─────┐
               ├─http(s)─▶ Caddy :80/:443 ─ /api/*·/health ─▶ node ai-server 127.0.0.1:3000 ──▶ Gemini API
브라우저 ──────┘                    └ 나머지 ─▶ 웹 앱 파일 /var/www/mirror-web      └ /var/lib/mirror-ai (상담·카드 보관)
```

## 0. 미리 알아 둘 것

- 무료 등급 조건: **e2-micro 1대**, 리전 **us-west1 / us-central1 / us-east1** 중 하나, 디스크 **표준 영구 디스크 30GB 이하**.
  다른 리전이나 "균형 있는(Balanced) 디스크"를 고르면 요금이 나온다.
- 북미 리전이라 한국에서 응답이 0.15~0.2초쯤 더 걸린다. 한 턴에 Gemini가 1.5~5초 걸리므로 체감 차이는 작다.
- 결제 계정(카드)이 있어야 VM을 만들 수 있다. **예산 알림**을 꼭 걸어 둔다(아래 5번).
- Gemini API 사용료는 GCP VM과 따로 나간다. AI Studio에서 쓰는 양과 한도를 확인한다.

## 1. VM 만들기 (콘솔)

[console.cloud.google.com](https://console.cloud.google.com) → Compute Engine → VM 인스턴스 → **인스턴스 만들기**

| 항목 | 값 |
|---|---|
| 이름 | `mirror-ai` (아무거나) |
| 리전 | `us-west1` (오리건) 권장 · 또는 us-central1 / us-east1 |
| 머신 구성 | 범용 → **E2** → **e2-micro** (vCPU 2개 공유, 메모리 1GB) |
| 부팅 디스크 → 변경 | 운영체제 **Debian**, 버전 **Debian GNU/Linux 12 (bookworm)**, 디스크 유형 **표준 영구 디스크**, 크기 **10~30GB** |
| 데이터 보호(백업) | **백업 없음** (스냅샷 일정이 켜져 있으면 끈다 — 스냅샷은 유료) |
| 방화벽 | **HTTP 트래픽 허용**, **HTTPS 트래픽 허용** 둘 다 체크 |

화면 오른쪽 예상 비용이 "무료 등급 적용" 또는 거의 0이 아니면 리전·머신·디스크 유형을 다시 본다.
만들고 나면 목록에 **외부 IP**가 보인다(예: `34.82.x.x`). VM을 **중지했다 켜면 IP가 바뀔 수 있다**. 계속 켜 두거나, 바뀌어도 괜찮게 3번(도메인)을 쓴다.

## 2. 서버 설치 (VM 안에서 명령 3줄)

VM 목록에서 **SSH** 버튼을 누르면 브라우저에 터미널이 열린다. 아래를 차례로 붙여 넣는다.

```bash
sudo apt-get update && sudo apt-get install -y git
```

```bash
git clone --depth 1 https://github.com/gns6351/Pbl_space_gnu_com.git ~/mirror-setup
```

```bash
sudo bash ~/mirror-setup/deploy/gcp/setup.sh
```

중간에 `Gemini API 키를 붙여 넣고 Enter`가 나오면 키를 붙여 넣는다(화면에 안 보이는 게 정상).
3~6분 뒤 마지막에 이렇게 나오면 성공이다.

```
{"ok":true,"llmMode":"live"}
앱 설정 → 서버 주소: http://34.82.x.x
```

`setup.sh`가 하는 일: 스왑 1GB 추가 → Node.js 22·Caddy 설치 → 코드를 `/opt/mirror`에 받고 `npm ci` →
키·설정을 `/etc/mirror-ai/env`(root만 읽기)에 저장 → `mirror-ai` 서비스 등록(부팅 시 자동 시작, 죽으면 재시작) → Caddy 설정.
서버 포트 3000은 VM 밖에 열리지 않고 Caddy만 받는다.

## 3. (권장) 무료 도메인 + HTTPS

IP만 쓰면 http라서 일부 네트워크에서 막히거나 IP가 바뀌면 앱 설정을 다시 해야 한다. 무료 DuckDNS로 해결한다.

1. [duckdns.org](https://www.duckdns.org)에 로그인 → 하위 도메인 만들기(예: `mirror-counsel`) → **current ip**에 VM 외부 IP를 넣고 update.
2. VM에서 도메인을 붙여 다시 실행한다(키는 다시 묻지 않는다).

```bash
sudo bash ~/mirror-setup/deploy/gcp/setup.sh mirror-counsel.duckdns.org
```

3. 1~2분 뒤 브라우저로 `https://mirror-counsel.duckdns.org/health`가 열리면 끝. Caddy가 인증서를 자동으로 받고 갱신한다.

IP가 바뀔 것에 대비해 DuckDNS 자동 갱신을 걸어 두려면 (토큰은 DuckDNS 첫 화면에 있다)

```bash
(crontab -l 2>/dev/null; echo '*/10 * * * * curl -fsS "https://www.duckdns.org/update?domains=mirror-counsel&token=<토큰>&ip=" >/dev/null') | crontab -
```

## 4. 앱 연결

- 앱 **설정 → 서버 주소**에 `https://mirror-counsel.duckdns.org` 또는 `http://<외부 IP>` 입력 (**`http://`나 `https://`를 꼭 붙인다**. 안 붙이면 앱이 `:3000`을 덧붙인다).
- 아예 앱에 박아 빌드하려면 `EXPO_PUBLIC_API_URL=https://mirror-counsel.duckdns.org/api/game`.

## 4-1. (선택) Expo 웹 앱도 같은 서버에 올리기

설치 없이 브라우저로 하게 하려면 VM에서 한 줄 실행한다. 처음엔 앱 패키지 설치 때문에 3~10분 걸린다.

```bash
sudo bash /opt/mirror/deploy/gcp/web.sh
```

- 끝나면 `https://mirror-counsel.duckdns.org`(또는 `http://<외부 IP>`)를 열면 첫 화면이 나온다. 휴대폰 브라우저에서도 된다.
- 웹 앱은 같은 주소의 `/api/game`을 부르고 Caddy가 AI 서버로 넘기므로 서버 주소 설정이 필요 없다.
- 한 번 만들면 `update.sh`가 업데이트할 때마다 웹도 다시 빌드한다.
- 빌드는 `app/app.config.js`의 `MIRROR_WEB_SPA=1`로 웹 출력을 정적 한 페이지(single)로 바꿔 만든다(개발용 `npm run web`은 그대로 Expo 서버 방식).
- 웹은 카드가 그 브라우저(localStorage)에 저장된다. 다른 기기·브라우저로 옮겨지지 않는다.

## 5. 운영

| 하려는 것 | 명령 |
|---|---|
| 상태 보기 | `sudo systemctl status mirror-ai` |
| 실시간 로그 | `sudo journalctl -u mirror-ai -f` |
| 재시작 | `sudo systemctl restart mirror-ai` |
| main 최신 코드로 업데이트 (웹 앱이 있으면 웹도) | `sudo bash /opt/mirror/deploy/gcp/update.sh` |
| 웹 앱 처음 만들기·다시 빌드 | `sudo bash /opt/mirror/deploy/gcp/web.sh` |
| 키·설정 바꾸기 | `sudo nano /etc/mirror-ai/env` 후 재시작 |
| 보관 데이터 위치 | `/var/lib/mirror-ai` (상담·카드·호출 로그) |

`/etc/mirror-ai/env`의 공개 서버용 설정

- `SESSIONS_PER_IP_PER_HOUR=20`: IP 하나가 한 시간에 상담을 20번 넘게 시작하면 429로 막는다(Gemini 요금 폭탄 방지). `0`이면 제한 없음.
  같은 와이파이(학교·카페) 사람들이 한꺼번에 쓰면 IP가 같으니 시연 때는 넉넉히 올린다.
- `TRUST_PROXY=loopback`: Caddy가 넘겨준 실제 접속 IP를 쓴다. 지우면 모든 요청이 127.0.0.1로 보여 제한이 서버 전체에 걸린다.

**요금 안전장치**

- 결제 → 예산 및 알림 → 예산 만들기: 금액 1,000원(또는 $1), 50%·100% 알림.
- 몇 주 뒤 결제 → 보고서에서 Compute Engine 항목이 0인지 확인(외부 IP·디스크 유형이 잘못되면 여기서 보인다).
- AI Studio(또는 Cloud 콘솔의 Generative Language API 할당량)에서 하루 요청 한도를 낮춰 두면 키가 새어도 피해가 작다.

## 문제 해결

| 증상 | 확인 |
|---|---|
| `/health`가 안 열림 | VM 방화벽에서 HTTP/HTTPS 허용이 체크됐는지 (VM 수정 → 네트워킹) · `sudo systemctl status caddy mirror-ai` |
| `"llmMode":"mock"` | 키가 비었음 → `/etc/mirror-ai/env` 확인 후 재시작 |
| HTTPS 인증서 실패 | DuckDNS IP가 VM 외부 IP와 같은지, 80·443이 열려 있는지 · `sudo journalctl -u caddy -n 50` |
| 웹 주소를 열면 빈 화면·404 | `ls /var/www/mirror-web/index.html`이 있는지, 없으면 `web.sh` 실행 · 브라우저 새로고침 |
| npm 설치 중 멈춤 | 메모리 부족 → `swapon --show`에 /swapfile이 있는지 보고 `setup.sh` 다시 실행 |
| 앱에서 "서버에 연결할 수 없어요" | 서버 주소에 `http://`/`https://`를 붙였는지, 브라우저로 `<주소>/health`가 열리는지 |
