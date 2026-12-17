# api/ — 서버 함수

Vercel이 `/api/...` 주소로 실행하는 Python 서버 함수 두 개가 들어 있습니다. 화면(`frontend/js/app.js`)이 실시간 자료를 받을 때 부르는 곳이며, 두 파일 모두 Python 표준 라이브러리만 씁니다. 이 폴더의 `.py` 파일 하나가 그대로 주소 하나가 됩니다.

| 파일 | 역할 |
|------|------|
| `work24.py` | 고용24 Open API 중계. 인증키를 서버에만 두고 고용24를 대신 조회한 뒤, 화면에 필요한 칸만 JSON으로 돌려줍니다 |
| `career.py` | 수원대 진로취업 포털(`career.suwon.ac.kr`)의 로그인 없이 열리는 목록 화면을 읽어 마감 전 채용공고와 신청 중인 교내 취업 프로그램을 JSON으로 돌려줍니다. 인증키가 필요 없습니다 |

## 주소

| 주소 | 돌려주는 것 | 캐시 |
|------|-------------|------|
| `GET /api/work24?kind=programs&top=<지방고용노동청 코드>` | 고용센터 취업특강 (오늘부터 14일). `top`을 비우면 전국 | 12시간 |
| `GET /api/work24?kind=training&area1=&area2=&q=&ncs=` | 국민내일배움카드 훈련과정 (내일부터 60일 안에 시작). 지역·검색어·NCS 코드는 선택 | 3시간 (자정을 넘기지 않음) |
| `GET /api/career` | 수원대 채용정보 중 마감 전 공고 목록 | 3시간 |
| `GET /api/career?kind=programs` | 지금 신청할 수 있는 교내 취업 프로그램(포털의 진로취업 비교과프로그램) | 3시간 |

캐시는 Vercel이 응답 헤더(`s-maxage`)에 따라 해 줍니다. 위 표에 없는 파라미터나 두 번 들어간 파라미터, 앞뒤에 공백이 붙은 값(`work24`), `Authorization` 헤더가 붙은 요청은 400으로 거절합니다. 주소나 헤더를 조금씩 바꿔 캐시를 비켜 가면 고용24 하루 사용량과 학교 서버에 부담이 가기 때문입니다.

## 다른 폴더와의 연결

- **부르는 곳** — `frontend/js/app.js`의 `API_ENDPOINTS` (`api/work24`, `api/career`). 응답이 정상이 아니면 화면은 `frontend/data/`에 미리 받아 둔 JSON(`work24.json`, `career.json`, `career_programs.json`)으로 대신 보여줍니다.
- **같은 코드를 쓰는 곳** — `backend/server.py`(미리보기 서버)가 두 파일을 그대로 불러 `/api/work24`, `/api/career`로 내주고, `backend/build_work24.py`와 `backend/build_career.py`가 미리 받아 둘 자료를 만들 때도 이 파일들의 함수를 씁니다.
- **배포 설정** — 저장소 맨 위 `vercel.json`이 두 함수를 서울 리전(`icn1`)에서, 최대 60초까지 실행하도록 정합니다.

## 주의할 점

- **인증키는 코드에 넣지 않습니다.** `work24.py`는 환경변수 `WORK24_PROGRAM_KEY`, `WORK24_TRAINING_KEY`에서만 키를 읽습니다. 배포 사이트는 Vercel 프로젝트의 Environment Variables에, 내 컴퓨터는 깃에 올라가지 않는 `.env`에 넣습니다 (이름 견본: 저장소 맨 위 `.env.example`).
- 키가 없으면 `work24.py`는 고용24를 부르지 않고 503을 돌려주며, 화면은 미리 받아 둔 자료로 바뀝니다. 2026-12-17 현재 배포 사이트가 이 상태입니다(`/api/work24`는 503, `/api/career`는 정상 응답).
- `career.py`는 **목록 화면만** 읽습니다. 공고 상세 화면은 열 때마다 포털의 조회수가 올라가므로 실시간으로 열지 않고, `backend/build_career.py`가 공고마다 한 번만 받아 둡니다.
- 고용센터 취업특강 중 중장년 대상 과정과 개인 상담 일정은 낱말 목록(`SKIP_WORDS`)과 나이 표기 규칙(`SKIP_AGE`)으로 걸러 냅니다.
- 포털 화면 구조가 바뀌면 `career.py`의 `parse_list`, `parse_detail`(채용공고)이나 `parse_programs`(교내 취업 프로그램)를 고쳐야 합니다.

## 더 보기

- [저장소 README](../README.md) — 서비스 소개와 전체 구조
- [docs/DEVELOPMENT.md의 'API 연결 (고용24)'](../docs/DEVELOPMENT.md#api-연결-고용24) — 키 이름, 배포 사이트에 키 넣는 법, 사용량
- [docs/DEVELOPMENT.md의 '수원대 채용정보 (진로취업 포털)'](../docs/DEVELOPMENT.md#수원대-채용정보-진로취업-포털) — 실시간 목록과 상세를 합치는 방식
