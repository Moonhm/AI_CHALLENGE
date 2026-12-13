"""data/ 의 원본 자료를 검사하고 frontend/data/ 의 JSON 으로 만든다.

    python3 backend/build_data.py

- data/수원대_학과별_가상졸업생_840명.xlsx → frontend/data/graduates.json
- data/school_stats.json                   → frontend/data/stats.json
- data/job_groups.json                     → frontend/data/job_groups.json

frontend/data/ 의 파일은 이 스크립트가 만드는 결과물이므로 직접 고치지 않는다.
문제가 있으면 무엇을 고쳐야 하는지 알려 주고 멈춘다 (경고는 표시만 하고 계속한다).
"""
import glob
import json
import math
import os
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "frontend", "data")

# 화면에 보일 학과 이름 (원본 자료의 이름 → 지금 이름). 원본(school_stats.json, 가상 졸업생 엑셀)은 그대로 두고
# 화면용 자료를 만들 때만 바꾼다. 화면(app.js DEPT_ALIAS)도 예전 이름으로 저장된 선택을 새 이름으로 옮긴다.
DEPT_RENAME = {"데이터과학부(수학과+응용통계학과)": "AI데이터과학부", "바이오싸이언스": "바이오사이언스"}
# 하나로 합쳐 보여줄 학과 (원본 이름 → 합칠 학과). 원본은 그대로 두고 화면용 자료만 합친다 (app.js DEPT_ALIAS 에도 넣는다).
# 학과 화면의 취업 숫자는 해마다 두 학과의 평균을 정수로 반올림한 것 (2026-12 요청, merge_row).
# 학교 전체 숫자(학교 평균 취업률·취업자 합계)는 합치기 전 원본으로 계산해 schoolY 로 따로 넣는다 (학과 수는 합친 뒤 개수).
# 가상 졸업생 사례는 합칠 학과(행정학과) 것만 남기고 합쳐지는 학과(야간) 사례는 뺀다 (학과별 15건 유지).
DEPT_MERGE = {"행정학과(야간)": "행정학과"}

# 엑셀 머리글 → 화면 코드에서 쓰는 이름. 엑셀 열 순서가 바뀌어도 머리글 글자만 같으면 된다.
GRADUATE_COLUMNS = {
    "가상 ID": "id",
    "단과대학": "college",
    "학과": "dept",
    "졸업연도": "year",
    "학점(4.5 만점)": "gpa",
    "자격증·면허·기타 시험": "certs",
    "TOEIC 점수": "toeic",
    "기타 어학 성적": "lang",
    "주요 활동명": "activity",
    "취업 준비 경험(활동 상세)": "detail",
    "활동 결과·수상": "result",
    "현재 기업·기관 유형": "orgType",
    "현재 직무": "job",
    "취업 상태": "status",
    "데이터 구분": "kind",
}
# 학과별 y 한 줄의 칸 순서. 화면(app.js)이 이 이름으로 칸을 찾는다.
DEPT_COLUMNS = ["졸업자", "취업대상자", "4대보험 취업", "해외 취업", "개인 창작", "1인 창업", "프리랜서"]
STATS_LISTS = ["ctype", "industry", "region", "gyeonggi", "jobL", "jobM", "jobS", "certs", "salary"]


class DataError(Exception):
    pass


warnings = []


def nfc(s):
    return unicodedata.normalize("NFC", s)


def clean(v):
    """글자 앞뒤 공백(눈에 안 보이는 전각 공백 포함)을 없애고 한글 형식을 맞춘다."""
    if isinstance(v, str):
        v = nfc(v).strip()
        return v or None
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, list):
        return [clean(x) for x in v]
    if isinstance(v, dict):
        return {k: clean(x) for k, x in v.items()}
    return v


def load_json(name):
    path = os.path.join(DATA, name)
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        raise DataError(f"{name} 파일이 data/ 폴더에 없습니다.")
    except json.JSONDecodeError as e:
        raise DataError(f"{name} {e.lineno}번째 줄 {e.colno}번째 글자 근처의 JSON 형식이 잘못됐습니다 ({e.msg}). 쉼표·따옴표·괄호를 확인하세요.")
    data.pop("_설명", None)
    return clean(data)


def find_graduates_xlsx():
    for f in glob.glob(os.path.join(DATA, "*.xlsx")):
        if "가상졸업생" in nfc(os.path.basename(f)):
            return f
    raise DataError("data/ 폴더에 이름에 '가상졸업생'이 들어간 엑셀 파일이 없습니다.")


def merge_row(ya, yb):
    """두 학과의 한 해 숫자 → 평균을 정수로 반올림 (.5 는 올림).
    졸업자·취업대상자는 그대로 반올림하고, 취업 형태 칸들은 '취업자 합계'를 먼저 반올림한 뒤 그 합이 되도록 나눈다
    (칸마다 따로 반올림하면 12.5+0.5 가 13+1=14 가 되어 취업자·취업률이 부풀기 때문). 나눌 때는 모두 내림한 뒤
    소수점 아래가 큰 칸부터 1씩 더한다 (같으면 원래 숫자가 큰 칸부터)."""
    half_up = lambda v: math.floor(v + 0.5)
    avg = [(x + z) / 2 for x, z in zip(ya, yb)]
    head, emp = [half_up(v) for v in avg[:2]], avg[2:]
    cells = [math.floor(v) for v in emp]
    order = sorted(range(len(emp)), key=lambda i: (emp[i] - cells[i], emp[i]), reverse=True)
    for i in order[:half_up(sum(emp)) - sum(cells)]:
        cells[i] += 1
    return head + cells


def build_stats():
    s = load_json("school_stats.json")
    for d in s.get("depts", []):
        d["dept"] = DEPT_RENAME.get(d.get("dept"), d.get("dept"))
    for key in ["meta", "deptColumns", "deptYears", "depts", "toeic", "spec", *STATS_LISTS]:
        if key not in s:
            raise DataError(f"school_stats.json 에 '{key}' 항목이 없습니다.")
    ncol, nyear = len(s["deptColumns"]), len(s["deptYears"])
    if s["deptColumns"] != DEPT_COLUMNS:
        raise DataError(f"school_stats.json deptColumns 는 {DEPT_COLUMNS} 이어야 합니다 (화면 코드가 이 이름으로 칸을 찾습니다).")
    seen = set()
    for d in s["depts"]:
        name = d.get("dept")
        if not name or not d.get("college"):
            raise DataError(f"school_stats.json depts 에 학과명이나 단과대학이 빈 줄이 있습니다: {d}")
        if name in seen:
            raise DataError(f"school_stats.json depts 에 '{name}' 학과가 두 번 있습니다.")
        seen.add(name)
        y = d.get("y")
        if not isinstance(y, list) or len(y) != nyear or any(not isinstance(r, list) or len(r) != ncol for r in y):
            raise DataError(f"'{name}' 의 y 는 {nyear}줄 × {ncol}칸 숫자여야 합니다.")
        for k, r in enumerate(y):
            if any(not isinstance(v, int) or v < 0 for v in r):
                raise DataError(f"'{name}' {s['deptYears'][k]['label']} 줄에 0 이상의 정수가 아닌 값이 있습니다: {r}")
            if r[1] > r[0]:
                warnings.append(f"'{name}' {s['deptYears'][k]['label']}: 취업대상자({r[1]})가 졸업자({r[0]})보다 많습니다.")
            if sum(r[2:]) > r[1]:
                warnings.append(f"'{name}' {s['deptYears'][k]['label']}: 취업자 합({sum(r[2:])})이 취업대상자({r[1]})보다 많습니다.")
    for key in STATS_LISTS:
        names = set()
        for row in s[key]:
            if not isinstance(row, list) or len(row) != 2 or not isinstance(row[0], str) or not isinstance(row[1], (int, float)):
                raise DataError(f"school_stats.json {key} 의 각 줄은 [이름, 숫자] 여야 합니다: {row}")
            if row[0] in names:
                raise DataError(f"school_stats.json {key} 에 '{row[0]}'이(가) 두 번 있습니다.")
            names.add(row[0])
    path_totals = {k: sum(v for _, v in s[k]) for k in ["ctype", "industry", "region", "salary"]}
    if len(set(path_totals.values())) > 1:
        warnings.append(f"진출 지도 항목별 합계가 서로 다릅니다 {path_totals} (화면의 '분석 대상'은 industry 합계를 씁니다).")
    toeic_names = {r[0] for r in s["toeic"]}
    for need in ["보유(%)", "평균", "중앙값"]:
        if need not in toeic_names:
            raise DataError(f"school_stats.json toeic 에 '{need}' 줄이 필요합니다.")
    # 학교 전체 합계는 합치기 전 원본으로 (화면 app.js 의 schoolY)
    s["schoolY"] = [[sum(d["y"][k][i] for d in s["depts"]) for i in range(ncol)] for k in range(nyear)]
    for src, dst in DEPT_MERGE.items():
        a = next((d for d in s["depts"] if d["dept"] == dst), None)
        b = next((d for d in s["depts"] if d["dept"] == src), None)
        if not a or not b:
            warnings.append(f"합칠 학과 '{src}' → '{dst}' 중 school_stats.json 에 없는 학과가 있어 합치지 않았습니다.")
            continue
        a["y"] = [merge_row(ya, yb) for ya, yb in zip(a["y"], b["y"])]
        a["merged"] = [dst, src]   # 화면에 '두 학과의 평균' 안내
        s["depts"].remove(b)
    return s


def build_groups(stats):
    g = load_json("job_groups.json")
    groups = g.get("groups")
    if not isinstance(groups, list) or not groups:
        raise DataError("job_groups.json 에 groups 목록이 없습니다.")
    jobs = {r[0] for r in stats["jobS"]}
    certs = {r[0] for r in stats["certs"]}
    ids = set()
    for x in groups:
        for key in ["id", "name", "jobs", "certs", "keywords", "hints"]:
            if key not in x:
                raise DataError(f"job_groups.json '{x.get('name') or x.get('id')}' 분야에 '{key}' 항목이 없습니다.")
        if x["id"] in ids:
            raise DataError(f"job_groups.json 에 id '{x['id']}'이(가) 두 번 있습니다.")
        ids.add(x["id"])
        for j in x["jobs"]:
            if j not in jobs:
                warnings.append(f"직무 분야 '{x['name']}': 직무 '{j}'이(가) school_stats.json jobS 에 없어 화면에서 빠집니다 (글자를 똑같이 맞추세요).")
        for c in x["certs"]:
            if c not in certs:
                warnings.append(f"직무 분야 '{x['name']}': 자격증 '{c}'이(가) school_stats.json certs 에 없어 화면에서 빠집니다.")
    return {"groups": groups}


def build_graduates(stats):
    try:
        import openpyxl
    except ImportError:
        raise DataError("openpyxl 이 필요합니다: pip install -r requirements.txt")
    path = find_graduates_xlsx()
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows = list(wb.worksheets[0].iter_rows(values_only=True))
    wb.close()
    if not rows:
        raise DataError(f"{os.path.basename(path)} 첫 번째 시트가 비어 있습니다.")
    header = [nfc(str(h)).strip() if h is not None else "" for h in rows[0]]
    missing = [h for h in GRADUATE_COLUMNS if h not in header]
    if missing:
        raise DataError(f"엑셀 첫 시트에 이 열이 없습니다: {missing} (머리글 글자를 확인하세요)")
    idx = {key: header.index(h) for h, key in GRADUATE_COLUMNS.items()}
    keys = list(GRADUATE_COLUMNS.values())
    dept_college = {d["dept"]: d["college"] for d in stats["depts"]}
    out, ids = [], set()
    for n, raw in enumerate(rows[1:], start=2):
        if all(v is None or str(v).strip() == "" for v in raw):
            continue  # 빈 줄
        r = {k: clean(raw[i]) if i < len(raw) else None for k, i in idx.items()}
        r["dept"] = DEPT_RENAME.get(r["dept"], r["dept"])
        if r["dept"] in DEPT_MERGE:   # 합쳐지는 학과의 가상 사례는 뺀다 (합칠 학과의 사례만으로 학과별 15건)
            continue
        where = f"엑셀 {n}행({r['id']})"
        if not r["id"]:
            raise DataError(f"엑셀 {n}행: 가상 ID 가 비어 있습니다.")
        if r["id"] in ids:
            raise DataError(f"{where}: 가상 ID 가 중복됩니다.")
        ids.add(r["id"])
        if r["dept"] not in dept_college:
            raise DataError(f"{where}: 학과 '{r['dept']}'이(가) school_stats.json 학과 목록에 없습니다.")
        if r["college"] != dept_college[r["dept"]]:
            warnings.append(f"{where}: 단과대학 '{r['college']}'이(가) 통계의 '{dept_college[r['dept']]}' 와 다릅니다.")
        if not isinstance(r["year"], int):
            raise DataError(f"{where}: 졸업연도는 숫자여야 합니다 ({r['year']!r}).")
        if r["gpa"] is not None and not (isinstance(r["gpa"], (int, float)) and 0 <= r["gpa"] <= 4.5):
            raise DataError(f"{where}: 학점은 0~4.5 숫자여야 합니다 ({r['gpa']!r}).")
        if r["toeic"] is not None and not (isinstance(r["toeic"], int) and 10 <= r["toeic"] <= 990):
            raise DataError(f"{where}: TOEIC 은 10~990 정수이거나 비워 둬야 합니다 ({r['toeic']!r}).")
        if not r["job"]:
            warnings.append(f"{where}: 현재 직무가 비어 있습니다.")
        out.append([r[k] for k in keys])
    return {"columns": keys, "rows": out}


def check_case_jobs(groups, grads):
    """준비 로드맵용 caseJobs (가상 졸업생 직무 → 직무 분야) 가 엑셀의 직무와 맞는지 본다."""
    job_i = grads["columns"].index("job")
    sim_jobs = {r[job_i] for r in grads["rows"] if r[job_i]}
    seen = {}
    for g in groups["groups"]:
        for j in g.get("caseJobs", []):
            if j in seen:
                warnings.append(f"직무 분야 caseJobs: '{j}'이(가) '{seen[j]}'와 '{g['name']}' 두 곳에 있습니다 (한 곳에만 두세요).")
            seen[j] = g["name"]
            if j not in sim_jobs:
                warnings.append(f"직무 분야 '{g['name']}' caseJobs: '{j}'이(가) 가상 졸업생 엑셀의 현재 직무에 없습니다 (글자를 맞추세요).")
    missing = sorted(sim_jobs - set(seen))
    if missing:
        warnings.append(f"가상 졸업생 직무 {len(missing)}개가 어느 분야 caseJobs 에도 없어 준비 로드맵에서 빠집니다: {', '.join(missing[:10])}")


def write_json(name, obj, rows_key=None):
    """rows_key 목록은 한 줄에 한 항목씩 써서 git 에서 바뀐 줄만 보이게 한다."""
    c = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    if rows_key:
        head = {k: v for k, v in obj.items() if k != rows_key}
        text = c(head)[:-1] + f',"{rows_key}":[\n' + ",\n".join(c(r) for r in obj[rows_key]) + "\n]}\n"
    else:
        text = c(obj) + "\n"
    tmp = os.path.join(OUT, name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, os.path.join(OUT, name))


def build(verbose=True):
    """성공하면 요약 문자열을 돌려주고, 자료에 문제가 있으면 DataError 를 낸다."""
    warnings.clear()
    stats = build_stats()
    groups = build_groups(stats)
    grads = build_graduates(stats)
    check_case_jobs(groups, grads)
    os.makedirs(OUT, exist_ok=True)
    write_json("stats.json", stats)
    write_json("job_groups.json", groups)
    write_json("graduates.json", grads, rows_key="rows")
    summary = f"학과 {len(stats['depts'])}개 · 직무 분야 {len(groups['groups'])}개 · 가상 졸업생 {len(grads['rows'])}명 반영"
    if verbose:
        for w in warnings:
            print("  경고:", w)
    return summary


if __name__ == "__main__":
    try:
        print("완료:", build())
    except DataError as e:
        print("실패:", e)
        sys.exit(1)
