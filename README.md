# 수업 시보 (class-timer)

과정별 수업시간을 관리하고 교시 시작·종료 시각에 시보를 울리는 웹.

## 구성

- 대시보드 `/`: 현재 시각, 수업 상태, 다음 시보까지 남은 시간, 오늘의 시간표, 직접 시보 설정. 로그인 없이 사용함
- 작은 시계 창: 대시보드의 "작은 시계로 띄우기"로 항상 위에 떠 있는 시계를 띄움 (Chrome·Edge)
- 쉬는 시간 화면: 쉬는 시간·점심시간에 전체화면으로 남은 시간을 보여 줌
- 관리자 모드 `/admin`: 로그인 후 과정별 시간 계획을 등록·수정하고 대시보드에 적용할 과정을 정함
- 데이터: Netlify Database(Postgres)에 관리자 계정, 로그인 세션, 과정, 설정을 저장함

## 폴더

```
public/                      정적 페이지 (index.html, admin.html, css, js, assets)
netlify/functions/           API 함수 (/api/courses, /api/session)
netlify/database/migrations/ DB 테이블과 기본 과정 데이터
```

## 배포 (GitHub → Netlify)

1. Netlify에서 Add new project → Import an existing project → GitHub → `class-timer` 저장소를 고름
2. 빌드 설정은 `netlify.toml`을 그대로 씀 (publish `public`, functions `netlify/functions`)
3. Project configuration → Environment variables에 `ADMIN_EMAIL`, `ADMIN_PASSWORD`를 넣음
4. Deploy를 누름. 배포 때 DB가 자동으로 만들어지고 마이그레이션이 적용됨
5. `/admin`에서 3번의 이메일·비밀번호로 처음 로그인하면 그 계정이 DB에 관리자로 등록됨

이후에는 `main` 브랜치에 push할 때마다 자동으로 다시 배포됨.

## 참고

- 첫 로그인 뒤 관리자 비밀번호는 DB에 암호화되어 저장됨. 환경변수를 바꿔도 등록된 비밀번호는 바뀌지 않음
- 시보음은 브라우저 정책 때문에 대시보드에서 "시보 시작"을 한 번 눌러야 울림
- 직접 시보는 그 브라우저에만 저장됨
