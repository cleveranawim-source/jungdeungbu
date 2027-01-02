# 명지대학교교회 중등부 앱

누구나 주소만 열면 이번 주 주보와 중등부 소식을 읽는 모바일 웹 앱이에요. 주보 작성과 출석은 관리자 몇 분만 로그인해서 해요([의도 문서](docs/intent/open-access.md)).
React + Vite + TypeScript, Firebase(Firestore · Authentication · Hosting)로 만들었어요.

- 앱 주소: **https://mjuc1416.web.app/** (관리자는 뒤에 `#/t`)
- 예전 주소 `https://cleveranawim-source.github.io/jungdeungbu/`는 새 주소로 넘겨 주는 안내 페이지예요. 예전에 보낸 개인 링크(`#/s/{토큰}`)는 누구나 보는 같은 화면으로 열리고, 토큰은 주소에서 지워져요.

## 들어가는 길

| 누가 | 어떻게 |
|---|---|
| 누구나(학생·선생님·처음 온 분) | 앱 주소만 열어요. 읽는 데는 로그인도 개인 링크도 없어요. 종이 주보와 같은 네 면(앞표지 · 주일예배 · 생일·반별명단 · 예배안내)을 옆으로 넘겨 읽고, **기도 제목** 단추로 목사님께 기도 제목을 보내요(보낼 때만 Google 계정으로 로그인) |
| 관리자(부장·부감·총무·회계와 담당 목사) | 앱 주소 뒤에 `#/t` → **관리자 로그인**(Google). 미리 초대한 이메일만 들어와요. 카카오톡 등 앱 안 브라우저에서는 Google 이 로그인을 막아서, 바깥 브라우저(Safari/Chrome)로 여는 안내가 대신 떠요 |

## 역할

- **누구나**: 주보(열자마자 이번 주 주보, 옆으로 넘기는 네 면 — 말씀은 주보에서 들어가요) · 기도(Google 계정으로 로그인해 보내기만, 보낸 글은 다시 보이지 않아요)
- **관리자**: 주보 · 출석(모든 반) · 관리(주보·설교·광고 작성, 드린 예물, 학생 명단, 반·관리자, 출석 현황과 CSV, 중등부 안내, 예배 화면·곡 보관함, 리조이스)
- **기도 읽는 사람**: 관리자 가운데 한 명. 관리 → **기도 제목**에서 처음 「내가 읽을게요」를 누른 계정만 기도 제목을 읽고 지워요. 보낸 지 90일이 지난 글은 이 화면을 열 때 이메일과 함께 지워져요. 한 번 정하면 앱에서는 바꿀 수 없어요(바꾸려면 Firebase 콘솔에서 `roles/prayerReader` 문서를 고쳐요)
- 예전에 초대한 반 선생님 계정(`role: 'teacher'`)은 로그인해도 권한이 없어요. 반·관리자 화면에 「권한 없음」으로 보여요

## 매주 하는 일 (관리자)

1. 관리 → **주보 작성**: 이번 주일 날짜를 고르고(지난 주보 복사 가능) 임시저장 후 **게시**
2. 관리 → **설교 작성**: 같은 날짜로 제목·본문·요약·적용 질문 입력
3. 필요하면 관리 → **광고** 추가·수정
   - 찬양팀은 관리 → **리조이스**에서 그 주일에 부를 찬양의 제목과 유튜브 링크(「공유 → 링크 복사」한 주소)를 올려요. 누구나 **리조이스** 탭에서 미리 들어요([의도 문서](docs/intent/rejoice-tab.md))
4. 주일에 관리자가 **출석** 탭에서 반마다 출석 체크(「지난주 출석대로 채우기」를 누르고 달라진 사람만 고쳐도 돼요)
   - 주일 뒤에 관리 → **드린 예물**에서 헌금하신 분 이름을 적어요. 지난주 이름이 채워진 채로 열리니 더하고 빼기만 하면 돼요. **금액은 적지 않아요.** 다음 주 주보(화면과 인쇄용)에 저절로 실려요
5. 학기 중간에 관리 → **출석 현황**에서 출석률 확인, 필요하면 CSV 내보내기

새 학생은 관리 → **학생 명단**에서 추가해요(여럿이면 일괄 붙여넣기). 학생 문서와 출석 기록 원본은 관리자만 봐요. 주보 작성에서 「출석·새 친구·생일 불러오기」를 누르고 게시하면 그 주의 반별 명단(이름과 지난주 출석 표시)이 주보에 복사되어 누구나 보게 돼요(종이 주보와 같아요).

선생님 생일은 관리 → **선생님 생일**에 적어 둬요(이름·월-일·음력 여부·호칭만 — 호칭은 목사님·선생님·부장님·부감님 가운데 골라요. 태어난 해는 적지 않아요. 엑셀에서 복사해 한꺼번에 붙여 넣어도 돼요). 같은 「불러오기」를 누르면 그 달 학생 생일과 함께 「이번 달 생일」에 실리고, 인쇄용 주보의 생일 달력과 예배실 화면에도 나와요. 음력 생일은 해마다 그 해의 양력 날짜로 바꿔 실어요([의도](docs/intent/teacher-birthdays.md)).

## 초기 1회 작업

1. Firebase 프로젝트를 새로 만든다.
2. **Firestore** 데이터베이스를 `asia-northeast3`(서울) 리전으로 만든다.
3. **Authentication → 로그인 방법**에서 **Google** 공급자를 켠다(익명 인증은 더 쓰지 않는다).
4. Hosting에 사이트 `mjuc1416`을 만들고(`npx firebase hosting:sites:create mjuc1416`), Authentication → 설정 → **승인된 도메인**에 `mjuc1416.web.app`을 추가한다(기본 사이트가 아니라서 자동으로 들어가지 않는다).
5. Firestore 콘솔에서 `invites/{본인 이메일(소문자)}` 문서를 만든다: `{ name: '이름', role: 'admin', classIds: [] }`
   - 초대 이메일은 **Google 계정 주소 그대로** 적는다(앱에서 관리자를 초대할 때도 같다). 대소문자는 알아서 맞추지만,
     점(`.`)이나 `+별칭`은 맞추지 않는다: `hong.gildong@gmail.com` 으로 로그인하는 분을 `honggildong@gmail.com` 으로 초대하면 들어오지 못한다.
6. Firebase 프로젝트 설정 → 내 앱(웹)의 설정값을 로컬 `.env.local`(`.env.example` 참고)과 GitHub 저장소 **Settings → Secrets and variables → Actions**에 `VITE_FIREBASE_*` 여섯 개로 넣는다.
   `VITE_USE_EMULATOR`는 넣지 않는다.
7. `.firebaserc`의 `default` 프로젝트 ID를 만든 프로젝트로 바꾼다(지금은 에뮬레이터용 `demo-jungdeungbu`).
8. 규칙과 인덱스를 올린다(컬렉션 그룹 인덱스가 없으면 출석 화면이 동작하지 않는다). 처음엔 Firebase CLI 로그인과 프로젝트 선택부터:
   ```
   npx firebase login
   npx firebase use <projectId>
   npx firebase deploy --only firestore
   ```
9. 키 파일 없는 배포(Workload Identity Federation)를 만든다: 서비스 계정 `github-hosting-deploy`(역할 `Firebase Hosting 관리자`·`Service Usage 소비자`)과 풀 `github`·공급자 `jungdeungbu`(조건: 이 저장소의 `refs/heads/main`). 값은 `.github/workflows/deploy.yml`의 `env`에 있다.
   GitHub 저장소 Settings → Pages → Source는 **GitHub Actions**(예전 주소 안내 페이지용). 그다음 `main`에 푸시한다.
10. 앱에서 `#/t`로 Google 로그인 → 관리 → **기도 제목**에서 「내가 읽을게요」를 먼저 누른 뒤(기도 읽는 한 사람), 반·학생을 등록하고 다른 관리자를 초대한다.

## 개발

```
npm install
npm run dev          # 개발 서버 (http://localhost:5173/)
npm run emu          # Firestore(8080)·Auth(9099) 에뮬레이터
npm run typecheck    # 타입 검사
npm run test:unit    # 단위 시험 (에뮬레이터 불필요)
npm run test:rules   # 보안 규칙·데이터 계층 시험 (에뮬레이터)
npm run test:e2e     # 화면 시험 (에뮬레이터 + Playwright)
npm run build        # dist/ 생성
```

에뮬레이터는 **Java**가 필요해요. `scripts/with-java.sh`가 PATH에 Java가 없으면 Homebrew `openjdk`를 찾아 붙이고(`brew install openjdk`), `emu`·`test:rules`·`test:e2e`는 이 스크립트를 거쳐 실행돼요.
에뮬레이터로 화면을 띄우려면 `VITE_USE_EMULATOR=1 npm run dev`.

GitHub Actions(`.github/workflows/deploy.yml`)는 `main` 푸시 때 타입 검사 → 단위 시험 → 빌드 → **Firebase Hosting 배포** → 예전 Pages 주소를 안내 페이지(`redirect/`)로 바꿔요. Firestore 규칙은 배포하지 않아요(규칙은 클라이언트보다 먼저, 로컬에서 시험한 뒤 `npx firebase deploy --only firestore`). Java와 에뮬레이터 설치는 하지 않으므로 `test:rules`·`test:e2e`는 **배포 전에 로컬에서** 돌려 주세요.

## 기기에서 직접 확인 (배포 후)

자동 시험이 닿지 않는 부분이에요. 배포할 때마다 휴대폰으로 한 번씩 봐 주세요.

- [ ] iPhone·갤럭시 **카카오톡 안 브라우저**에서 앱 주소 열기(주보 읽기 · 기도 제목은 바깥 브라우저로 여는 안내가 나오는지)
- [ ] **카톡에서 관리자 로그인**: Google 버튼 대신 안내가 뜨는지, 'Safari/Chrome으로 열기'(안드로이드는 **Chrome으로 열기** 버튼)로 바깥 브라우저에서 Google 로그인이 되는지
- [ ] **홈 화면 추가 후 실행**: 앱 주소를 홈 화면에 추가 → 아이콘으로 열면 바로 이번 주 주보가 열리는지
- [ ] **편집기 저장바와 키보드**: 주보·설교 작성에서 입력칸을 눌러 키보드가 올라와도 아래 저장바·입력칸이 가려지지 않는지
- [ ] 관리자 **로그아웃 뒤 다시 로그인**: 로그인 화면으로 돌아오고, 같은 계정으로 다시 들어가 출석 명단이 보이는지

## 데이터 구조 한 줄 요약

`teachers`·`invites`(관리자 계정) / `classes` · `students/{토큰}/attendance`(반·학생·출석 — 관리자만) / `staffBirthdays`(선생님 생일 — 관리자만. 이름·월-일·음력 여부·호칭뿐이고 다른 칸도, 이름에 숫자를 곁들이는 것도, 목사님·선생님·부장님·부감님이 아닌 호칭도 규칙이 거절) / `bulletins`·`sermons`·`announcements`(주보·설교·광고 — 누구나 읽음) / `bulletinDrafts/{날짜}`(주보 초안 — 관리자만, 게시본과 따로 저장) / `offerings/{주일 날짜}`(드린 예물 — 관리자만, 이름만 받아요. 금액을 둘 칸도, 이름에 숫자를 곁들이는 것도 규칙이 거절) / `decks/{id}` · `decks/{id}/slides/{n}`(찬양 곡과 설교 자료의 화면 그림 — 관리자만. 악보 저작권 때문에 학생 화면에는 내보내지 않아요) / `worshipPlans/{주일 날짜}`(그 주일 예배 순서에 넣은 곡 — 관리자만) / `rejoice/{주일 날짜}`(미리 듣는 찬양의 제목과 유튜브 영상 ID — 누구나 읽고 관리자만 씀) / `prayerInbox`(기도함 — Google 계정으로 로그인한 사람이 쓰기만, 기도 읽는 사람만 읽고 지움) / `roles/prayerReader`(기도 읽는 한 사람) / `classes/{id}/prayers` · `prayers`(개인 링크 시절의 예전 기도 글 — 새로 쓰지 못하고 기도 읽는 사람만 읽음).

중등부 안내와 이름이 든 덧붙임: `settings/info`(표어·에티켓·오시는 길·교회 전화) / `memberInfo/main`(섬기는 분들·개인 번호) · `bulletins/{날짜}/members/main`(새 친구·이번 달 생일·반별 명단·하나님께 드린 예물 — 게시된 주보일 때만). 모두 누구나 읽고, 지난 주보에도 남아요([의도](docs/intent/four-faces-and-records.md)). 그래도 공개 문서에는 반 ID·학생 토큰·헌금 금액을 넣지 않아요(금액은 어디에도 저장하지 않아요).

## 문서

- [설계 문서](docs/superpowers/specs/2026-11-09-jungdeungbu-app-design.md): 목적, 데이터 모델, 보안 규칙, 화면, 배포
- [주일 산책지도 디자인 기준](docs/design.md)에서 낮·밤 토큰과 네 면으로 넘겨 읽는 주보, 출석·편집 화면의 원칙을 설명해요.
