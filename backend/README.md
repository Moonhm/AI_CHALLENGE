# backend/ — 자료 준비 스크립트와 미리보기 서버

`data/`의 원본을 검사·변환하고 외부 자료를 미리 받아 `frontend/data/`의 JSON을 만드는 Python 스크립트와, 개발 중에 화면을 확인하는 미리보기 서버가 들어 있습니다. 배포 사이트(Vercel)에서는 이 폴더의 코드가 실행되지 않습니다. 팀이 직접 실행하고 결과 파일을 커밋합니다.

| 파일 | 역할 |
|------|------|
| `build_data.py` | `data/`의 가상 졸업생 엑셀 · `school_stats.json` · `job_groups.json`을 검사해 `frontend/data/graduates.json` · `stats.json` · `job_groups.json`으로 만듭니다. 문제가 있으면 고칠 곳을 알려 주고 멈춥니다 |
| `build_work24.py` | 고용24 Open API에서 고용센터 취업특강과 국민내일배움카드 훈련과정을 미리 받아 `frontend/data/work24.json`에, 지역 목록을 `work24_areas.json`에 저장합니다. `.env`의 인증키가 필요합니다 |
| `build_career.py` | 수원대 진로취업 포털의 마감 전 채용공고 목록과 공고별 상세(직무 · 업종 · 근무형태 · 지역 · 급여)를 `frontend/data/career.json`에, 신청 중인 교내 취업 프로그램을 `career_programs.json`에 저장합니다 |
| `build_dept_intro.py` | `data/dept_pages.json`에 적힌 수원대학교 홈페이지 학과 소개 페이지를 받아 `frontend/data/dept_intro.json`을 만듭니다 |
| `build_font_range.py` | 도현체에서 모양이 있는 글자만 골라 `frontend/css/font.css`의 `@font-face`(`unicode-range`)를 만듭니다. `fonttools`가 따로 필요합니다 |
| `server.py` | 미리보기 서버. `frontend/`를 그대로 보여주고 `/api/work24` · `/api/career` · `/api/health`를 함께 내줍니다. `data/`가 바뀌면 다음 접속 때 `build_data.py`를 자동으로 다시 실행합니다 |
| `requirements.txt` | 자료 변환에 필요한 패키지 (`openpyxl`) |

## 다른 폴더와의 연결

- **입력** — `data/`의 원본 파일, 저장소 맨 위 `.env`의 인증키(`build_work24.py`), 외부 사이트(고용24, 수원대 진로취업 포털, 수원대학교 홈페이지).
- **출력** — `frontend/data/*.json`과 `frontend/css/font.css`. 배포할 때 빌드를 하지 않으므로 이 결과 파일까지 커밋해야 사이트에 반영됩니다.
- **`api/`와 공유** — `build_work24.py`와 `build_career.py`, `server.py`는 `api/work24.py`, `api/career.py`의 함수를 그대로 불러 씁니다. 실시간 서버 함수와 미리 받아 둔 자료가 같은 코드로 만들어집니다.

## 실행

```bash
pip install -r backend/requirements.txt        # 처음 한 번 (build_data.py 용)
python3 backend/build_data.py                  # data/를 고친 뒤
python3 backend/server.py --host 127.0.0.1 --port 8000   # 미리보기: http://localhost:8000/
```

## 주의할 점

- `build_data.py`를 뺀 나머지 `build_*.py`는 **외부 서버에 실제로 요청을 보냅니다.** 꼭 필요할 때만 실행합니다.
  - `build_work24.py` — 고용24를 수백 번 부릅니다(키마다 하루 1,000번까지). 인증키가 없거나 결과가 비면 기존 파일을 그대로 둡니다.
  - `build_career.py` — 공고 상세 화면은 열 때마다 포털의 조회수가 오릅니다. 그래서 이미 받은 공고는 다시 열지 않고, 새 공고만 0.7초 간격으로 하나씩 엽니다. 상세를 하나 읽을 때마다 저장하므로 도중에 끊겨도 다시 실행하면 남은 공고만 엽니다.
  - `build_dept_intro.py` — 학교 서버에 부담을 주지 않도록 한 페이지씩 0.7초 간격으로 받습니다.
- `server.py`는 옵션 없이 켜면 모든 네트워크 인터페이스의 6000번 포트로 열립니다(수원대 실습 서버용 기본값). 내 컴퓨터에서는 위 예시처럼 `--host`, `--port`를 지정합니다.
- `server.py`의 `/api/career`는 수원대 진로취업 포털을 실제로 읽습니다(결과를 3시간 동안 기억).
- 미리 받아 둔 자료는 받은 날 기준입니다. 지난 일정은 화면에서 자동으로 빠지므로 오래되면 다시 받아 커밋합니다.

## 더 보기

- [저장소 README](../README.md) — 서비스 소개와 전체 구조
- [docs/DEVELOPMENT.md의 '데이터를 바꾸는 순서'](../docs/DEVELOPMENT.md#데이터를-바꾸는-순서) · ['미리보기'](../docs/DEVELOPMENT.md#미리보기) · ['API 연결 (고용24)'](../docs/DEVELOPMENT.md#api-연결-고용24)
