# 수업 시보 (class-timer)

과정별 수업시간을 관리하고 교시 시작·종료 시각에 시보를 울리는 웹.

## 구성

- 화면 나눔: 휴대폰으로 `/`·`/admin.html`에 들어오면 모바일 화면 `/m/`·`/m/admin.html`로 바뀜. `?pc`·`?m`으로 들어오면 고른 화면을 기억함
- 대시보드 `/`: 현재 시각, 수업 상태, 다음 시보까지 남은 시간, 오늘의 시간표, 직접 시보 설정. 로그인 없이 사용함
- 작은 시계 창: 대시보드의 "작은 시계로 띄우기"로 항상 위에 떠 있는 시계를 띄움 (Chrome·Edge)
- 쉬는 시간 화면: 쉬는 시간·점심시간에 전체화면으로 남은 시간을 보여 줌
- 과정 진행: 대시보드에 진행 일수·시수(교시 1개 = 1시수)와 오늘 주제를 보여 줌. 공휴일·대체공휴일은 자동으로 빠짐(2020~2027년 목록)
- 시보: 오늘 수업일인 과정의 교시 시보와 종료 예고음을 오디오 시계에 미리 예약해 탭이 숨겨져도 정시에 울림. 수업일이 아닌 날은 울리지 않음
- 시보음 구분: 강의 시작·종료, 점심 시작·종료, 교시 시작·종료마다 음악 뒤에 안내 음성이 나옴(`public/assets/bells`). 음악은 하이든 트럼펫 협주곡 3악장(저작권 만료)을 VSCO 2 CE 악기 녹음(CC0)으로 새로 연주한 것이고, 음성은 타입캐스트(https://typecast.ai/kr)의 AI 목소리 현지로 만듦. 무료 음성이라 출처 표기가 필요하고 상업적으로 쓸 수 없음. 직접 시보는 `signal.mp3`를 씀
- 과정 자동 선택: 오늘 수업일인 과정 중 지금 시간대(시작 1시간 전~끝)의 과정을 고름. 오늘 수업일인 과정이 없으면 관리자가 정한 과정을 씀
- 관리자 모드 `/admin`: 로그인 후 과정별 시간 계획, 휴강일·보강일, 일차별 주제, 종료 예고 시간을 등록하고 진행 기록을 CSV로 내보냄
- 데이터: Netlify Database(Postgres)에 관리자 계정, 로그인 세션, 과정, 설정을 저장함
- 강의 이력: 메일·강의이력 문서로 날짜가 확인된 2020년 이후 강의·멘토링 27건을 기본 과정으로 등록함(`public/js/history.js`). 과정 목록·강의 이력은 연도·월로 묶어 보여 줌
- 날짜 팝업: 확정 일정 달력에서 날짜를 누르면 그날 과정·교시·주제를 보여 주고 휴강·보강·주제를 바로 고쳐 저장함

## 폴더

```
public/                      정적 페이지 (index.html, admin.html, css, js, assets)
netlify/functions/           API 함수 (/api/courses, /api/session)
netlify/database/migrations/ DB 테이블과 기본 과정 데이터
```

## 배포 흐름 (GitHub Pages 검증 → Netlify)

Netlify는 배포 횟수에 제한이 있으므로 GitHub Pages에서 먼저 검증한 뒤 Netlify로 보낸다.

1. `main`에 push → GitHub Actions가 GitHub Pages에 자동 배포함 (https://gabkeunc-sys.github.io/class-timer/)
2. GitHub Pages는 검증 모드로 동작함: 시간 계획은 브라우저에 저장되고, 관리자 로그인은 아무 아이디·비밀번호로 통과함
3. 검증이 끝나면 GitHub → Actions → "Netlify 배포 (release로 올리기)" → Run workflow를 실행함
4. `release` 브랜치가 갱신되고 Netlify가 그 브랜치만 빌드해 배포함 (서버 API와 Netlify Database 사용)

Netlify 설정: 프로덕션 브랜치 `release`, 브랜치 배포 끔, PR 미리보기 끔. `netlify.toml`의 `ignore`도 `release` 외 브랜치의 빌드를 건너뜀.

## 참고

- 관리자 비밀번호는 DB에 암호화(scrypt)되어 저장됨
- 시보음은 브라우저 정책 때문에 대시보드에서 "시보 시작"을 한 번 눌러야 울림
- 직접 시보는 그 브라우저에만 저장됨
