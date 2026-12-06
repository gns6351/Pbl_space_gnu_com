# 거울상담소 앱

거울상담소의 Android 앱입니다(React Native · Expo). 손님 생성·대화·조언 판정·거울 변환 같은 AI 처리는 모두 [`ai-server`](../ai-server/)가 하고, 앱은 화면과 기기 저장만 맡습니다. **앱에는 API 키를 넣지 않습니다.**

## 웹으로 테스트

저장소 루트에서 터미널 두 개를 엽니다. 먼저 AI 서버를 실행합니다.

```sh
cd ai-server
npm ci
npm start
```

다른 터미널에서 웹 앱을 실행합니다.

```sh
cd app
npm ci
npm run web
```

Expo가 출력한 웹 주소에서 상담을 시작합니다. 웹 앱은 같은 주소의 `/api/game`을 호출하고, Expo 서버가 기본값인 `http://127.0.0.1:3000`의 AI 서버에 전달합니다. AI 서버가 다른 포트로 시작하거나 따로 배포되어 있으면 `app/.env`에 `MIRROR_API_ORIGIN=http://127.0.0.1:8080`처럼 **서버 주소만** 넣고 Expo를 다시 실행합니다. 웹을 서버에 올릴 때는 `deploy/gcp/web.sh`가 정적 한 페이지로 빌드하고(`MIRROR_WEB_SPA=1`, `app.config.js`), Caddy가 `/api/game`을 AI 서버로 넘깁니다(`deploy/gcp/README.md` 4-1).

## Android에서 실행

1. AI 서버를 먼저 켭니다: `cd ai-server && npm start` (키가 없으면 모의 모드)
2. `app/.env` 파일을 만들고 서버 주소를 넣습니다. 이 파일은 커밋하지 않습니다.
   ```
   EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api/game
   ```
   - 에뮬레이터: `10.0.2.2`가 내 PC를 가리킵니다.
   - 실제 폰: 서버를 켤 때 나오는 같은 와이파이 주소를 씁니다. 아이폰 Expo Go는 처음 열 때 **로컬 네트워크 허용**이 필요합니다.
   - 학교·회사 와이파이는 기기끼리 접속을 막을 수 있습니다. 안 되면 폰 핫스팟을 씁니다.
3. 앱을 켭니다.
   ```bash
   npm install
   npx expo start -c   # a: 안드로이드 에뮬레이터, QR: 폰의 Expo Go
   ```

## APK 만들기 (GitHub Actions, 가장 빠름)

Expo 계정 없이 GitHub 서버에서 빌드합니다. 저장소가 공개라 무료이고 대기열이 없습니다(15~25분).

1. GitHub 저장소의 **Actions** 탭 → 왼쪽 **Android APK** → **Run workflow**
   - `api_url`: 비워 두면 앱의 **설정 → 서버 주소**에서 넣습니다. 배포한 서버가 있으면 그 주소를 넣어 둡니다.
   - `abis`: 기본값은 폰(`arm64-v8a`, `armeabi-v7a`)과 PC의 안드로이드 에뮬레이터·블루스택(`x86_64`, `x86`) 모두입니다. 폰에만 깔 거면 `arm64-v8a,armeabi-v7a`로 바꾸면 파일이 작아지고 조금 빨라집니다. x86이 빠진 APK는 블루스택에서 실행하자마자 꺼집니다.
2. 실행이 끝나면 그 실행 페이지 맨 아래 **Artifacts**에서 받습니다(zip 안에 APK). 14일 동안 보관됩니다.
3. 테스트용 서명이라 다른 방법(EAS 등)으로 만든 APK가 설치돼 있으면 먼저 지우고 설치합니다.

## APK 만들기 (EAS Build)

폰에 설치할 APK는 Expo 서버에서 빌드합니다. PC에 Android Studio가 없어도 됩니다. 설정은 `eas.json`의 `preview`에 있습니다. 패키지 이름은 `kr.ac.gnu.mirrorcounsel`입니다.

1. 처음 한 번만 합니다. 무료 Expo 계정이 필요합니다.
   ```bash
   cd app
   npm install -g eas-cli
   eas login
   eas init        # 이 프로젝트를 Expo 계정에 연결 (app.json에 projectId가 추가됨 → 커밋)
   ```
2. 서버 주소를 EAS에 저장합니다. 빌드할 때 앱 안에 **고정**되므로, 주소가 바뀌면 다시 빌드해야 합니다. `app/.env`는 빌드에 올라가지 않습니다.
   ```bash
   eas env:set --environment preview --name EXPO_PUBLIC_API_URL --value http://192.168.0.10:3000/api/game --visibility plaintext
   # 주소를 바꿀 때도 같은 명령에 새 주소를 넣고 다시 빌드합니다
   ```
   - 같은 와이파이의 PC 서버: `http://<PC의 와이파이 IP>:3000/api/game`. PC IP가 바뀌면 다시 빌드합니다.
   - 배포한 서버: `https://<서버 주소>/api/game`
   - `10.0.2.2`는 에뮬레이터 전용이라 실제 폰에서는 안 됩니다.
3. 빌드합니다. 10~20분 뒤 나오는 링크나 QR로 폰에서 받아 설치합니다(처음엔 "출처를 알 수 없는 앱" 허용 필요).
   ```bash
   eas build -p android --profile preview
   ```

참고
- PC 서버처럼 `http://` 주소도 쓸 수 있게 `expo-build-properties`로 HTTP 통신을 허용해 두었습니다(Android는 정식 빌드에서 HTTP를 기본으로 막습니다). 서버를 HTTPS로 배포하면 `app.json`에서 `usesCleartextTraffic`를 빼도 됩니다.
- 서버 주소는 앱의 **설정 → 서버 주소**에서도 바꿀 수 있습니다. IP만 넣으면 `http://IP:3000/api/game`으로 맞추고 연결을 확인합니다. **연결 테스트** 버튼으로 저장하기 전에 주소를 시험할 수 있고, 안 되면 이유(시간 초과·닿지 못함·HTTP 오류·다른 서버)를 알려 줍니다. 웹은 설정 → 서버 연결 테스트로 Expo 서버와 AI 서버가 모두 켜져 있는지 확인합니다. 그래서 2번을 건너뛰고 빌드해도 되고, PC IP가 바뀌어도 다시 빌드할 필요가 없습니다. 설정에서 넣은 주소가 빌드할 때 넣은 주소보다 우선합니다.
- 주소가 하나도 없으면 앱이 "서버 주소가 아직 없어요"라고 알려 줍니다.

## 화면 흐름

처음 실행: 내 캐릭터 고르기 → 홈 → 동의(처음 한 번) → 걱정 입력 → 손님 맞이 → 상담 → 손님 배웅 → 거울(조언 고르기 → 비추는 중 → 비교·판단) → 마무리. 위험이 감지되면 어느 단계에서든 도움 안내로 갑니다.

## 폴더 구조

```
app/
├── src/
│   ├── app/          화면 (파일 이름 = 화면 주소)
│   ├── api/game.ts   AI 서버와 주고받는 부분 (ai-server/docs/api.md 기준)
│   ├── components/   공통 부품 (거울, 버튼, 말풍선, 크레파스 테두리 등)
│   ├── state/        한 판 상태(session), 기기 저장(profile: 캐릭터·동의·카드)
│   ├── data/         손님·플레이어 그림 목록
│   └── theme/        색, 글꼴, 크레파스 스위치(CRAYON)
└── assets/           손님 그림(guests, 8명), 아치형 거울 테두리(mirror), 밤하늘 배경·아이콘(images), 질감(textures)
```

## 기기에만 저장하는 것

내 캐릭터, 동의 상태, 카드 보관함은 이 폰(AsyncStorage)에만 저장합니다.
