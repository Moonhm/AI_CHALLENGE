# frontend/ — 배포되는 웹사이트

'선배 어디가' 사이트 그 자체입니다. Vercel이 이 폴더를 빌드 없이 그대로 사이트로 올립니다(`vercel.json`의 `outputDirectory`). HTML 1개, CSS 2개, JavaScript 1개로 된 단일 페이지 앱이며 프레임워크와 번들러를 쓰지 않습니다.

| 파일 · 폴더 | 역할 |
|-------------|------|
| `index.html` | 일곱 개 화면의 구조와 문구, 데모 안내 팝업, 링크 미리보기용 메타 태그 |
| `css/style.css` | 모든 디자인 (색 · 글꼴 · 공통 부품 · 그래프 · 화면별 부품) |
| `css/font.css` | 도현체 `@font-face`. `backend/build_font_range.py`가 만드는 파일이라 직접 고치지 않습니다 |
| `js/app.js` | 모든 화면 동작: 자료 불러오기, 그래프, 검색, 즐겨찾기, 맞춤 추천, 화면 이동 |
| `img/` | `logo.png`(머리글 로고), `icon-32.png` · `icon-192.png` · `apple-touch-icon.png`(아이콘), `og.png`(링크 미리보기 이미지) |
| `data/` | 화면이 읽는 JSON 8개. **모두 자동 생성 파일**입니다 (아래 표) |

## `data/`의 파일

| 파일 | 내용 | 만드는 스크립트 |
|------|------|-----------------|
| `stats.json` | 학과별 취업 통계와 학교 전체 진출 통계 | `backend/build_data.py` |
| `graduates.json` | 가상 졸업생 사례 825건 (시연용, 실제 졸업생 아님) | `backend/build_data.py` |
| `job_groups.json` | 직무 분야 10개와 추천 규칙 | `backend/build_data.py` |
| `dept_intro.json` | 수원대학교 홈페이지 학과 소개를 미리 받아 둔 자료 | `backend/build_dept_intro.py` |
| `career.json` | 수원대 채용정보의 마감 전 공고와 상세를 미리 받아 둔 자료 | `backend/build_career.py` |
| `career_programs.json` | 신청 중인 교내 취업 프로그램을 미리 받아 둔 자료 | `backend/build_career.py` |
| `work24.json` | 고용24의 고용센터 취업특강 · 국민내일배움카드 훈련과정을 미리 받아 둔 자료 | `backend/build_work24.py` |
| `work24_areas.json` | 고용24 지역 · 고용센터 목록 | `backend/build_work24.py` |

## 다른 폴더와의 연결

- **자료** — `js/app.js`는 시작할 때 `stats.json`, `job_groups.json`, `graduates.json`을 읽고, 홈의 '지금 지원·신청할 수 있어요'에 쓰는 `career.json`과 `career_programs.json`도 실시간 목록과 함께 바로 읽습니다. `dept_intro.json`은 첫 화면이 뜬 뒤 한가할 때 미리 받아 두고, `work24_areas.json`은 채용·취업지원 화면을 처음 열 때 읽습니다. `work24.json`은 실시간 응답을 받지 못했을 때만 읽습니다.
- **실시간 목록** — 채용공고, 교내 취업 프로그램, 훈련과정, 고용센터 취업특강은 사이트와 같은 도메인의 `api/work24`, `api/career`(저장소의 `api/` 폴더)를 먼저 부르고, 응답이 정상이 아니면 위 표의 미리 받아 둔 자료로 보여줍니다. 채용공고와 교내 취업 프로그램은 실시간 응답이 2.5초 안에 오지 않으면 받아 둔 자료를 먼저 보여주고, 응답이 도착하면 바꿉니다.
- **저장** — 관심 직무, 저장한 공고·프로그램, 입력한 학점·토익은 브라우저 `localStorage`에만 남습니다. 서버로 보내지 않습니다.
- **화면 이동** — 주소의 `#home`, `#paths`, `#about`, `#dept`, `#guide`, `#links`, `#my`로 화면을 바꿉니다.

## 주의할 점

- **이 폴더의 `data/`(`frontend/data/`)는 직접 고치지 않습니다.** 다음에 스크립트를 실행하면 덮어써집니다. 통계 · 가상 사례 · 직무 분야를 바꾸려면 저장소 맨 위의 `data/` 원본을 고치고 `python3 backend/build_data.py`를 실행합니다. 나머지 파일은 위 표의 스크립트를 다시 실행해 만듭니다.
- **이 폴더의 모든 파일은 누구나 볼 수 있습니다.** API 인증키나 비공개 자료를 넣지 않습니다. 인증키는 서버 함수(`api/`)가 환경변수에서 읽습니다. 이 문서(`frontend/README.md`)는 예외로, Vercel이 사이트 주소로 내주지 않습니다(2026-12-18 배포에서 `/README.md`는 404). GitHub 저장소에서는 누구나 볼 수 있습니다.
- **경로는 상대 경로로 씁니다.** `css/style.css`처럼 쓰고, `/css/style.css`처럼 `/`로 시작하지 않습니다. 사이트가 주소의 하위 경로 아래에서도 열리도록 하기 위해서입니다.
- `index.html`을 파일로 직접 열면 자료를 읽지 못합니다. 저장소 맨 위에서 `python3 -m http.server 8000 --bind 127.0.0.1 --directory frontend`처럼 서버로 엽니다.
- 가상 졸업생 사례를 쓰는 칸은 화면에서 점선 테두리와 '가상 예시' 표시로 구분합니다. 이 구분을 없애지 않습니다.

## 더 보기

- [저장소 README](../README.md) — 서비스 소개와 전체 구조
- [docs/DEVELOPMENT.md의 '무엇을 고치려면 어디를'](../docs/DEVELOPMENT.md#무엇을-고치려면-어디를) — 화면 요소별로 고칠 파일과 함수
