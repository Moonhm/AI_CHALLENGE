# 선배 어디가 — 수원대학교 취업정보

2026.12 수원대학교 교내 AI 챌린지 해커톤 출품작. 수원대 졸업생의 취업 현황, 진출 분야, 직무별 준비 정보를 학과별로 보여주는 웹사이트입니다.

- 배포 사이트: https://aichallenge-orcin.vercel.app/ (`main` 브랜치에 푸시하면 자동 배포)
- 실습 서버 미리보기: `python3 backend/server.py` → `https://ahnbi4.suwon.ac.kr:5400/<아이디>/`

## 폴더 구조

```
AI_CHALLENGE/
├── frontend/            프론트엔드: 실제로 배포되는 웹사이트
│   ├── index.html       화면 구조와 문구
│   ├── css/style.css    디자인 (색은 맨 위 :root, 글꼴·로고 배치는 5번, 숫자 강조색은 6번 구역)
│   ├── img/logo.png     머리글 로고 (159×48)
│   ├── js/app.js        화면 동작 (그래프, 검색, 즐겨찾기, 화면 이동)
│   └── data/            ⚠ 자동 생성 파일 — 직접 고치지 말 것
├── backend/             백엔드: 자료 변환·검사, 미리보기 서버
│   ├── build_data.py    data/ 원본 → frontend/data/*.json (오류 검사 포함)
│   ├── server.py        6000번 포트 미리보기 서버 (data/ 가 바뀌면 자동 반영)
│   └── requirements.txt 필요한 파이썬 패키지 (openpyxl)
├── data/                데이터 원본: 내용을 바꿀 때는 여기만 고친다
│   ├── 수원대_학과별_가상졸업생_840명.xlsx   가상 졸업생 사례 (시연용 합성 데이터)
│   ├── school_stats.json                    학교 공시·취업현황 통계
│   └── job_groups.json                      직무 가이드의 분야 묶음·관심사 추천 규칙
├── archive/             예전 버전 보관 (배포되지 않음)
│   └── prototype.html   첫 프로토타입 '취업 길잡이'
└── vercel.json          배포 설정: frontend/ 폴더를 사이트로 올린다
```

## 무엇을 고치려면 어디를

| 바꾸고 싶은 것 | 고칠 파일 |
|---|---|
| 화면 문구, 섹션 추가·삭제 | `frontend/index.html` |
| 색, 글꼴, 간격 | `frontend/css/style.css` (색은 맨 위 `:root`, 글꼴은 5번 구역의 `--font`, 숫자 강조 노란색은 6번 구역의 `--hl`) |
| 로고 | `frontend/img/logo.png` (같은 이름으로 바꿔 넣기, 크기가 다르면 `style.css` 의 `.wordmark img`) |
| 그래프·검색·즐겨찾기 동작, 외부 링크 | `frontend/js/app.js` |
| 가상 졸업생 사례 | `data/수원대_학과별_가상졸업생_840명.xlsx` |
| 학과별 취업률, 진출 분야, 자격증, 급여 등 통계 | `data/school_stats.json` |
| 직무 가이드 분야, 추천 키워드 | `data/job_groups.json` |
| 자료 검사 규칙, 미리보기 서버, API | `backend/` |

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

## 지켜야 할 것

- **API 키·비밀번호를 코드에 넣지 않는다.** `frontend/` 는 누구나 볼 수 있습니다. 외부 API 를 붙일 때는 서버 쪽에서 키를 쓰고(`.env`, Vercel 환경변수), 화면은 그 서버 주소만 부릅니다 (`frontend/js/app.js` 의 `API_ENDPOINTS`).
- **학교에서 받은 원본 자료(엑셀·CSV)는 올리지 않는다.** `.gitignore` 가 막고 있으며, 시연용 가상 졸업생 엑셀만 예외입니다.
- **`frontend/data/` 는 직접 고치지 않는다.** 다음 빌드 때 덮어써집니다.
- **경로는 상대 경로로 쓴다** (`css/style.css` ○, `/css/style.css` ✕). 실습 서버 주소가 `/<아이디>/` 아래이기 때문입니다.

## 백엔드 확장

- 실습 서버용 파이썬 API: `backend/server.py` 의 `API_ROUTES` 에 함수를 추가합니다 (예: `/api/health`).
- 배포 사이트(Vercel)에서 쓰는 API: 저장소 맨 위에 `api/` 폴더를 만들고 서버리스 함수를 둡니다. 키는 Vercel 프로젝트의 Environment Variables 에 넣습니다.
