# data/ — 데이터 원본

사람이 직접 관리하는 원본 자료입니다. 사이트에 보이는 통계, 가상 사례, 직무 분야 규칙의 내용을 바꿀 때는 이 폴더의 파일만 고칩니다. 화면이 실제로 읽는 파일은 `backend/`의 스크립트가 이 원본을 검사·변환해 만든 `frontend/data/`의 JSON입니다.

| 파일 | 역할 |
|------|------|
| `school_stats.json` | 학교에서 받은 공시·취업현황 자료를 정리한 집계 통계. 56개 학과의 공시연도별(2023·2024·2025 공시) 졸업자·취업대상자·취업 형태별 인원과, 학교 전체의 기업 유형 · 산업 · 근무 지역 · 직무 · 자격증 · 급여 · 토익 통계 |
| `수원대_학과별_가상졸업생_840명.xlsx` | 시연용 가상 졸업생 사례 (합성 데이터). 56개 학과 × 15명 = 840행이며, '자료 안내' 시트에 만든 목적과 사용 주의가 적혀 있습니다 |
| `job_groups.json` | 팀이 정한 직무 분야 10개. 분야별 실제 직무 이름(`jobs`) · 관련 자격증(`certs`) · 관심사 추천 낱말(`keywords`) · 채용공고와 훈련과정 맞추기 낱말(`jobKeywords`, `trainKeywords`) · NCS 코드(`ncs`) · 가상 사례 직무 연결(`caseJobs`) · 대표 직무(`hints`) |
| `dept_pages.json` | 학과 이름 → 수원대학교 홈페이지 학과 소개 페이지 번호(`menuno`). 소개 페이지를 연결하지 못한 2개 학과는 빈 목록입니다 |
| `work24_centers.json` | 고용24 Open API 안내의 고용지청/센터코드 표를 옮긴 것. 지방고용노동청 7곳과 고용센터 135곳 |

JSON 파일은 모두 맨 위 `"_설명"`에 항목별 의미가 적혀 있습니다.

## 다른 폴더와의 연결

| 원본 | 읽는 스크립트 | 만들어지는 파일 |
|------|---------------|-----------------|
| `school_stats.json` | `backend/build_data.py` | `frontend/data/stats.json` |
| `수원대_학과별_가상졸업생_840명.xlsx` | `backend/build_data.py` | `frontend/data/graduates.json` |
| `job_groups.json` | `backend/build_data.py` | `frontend/data/job_groups.json` |
| `dept_pages.json` | `backend/build_dept_intro.py` | `frontend/data/dept_intro.json` |
| `work24_centers.json` | `backend/build_work24.py` | `frontend/data/work24_areas.json` |

미리보기 서버(`backend/server.py`)는 이 폴더의 파일이 바뀌면 다음 접속 때 `build_data.py`를 자동으로 다시 실행합니다.

## 주의할 점

- **학교에서 받은 원본 엑셀·CSV는 저장소에 올리지 않습니다.** `.gitignore`가 `*.xlsx`, `*.xls`, `*.csv`를 막고 있으며, 시연용 가상 졸업생 엑셀만 예외입니다. `school_stats.json`에는 집계된 인원만 있고 개인별 기록은 없습니다.
- **가상 졸업생 사례는 실제 졸업생 정보가 아닙니다.** 엑셀의 '자료 안내' 시트 표현으로는 "선배 어디가 웹사이트 시연용 합성 데이터. 실제 수원대 졸업생 개인 기록이 아닙니다."이며, 활동명·수상 이력에 실제 기관명이 나오더라도 실제 참여·수상 사실을 뜻하지 않습니다. 실제 취업 통계와 합산하지 않습니다.
- **원본과 화면의 개수가 다릅니다.** 화면용으로 변환할 때 행정학과(야간)의 통계를 행정학과에 합치므로(두 학과의 연도별 평균) 학과는 56개 → 55개가 됩니다. 행정학과(야간)의 가상 사례 15건은 화면용 자료에서 빼므로 가상 사례는 840건 → 825건이 됩니다. 학교 전체 합계는 합치기 전 56개 학과로 계산합니다. 학과 이름 두 개도 화면에서만 바꿔 보여줍니다 (`backend/build_data.py`의 `DEPT_RENAME`, `DEPT_MERGE`).
- 엑셀은 첫 시트의 머리글 이름을 바꾸지 않습니다(열 순서는 바꿔도 됩니다). `school_stats.json`의 `deptColumns` 순서와 `job_groups.json`의 `id`도 바꾸지 않습니다.
- `job_groups.json`의 `jobs`, `certs`는 `school_stats.json`의 이름과 글자까지 같아야 합니다. 다르면 빌드가 경고하고 화면에서 빠집니다.
- 고친 뒤에는 `python3 backend/build_data.py`를 실행하고, 이 폴더와 `frontend/data/`를 함께 커밋합니다.

## 더 보기

- [저장소 README](../README.md) — 서비스 소개와 데이터 출처
- [docs/DEVELOPMENT.md의 '데이터를 바꾸는 순서'](../docs/DEVELOPMENT.md#데이터를-바꾸는-순서) · ['무엇을 고치려면 어디를'](../docs/DEVELOPMENT.md#무엇을-고치려면-어디를)
