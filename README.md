# 선배 어디가 — 수원대학교 취업정보

2026.12 수원대학교 교내 AI 챌린지 해커톤 출품작. 수원대 졸업생의 취업 현황, 진출 분야, 직무별 준비 정보를 학과별로 보여주는 웹사이트입니다.

- 배포 사이트: https://aichallenge-orcin.vercel.app/ (`main` 브랜치에 푸시하면 자동 배포)
- 실습 서버 미리보기: `python3 backend/server.py` → `https://ahnbi4.suwon.ac.kr:5400/<아이디>/`

## 폴더 구조

```
AI_CHALLENGE/
├── frontend/            프론트엔드: 실제로 배포되는 웹사이트
│   ├── index.html       화면 구조와 문구
│   ├── css/style.css    디자인 (1~6번 구역: 색·글꼴·공통 부품·그래프·홈, 7번부터 화면별 부품)
│   ├── img/             logo.png 머리글 로고(159×48, 3배 크기 파일) · icon-*.png 탭 아이콘 · og.png 링크 미리보기(1200×630)
│   ├── js/app.js        화면 동작 (그래프, 검색, 즐겨찾기, 화면 이동)
│   └── data/            ⚠ 자동 생성 파일 — 직접 고치지 말 것
├── api/                 서버 함수 (Vercel 이 /api/... 주소로 실행)
│   ├── work24.py        고용24 Open API 중계: 인증키를 숨기고 대신 불러온다
│   └── career.py        수원대 진로취업 포털 채용공고·교내 비교과 프로그램 목록을 읽어 온다 (아래 '수원대 채용정보')
├── backend/             백엔드: 자료 변환·검사, 미리보기 서버
│   ├── build_data.py    data/ 원본 → frontend/data/*.json (오류 검사 포함)
│   ├── build_work24.py  고용24 자료·지역 목록을 미리 받아 frontend/data/work24*.json 으로 저장
│   ├── build_career.py  수원대 채용공고 상세(직무·업종 등)를 공고마다 한 번만 받아 frontend/data/career.json 에 쌓음
│   ├── server.py        6000번 포트 미리보기 서버 (data/ 가 바뀌면 자동 반영, /api/work24·/api/career 포함)
│   └── requirements.txt 필요한 파이썬 패키지 (openpyxl)
├── data/                데이터 원본: 내용을 바꿀 때는 여기만 고친다
│   ├── 수원대_학과별_가상졸업생_840명.xlsx   가상 졸업생 사례 (시연용 합성 데이터)
│   ├── school_stats.json                    학교 공시·취업현황 통계
│   ├── job_groups.json                      직무 가이드의 분야 묶음·관심사 추천 규칙
│   └── work24_centers.json                  고용24 공식 지방고용노동청·고용센터 코드표
├── archive/             예전 버전 보관 (배포되지 않음)
│   └── prototype.html   첫 프로토타입 '취업 길잡이'
├── .env.example         API 인증키 이름 견본 (실제 키는 .env 에, 깃에 올리지 않음)
└── vercel.json          배포 설정: frontend/ 폴더를 사이트로 올리고, 서버 함수는 서울(icn1)에서 실행
```

## 무엇을 고치려면 어디를

| 바꾸고 싶은 것 | 고칠 파일 |
|---|---|
| 화면 문구, 섹션 추가·삭제 | `frontend/index.html` |
| 색, 글꼴, 간격, 버튼 | `frontend/css/style.css` 1번 구역 `:root` (브랜드 남색 `--accent` #003670, 포인트 노랑 `--hl` #E9B800, 글꼴 `--font` 배민 도현체, 굵기가 하나라 `font-synthesis:none`). 노랑은 흰 바탕에서 글자로 읽기 어려워(대비 1.9:1) 밑줄·점·별에만 쓴다 |
| 아이콘 | `frontend/js/app.js` 의 `ICONS` (Lucide 모양 SVG). HTML 에서는 `<span data-icon="이름">` 으로 넣는다 |
| 로고 | `frontend/img/logo.png` (같은 이름으로 바꿔 넣기, 크기가 다르면 `style.css` 의 `.wordmark img`) |
| 그래프·검색·즐겨찾기 동작, 외부 링크 | `frontend/js/app.js` |
| 가상 졸업생 사례 | `data/수원대_학과별_가상졸업생_840명.xlsx` |
| 학과별 취업률, 진출 분야, 자격증, 급여 등 통계 | `data/school_stats.json` |
| 직무 가이드 분야, 관심사로 직무 찾기 낱말 | `data/job_groups.json` (관심사 추천은 `keywords`, 채용공고 맞추기는 `jobKeywords`, 훈련과정은 `trainKeywords`) |
| 직무 가이드 준비 로드맵 | 가상 졸업생 직무 → 분야 연결은 `data/job_groups.json` 의 `caseJobs`, 집계·문구는 `frontend/js/app.js` 의 `renderRoadmap` (엑셀에 새 직무를 넣으면 `caseJobs` 에도 넣는다. 빠지면 빌드가 경고) |
| 마감 알림판 (별 버튼으로 저장한 공고·프로그램, 구글 캘린더·.ics 파일) | `frontend/js/app.js` 의 `renderPostBoard`·`downloadIcs`, 디자인은 `style.css` 14번 구역. 저장은 브라우저 localStorage `sunbae-eodiga.saved-posts.v1` (관심 직무 즐겨찾기와 따로) |
| 내 스펙 진단 (학점·토익·자격증을 분야별 가상 선배와 비교) | `frontend/js/app.js` 의 `renderSpecCheck` (비교 대상은 준비 로드맵과 같은 `caseJobs` 사례), 디자인은 `style.css` 15번 구역 |
| 홈 첫 화면·목적별 카드·데이터 신뢰 영역 | 문구·카드 연결은 `frontend/index.html` 의 `#v-home`, 데이터 숫자는 `frontend/js/app.js` 의 `renderHome` (모두 `stats.json` 에서 계산), 디자인은 `style.css` 6번 구역 |
| 그래프 설명·핵심 인사이트·상세 수치 | 인사이트 문장은 `renderDept`·`renderPaths`·`renderJobs` 에서 실제 숫자로 계산, 막대 상세 수치는 `bars()` 의 `tip`, 디자인은 `style.css` 5번 구역 |
| 화면 사이 흐름 (다음 단계 버튼, 분야 이어가기) | 버튼은 `index.html` 의 `.next-step`·`data-go-view`·`data-go-links-group`, 분야 이어가기는 `app.js` 의 `goLinksWithGroup`·`linksContext` |
| 자료 검사 규칙, 미리보기 서버 | `backend/` |
| 고용24 목록 (불러오는 조건, 지역, 빼는 과정) | `api/work24.py` (화면 모양은 `frontend/js/app.js` 의 `LIVE_ROW`) |
| 관심 직무 맞춤 정부 지원 과정 (추천 규칙) | 분야별 NCS 코드·제목 낱말은 `data/job_groups.json` 의 `ncs`·`trainKeywords`, 점수 계산은 `frontend/js/app.js` 의 `renderRecs` |
| 고용센터 프로그램 카드 주제·색 | 주제 낱말은 `frontend/js/app.js` 의 `PGM_TOPICS`, 색은 `style.css` 7번 구역 `.pgm-card` |
| 수원대 채용정보 (읽어 오는 공고, 화면 모양, 관심 직무 맞추기) | 읽기는 `api/career.py`, 화면은 `frontend/js/app.js` 의 `drawJobs`·`jobRow`, 맞추기는 `jobMatcher`·`JOB_MATCH_MIN`, 디자인은 `style.css` 10번 구역 |

각 JSON 원본 맨 위 `"_설명"` 에 항목별 의미가 적혀 있습니다.

## 데이터를 바꾸는 순서

1. `data/` 의 엑셀이나 JSON 을 고친다. 엑셀은 첫 시트의 머리글 이름을 바꾸지 않는다 (열 순서는 바꿔도 된다).
2. 변환·검사를 실행한다.
   ```bash
   pip install -r backend/requirements.txt   # 처음 한 번
   python3 backend/build_data.py
   ```
   - `완료:` 가 나오면 `frontend/data/` 가 새로 만들어진 것이다.
   - `실패:` 가 나오면 어느 파일 몇 번째 줄/행을 고칠지 알려 준다. 고치고 다시 실행한다.
   - `경고:` 는 화면에서 빠지는 항목이 있다는 뜻이다 (예: 직무 이름 오타).
3. 미리보기로 확인한 뒤 `data/` 와 `frontend/data/` 를 함께 커밋·푸시한다.

`backend/server.py` 를 켜 두면 2번을 따로 하지 않아도, 새로고침할 때 자동으로 반영됩니다.

## 미리보기

```bash
python3 backend/server.py              # 실습 서버 (6000번 포트, 밖에서 접속 가능)
python3 backend/server.py --port 8000  # 내 컴퓨터: http://localhost:8000/
```

- `frontend/index.html` 을 파일로 더블클릭해 열면 자료를 읽지 못합니다. 반드시 서버로 여세요.
- 실습 서버는 최대 3일이면 꺼집니다. 발표 전에는 서버를 다시 켜고 위 명령을 다시 실행하세요.
- 끄기: 실행한 터미널에서 `Ctrl+C`, 또는 `pkill -f backend/server.py`

## 배포

`main` 에 푸시하면 Vercel 이 `vercel.json` 에 따라 `frontend/` 폴더를 그대로 배포합니다 (빌드 과정 없음).
그래서 자료를 바꿨다면 `python3 backend/build_data.py` 결과(`frontend/data/`)까지 커밋해야 사이트에 반영됩니다.

## API 연결 (고용24)

채용·취업지원 화면의 **고용센터 취업특강·프로그램**과 **국민내일배움카드 훈련과정**은 고용24 Open API 자료입니다.

```
화면(frontend/js/app.js) ─① 실시간 → api/work24.py (인증키 보관) → 고용24 Open API
                        └② ①이 안 되면 → frontend/data/work24.json (미리 받아 둔 자료, 키 없음)
```

- 인증키는 화면 코드에 넣으면 누구나 볼 수 있고, 이 저장소는 공개라 코드에 넣어도 안 됩니다. 그래서 서버 함수 `api/work24.py` 가 키를 들고 대신 불러옵니다.
- 지금 배포 사이트(Vercel)에는 키 환경변수가 없어서 ②로 동작합니다. 키를 넣으면 자동으로 ①이 됩니다.
  실습 서버 미리보기(`backend/server.py`)는 `.env` 의 키로 ①입니다.
- 제목 옆 표시: ①이면 `고용24 실시간 반영 중` (앞에 노란 점이 깜박임), ②이면 `고용24 · 12월 12일 기준` 처럼 받은 날을 보여주고
  마우스를 올리면 받은 시각까지 나옵니다 (`frontend/js/app.js` 의 `sourceChip`).
- 고용센터 프로그램은 제목 옆 `달력으로 보기` 를 누르면 달력으로 바뀝니다. 프로그램이 시작하는 날에 주제 색 점이 찍히고,
  날짜를 누르면 그날 프로그램이 아래에 나옵니다 (`frontend/js/app.js` 의 `drawCalendar`, `style.css` 8번 구역).

### 관심 직무 맞춤 정부 지원 과정

채용·취업지원 화면 맨 위. 즐겨찾기한 직무(최근 5개)마다 국민내일배움카드 훈련과정 3개를 골라 줍니다.
홈·직무 가이드의 즐겨찾기 목록 아래 `관심 직무 맞춤 정부 지원 과정 보기 →` 로도 갈 수 있습니다.

1. 직무 → 직무 분야: `job_groups.json` 의 `jobs` 에 있으면 그 분야, 없으면 이름에 분야 낱말이 가장 많이 든 분야
2. 분야의 NCS 코드(`ncs`)로 수원시·경기 훈련과정을 불러온다 (고용24 `srchNcs1~3`)
3. 점수: 관련도(NCS 일치 3점, 세부 분류까지 +1, 제목에 직무 낱말 1개당 2점·최대 3개) + 가산점(수원 2·경기 1, 한 달 안에 시작 1, 만족도 90점 이상 0.5)
4. 점수 순 3개와 근거를 카드에 표시 (같은 과정의 여러 회차는 가장 빠른 것 하나만)

화면의 `어떻게 골랐나요?` 를 누르면 같은 설명이 나옵니다.

### 미리 받아 둔 자료 새로 만들기 (②)

```bash
python3 backend/build_work24.py   # .env 의 키로 고용24 를 불러 frontend/data/work24.json 저장 (약 130번 호출)
```

- 고용센터 프로그램은 청 7곳 × 오늘부터 30일, 훈련과정은 시·도마다 시작일이 가까운 100개 + 수원시 전체를 받습니다.
  그래서 ②일 때 수원시 말고 다른 시·군·구를 고르거나 검색하면 받아 둔 것 중에서만 찾습니다 (화면에 그렇게 표시).
- 지역 목록(`frontend/data/work24_areas.json`)도 같이 새로 만듭니다.

### 지역 나누는 기준 (고용24 와 같음)

| 목록 | 1단계 | 2단계 | 출처 |
|---|---|---|---|
| 내일배움카드 훈련과정 | 시·도 16곳 (전남광주·전북 등 고용24 코드) | 시·군·구 | 고용24 훈련 검색 화면의 지역 목록 (`build_work24.py` 가 받아 옴) |
| 고용센터 프로그램 | 지방고용노동청 7곳 (예: 경기청, 중부청=인천·강원) | 고용센터 | 고용24 Open API 고용지청/센터코드 표 (`data/work24_centers.json`) |

기본 선택은 경기 → 수원시, 경기청 → 전체 고용센터입니다 (`frontend/js/app.js` 의 `DEFAULT_OFFICE`, `DEFAULT_AREA1·2`).
- 지난 일정은 화면에서 자동으로 빠지므로, 오래되면 (특히 발표 전에) 다시 실행하고 `frontend/data/work24.json` 을 커밋·푸시합니다.

### 키 이름

| 환경변수 이름 | 고용24 API 이름 | 쓰는 곳 |
|---|---|---|
| `WORK24_PROGRAM_KEY` | 구직자취업역량 강화프로그램 | 고용센터 취업특강·프로그램 (실시간은 14일) |
| `WORK24_TRAINING_KEY` | 국민내일배움카드 훈련과정 | 내일배움카드 훈련과정 (내일부터 60일 안에 시작) |

- **배포 사이트 (①로 바꾸려면):** Vercel 프로젝트(deil2 계정의 ai_challenge) → Settings → Environment Variables 에 위 이름과 키 값을 넣는다.
  넣은 뒤에는 **다시 배포해야** 적용된다 (Deployments → 맨 위 배포 ⋯ → Redeploy, 또는 아무 커밋이나 푸시).
- **미리보기 서버:** `.env.example` 을 `.env` 로 복사해 키를 채우면 `backend/server.py` 가 읽는다.
- 확인: 배포 사이트 주소 뒤에 `/api/work24?kind=programs` 를 붙여 열면 JSON 이 나와야 한다.
  `인증키가 설정되지 않았습니다` 가 보이면 환경변수 이름이나 재배포를 확인한다.
- 고용24 키는 하루 1,000번까지 부를 수 있다. 응답은 Vercel 이 3시간 캐시해서 방문자가 많아도 넘지 않는다.
- 받아 두었지만 아직 쓰지 않는 키(직업정보, 직무정보, 청년일자리강소기업, 컨소시엄·일학습병행 훈련과정)도 작업한 실습 서버의 `.env` 에 이름을 붙여 보관해 두었다.

## 수원대 채용정보 (진로취업 포털)

채용·취업지원 화면의 **수원대 채용정보**는 [수원대 진로취업 포털](https://career.suwon.ac.kr/)의
'채용정보 > 학교제공채용정보' 중 마감 전 공고입니다. 포털에 Open API 가 없어 로그인 없이 열리는 공개 화면을 읽습니다.

```
화면(app.js) ─① 실시간 목록 → api/career.py → 포털 목록 화면 (회사·제목·마감일·추천 여부·규모)
            └② 상세 내용   → frontend/data/career.json (직무·업종·근무형태·지역·급여, build_career.py 가 받아 둠)
            ①에 ②를 공고 열쇠(등록일|회사|제목)로 붙인다. ①이 안 되면 ②만 보여준다.
```

- **상세 화면은 열 때마다 포털의 공고 조회수가 1 오릅니다.** 그래서 실시간(①)으로는 목록만 읽고,
  상세는 `build_career.py` 가 공고마다 **한 번만** 엽니다 (이미 받은 공고는 다시 열지 않음). 동시에 여러 개를 열면
  학교 서버가 오류를 내므로 0.7초 간격으로 하나씩 엽니다.
- 그래서 새로 올라온 공고는 `build_career.py` 를 다시 돌리기 전까지 회사·제목·마감일만 보입니다 (화면에 그렇게 표시).
  일주일에 한 번쯤, 특히 발표 전에 아래를 실행하고 `frontend/data/career.json` 을 커밋·푸시합니다.
  ```bash
  python3 backend/build_career.py   # 새 공고만 상세를 열어 career.json 에 더함 (보통 1분 안쪽)
  ```
- 학교 서버가 느려 목록 한 쪽에 3~4초 걸립니다. ①은 8~16쪽을 동시에 받아 10초쯤 걸리고, Vercel 이 3시간 캐시합니다
  (`vercel.json` 에서 이 함수만 최대 60초까지 기다리도록 설정).
- 제목 옆 표시는 고용24 와 같은 방식입니다 (①이면 `진로취업 포털 실시간 반영 중`, ②만이면 `진로취업 포털 · 12월 12일 기준`).
- 고르기: 전체 · 추천채용 · ★ 내 관심 직무, 고용형태, 근무 지역, 검색(회사·직무·업종·업무 내용), 정렬(마감이 가까운 순·최근 등록 순).
- **내 관심 직무**: 즐겨찾기한 직무 → 직무 분야(`job_groups.json`) → 직무 이름 낱말 + 분야 낱말(`jobKeywords`·`trainKeywords`).
  낱말이 공고의 직무 이름에 있으면 3점, 수행업무·응시자격에 있으면 1점, 4점 이상을 점수 순으로 보여주고 일치한 낱말을 카드에 적습니다.
  공고 4개 중 1개 넘게 나오는 흔한 낱말(예: 관리)은 직무 이름에 있을 때만 셉니다.
- 포털 화면 구조가 바뀌어 목록이 안 나오면 `api/career.py` 의 `parse_list`·`parse_detail` 을 고치고 `build_career.py` 로 시험합니다.
- **교내 취업 프로그램**: 포털 '프로그램 > 진로취업 비교과프로그램' 중 '진행중'(신청 가능)인 것을 신청 마감이 가까운 순으로 보여줍니다.
  실시간은 `api/career.py?kind=programs` (목록만 읽음), 안 되면 `frontend/data/career_programs.json` (`build_career.py` 가 함께 만듦).
- **홈 '지금 지원·신청할 수 있어요'**: 마감이 가까운 수원대 채용공고·교내 프로그램 4개씩 (`frontend/js/app.js` 의 `renderHomeNow`, 디자인은 `style.css` 12번 구역).
- 포털의 '채용정보 > 취업성공수기'와 '진로설계 > 선배 멘토링'은 학생 로그인이 필요한 화면이라 내용을 가져오지 않고 링크만 둡니다
  (취업성공수기: 채용정보 칸 아래 버튼 · 학과 현황 안내 문구 / 선배 멘토링: 취업 사이트 바로가기 · 준비 로드맵 4학년 · 학과 현황 안내 문구).

## 화면 구성과 사용자 흐름 (2026-12 UI/UX 개선)

```
홈 ─ 목적별 카드 4개 ─┬─ 우리 학과 취업률이 궁금해요 → 학과 현황
                      ├─ 어떤 직무가 나에게 맞을까요? → 직무 가이드 ① 분야 고르기 (관심사로 찾기)
                      ├─ 취업 준비를 어떻게 시작할까요? → 직무 가이드 ③ 준비 로드맵·④ 스펙 진단
                      └─ 지원할 기업을 찾고 있어요 → 채용·취업지원
학과 현황 ─[나에게 맞는 직무 찾아보기]→ 직무 가이드 (학과 유지)
직무 가이드 ─[관련 채용공고·교육과정 보기]→ 채용·취업지원 (고른 분야로 공고·훈련과정 거름)
채용·취업지원 ─ 별 버튼 저장 ─[마감 알림판 보기]→ 홈 마감 알림판 → 구글 캘린더·.ics
```

- 홈 '이 서비스가 쓰는 데이터'는 실제 자료(공시 통계·취업현황자료)에서 계산한 숫자만 보여주고, 가상 졸업생 사례는 '가상 데이터' 표시로 따로 안내한다.
- 그래프마다 설명·핵심 인사이트(실제 숫자로 계산)·출처와 기준연도를 붙였고, 막대에 마우스를 올리거나 키보드로 가면(휴대폰은 누르면) 상세 수치가 나온다.
- 막대그래프 줄들은 CSS subgrid 로 같은 칸 너비를 써서, 막대 시작·끝과 학교 평균선이 줄마다 같은 위치다.
- 저장·해제 때 화면 아래 알림이 뜨고, 자료를 못 불러오면 '다시 시도' 버튼이 나온다.

## 지켜야 할 것

- **API 키·비밀번호를 코드에 넣지 않는다.** `frontend/` 는 누구나 볼 수 있습니다. 외부 API 를 붙일 때는 `api/work24.py` 처럼 서버 함수에서 키를 쓰고(`.env`, Vercel 환경변수), 화면은 그 서버 주소만 부릅니다 (`frontend/js/app.js` 의 `API_ENDPOINTS`).
- **학교에서 받은 원본 자료(엑셀·CSV)는 올리지 않는다.** `.gitignore` 가 막고 있으며, 시연용 가상 졸업생 엑셀만 예외입니다.
- **`frontend/data/` 는 직접 고치지 않는다.** 다음 빌드 때 덮어써집니다.
- **경로는 상대 경로로 쓴다** (`css/style.css` ○, `/css/style.css` ✕). 실습 서버 주소가 `/<아이디>/` 아래이기 때문입니다.

## 백엔드 확장

- 실습 서버용 파이썬 API: `backend/server.py` 의 `API_ROUTES` 에 함수를 추가합니다 (예: `/api/health`).
- 배포 사이트(Vercel)에서 쓰는 API: 저장소 맨 위에 `api/` 폴더를 만들고 서버리스 함수를 둡니다. 키는 Vercel 프로젝트의 Environment Variables 에 넣습니다.
