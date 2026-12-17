"""고용24(work24.go.kr) Open API 중계 서버 함수.

인증키를 화면(frontend/) 코드에 넣으면 누구나 볼 수 있으므로, 이 함수가 키를 들고 고용24에 대신 묻고
화면에는 필요한 칸만 JSON 으로 돌려준다.

  /api/work24?kind=programs&top=18000                       고용센터 취업특강·프로그램 (오늘부터 14일)
  /api/work24?kind=training&area1=41&area2=41110&q=데이터   국민내일배움카드 훈련과정 (내일부터 60일 안에 시작)

  지역 기준은 고용24 와 같다 (목록: frontend/data/work24_areas.json, backend/build_work24.py 가 만듦).
  - top: 관할 지방고용노동청 코드 (예: 18000 경기청). 비우면 전국. 고용센터별 거르기는 화면에서 한다.
  - area1: 훈련지역 시·도 코드 (예: 41 경기), area2: 시·군·구 코드 (예: 41110 수원시). 비우면 전체.
  - ncs: NCS 직무 분류 코드 앞자리 2·4·6자리 (예: 20 정보통신, 0203 재무·회계). 관심 직무 맞춤 추천에 쓴다.

- 배포(Vercel): 저장소 맨 위 api/ 폴더의 이 파일이 그대로 /api/work24 서버 함수가 된다.
  키는 Vercel 프로젝트 Settings → Environment Variables 에 넣는다 (README 'API 연결' 참고).
- 미리보기(backend/server.py): 같은 handle() 을 불러 쓰고, 키는 저장소 맨 위 .env 파일에서 읽는다.
- 키가 없어 이 함수가 503 을 돌려주면 화면은 미리 받아 둔 frontend/data/work24.json 을 쓴다 (backend/build_work24.py).
- 고용24 키는 하루 1,000번까지 부를 수 있다. 고용센터 프로그램은 한 번에 고용24 를 PROGRAM_DAYS(14)번 부르므로
  12시간, 훈련과정(한 번에 1번)은 3시간(자정을 넘기지 않게) 캐시한다. 프로그램 열쇠는 전국 + 청 7곳 = 8가지라 하루 약 8×14×2 = 224번,
  훈련과정은 지역·검색어마다 1번씩 더 든다. 키를 넣은 뒤에는 고용24 마이페이지에서 사용량을 가끔 확인할 것.
"""
import json
import os
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen

BASE = "https://www.work24.go.kr/cm/openApi/call/"
KEY_PROGRAM = "WORK24_PROGRAM_KEY"    # 구직자취업역량 강화프로그램
KEY_TRAINING = "WORK24_TRAINING_KEY"  # 국민내일배움카드 훈련과정
KST = timezone(timedelta(hours=9))
PROGRAM_DAYS = 14
TRAINING_DAYS = 60
TRAINING_PAGE = 30
CACHE_SECONDS = 3 * 3600            # 훈련과정
PROGRAM_CACHE_SECONDS = 12 * 3600   # 고용센터 프로그램 (한 번에 14번 부르므로 더 길게)

# 고용센터 관할 지방고용노동청 코드 (고용24 '고용지청/센터코드' 표, data/work24_centers.json). 수원고용센터는 경기청(18000)
OFFICES = ("12010", "13000", "14010", "15000", "16000", "17000", "18000")
# 대학생 대상이 아닌 프로그램은 뺀다. '기타(인별)'은 개인 상담 일정이라 대상 칸에 사람 이름이 들어 있다
SKIP_WORDS = ("기타(인별)", "신중년", "중장년", "중고령", "고령", "시니어", "5060", "40대", "40세이상", "40세 이상",
              "55세", "100세", "백세", "노후", "인생 2막", "인생2막")
# 나이 표기는 낱말로 다 적을 수 없어 따로 본다: '만50세이상', '60세 이후', '50대', '50+', '은퇴 설계' ('퇴직'은 퇴직연금 특강까지 지워서 넣지 않는다)
SKIP_AGE = re.compile(r"(?:4[5-9]|[5-9]\d)\s*세\s*(?:이상|이후)|[5-9]0\s*대|50\s*\+|50플러스|은퇴")


class Work24Error(Exception):
    """고용24 가 오류를 돌려줬거나 키가 없을 때. 메시지는 화면에 그대로 보여도 되는 내용만 담는다."""


def _call(path, params, key_name):
    key = os.environ.get(key_name, "").strip()
    if not key:
        raise Work24Error(f"인증키가 설정되지 않았습니다 ({key_name})")
    url = BASE + path + "?" + urlencode({"authKey": key, **params})
    for attempt in range(2):  # 고용24 가 가끔 늦게 답하므로 한 번 더 시도한다
        try:
            with urlopen(Request(url, headers={"User-Agent": "sunbae-eodiga/1.0"}), timeout=8) as r:
                text = r.read().decode("utf-8")
            break
        except Exception as e:  # 주소에 키가 들어 있으므로 예외 내용을 그대로 내보내지 않는다
            if attempt:
                raise Work24Error(f"고용24 에 연결하지 못했습니다 ({type(e).__name__})") from None
    if text.lstrip().startswith("<"):
        root = ET.fromstring(text)
        err = (root.findtext("error") or root.findtext("message") or "").strip()
        if err.startswith("정보가 존재하지 않습니다"):  # 결과 0건 (예: 주말). 오류가 아니다
            return ET.Element("empty")
        if err:  # 키가 틀리면 <GO24><error>신청하신 OpenApi 서비스가 존재하지 않습니다</error>
            raise Work24Error("고용24 오류: " + err)
        return root
    d = json.loads(text)
    if isinstance(d, dict) and d.get("error"):   # JSON 으로 온 오류 (훈련과정은 JSON). 예전에는 '0건'으로 보고 캐시·저장했다
        err = str(d["error"]).strip()
        if err.startswith("정보가 존재하지 않습니다"):
            return {}
        raise Work24Error("고용24 오류: " + err)
    return d


def _ymd(s):
    s = (s or "").strip().replace("-", "")
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}" if len(s) == 8 and s.isdigit() else ""


def programs(top="", n_days=PROGRAM_DAYS):
    top = top if top in OFFICES else ""
    today = datetime.now(KST).date()
    days = [today + timedelta(days=d) for d in range(n_days)]

    def one_day(day):  # pgmStdt 는 '그날 시작하는 과정' 만 돌려주므로 하루씩 부른다
        p = {"returnType": "XML", "startPage": 1, "display": 100, "pgmStdt": day.strftime("%Y%m%d")}
        if top:
            p["topOrgCd"] = top
        return _call("wk/callOpenApiSvcInfo217L01.do", p, KEY_PROGRAM).findall("empPgmSchdInvite")

    with ThreadPoolExecutor(min(len(days), 7)) as ex:
        rows = [e for part in ex.map(one_day, days) for e in part]

    items = []
    for e in rows:
        f = {k: (e.findtext(k) or "").strip() for k in
             ("orgNm", "pgmNm", "pgmSubNm", "pgmTarget", "pgmStdt", "pgmEndt", "openTimeClcd", "openTime", "operationTime", "openPlcCont")}
        text = " ".join((f["pgmNm"], f["pgmSubNm"], f["pgmTarget"]))
        if any(w in text for w in SKIP_WORDS) or SKIP_AGE.search(text):
            continue
        pm = f["openTimeClcd"] == "2"
        hh, _, mm = f["openTime"].partition(":")
        mm = mm[:2]   # '10:00:00' 처럼 초가 붙어 와도 시:분만
        hour = int(hh) if hh.isdigit() else 0
        hour24 = hour % 12 + (12 if pm else 0)
        items.append({
            "start": _ymd(f["pgmStdt"]), "end": _ymd(f["pgmEndt"]),
            "time": f"{'오후' if pm else '오전'} {hour}:{mm}" if mm else "",
            "startAt": f"{_ymd(f['pgmStdt'])}T{hour24:02d}:{mm}" if mm and _ymd(f["pgmStdt"]) else "",  # 한국 시간
            "hours": f["operationTime"] + "시간" if f["operationTime"].isdigit() else "",
            "category": f["pgmNm"],
            # 과정명 칸에 관리 번호('2026122301')만 들어온 경우는 프로그램 종류 이름을 제목으로 쓴다
            "title": f["pgmNm"] if not f["pgmSubNm"] or re.fullmatch(r"[\d\s_\-]+", f["pgmSubNm"]) else f["pgmSubNm"],
            "center": f["orgNm"], "place": f["openPlcCont"], "target": f["pgmTarget"],
            "youth": "청년" in text,
            "_sort": (f["pgmStdt"], hour24, mm),
        })
    items.sort(key=lambda x: x.pop("_sort"))
    return {"top": top, "from": str(days[0]), "to": str(days[-1]), "items": items}


def training(area1="", area2="", q="", page_size=TRAINING_PAGE, pages=1, ncs="", start_day=1, end_day=TRAINING_DAYS):
    """start_day~end_day: 오늘부터 며칠 뒤 사이에 시작하는 과정 (기본: 내일 ~ 두 달 뒤). 시작일이 가까운 순."""
    a1 = area1 if len(area1) == 2 and area1.isdigit() else ""
    a2 = area2 if a1 and len(area2) == 5 and area2.isdigit() and area2.startswith(a1) else ""
    ncs = ncs if ncs.isdigit() and len(ncs) in (2, 4, 6) else ""
    q = q.strip()[:30]
    today = datetime.now(KST).date()
    p = {"returnType": "JSON", "outType": "1", "pageNum": 1, "pageSize": page_size,
         "srchTraStDt": (today + timedelta(days=start_day)).strftime("%Y%m%d"),  # 오늘 시작한 과정은 신청이 끝났으므로 내일부터
         "srchTraEndDt": (today + timedelta(days=end_day)).strftime("%Y%m%d"),   # 두 달 안에 시작하는 과정만
         "sort": "ASC", "sortCol": "2"}
    if a1:
        p["srchTraArea1"] = a1
    if a2:
        p["srchTraArea2"] = a2
    if q:
        p["srchTraProcessNm"] = q
    for n, size in enumerate((2, 4, 6), 1):  # 고용24 는 앞자리를 단계별로 받는다: srchNcs1=02, srchNcs2=0203, srchNcs3=020302
        if len(ncs) >= size:
            p[f"srchNcs{n}"] = ncs[:size]
    rows, total = [], "0"
    for page in range(1, pages + 1):
        p["pageNum"] = page
        d = _call("hr/callOpenApiSvcInfo310L01.do", p, KEY_TRAINING)
        if not isinstance(d, dict):  # 결과 0건이면 JSON 대신 XML 안내가 온다
            d = {}
        part = d.get("srchList") or []
        if isinstance(part, dict):  # 결과가 1건이면 목록이 아니라 하나로 올 수 있다
            part = [part]
        rows += part
        total = str(d.get("scn_cnt") or total)
        if len(part) < page_size:
            break
    items = []
    for r in rows:
        g = lambda k: str(r.get(k) or "").strip()
        try:
            score = float(g("stdgScor"))
        except ValueError:
            score = 0
        link = g("titleLink")
        items.append({
            "title": g("title"), "institution": g("subTitle"), "address": g("address"),
            "url": link if link.startswith("https://www.work24.go.kr/") else "",
            "start": _ymd(g("traStartDate")), "end": _ymd(g("traEndDate")), "areaCd": g("trngAreaCd"), "ncs": g("ncsCd"),
            "type": g("trainTarget"), "score": score if score > 0 else None,
            "capacity": int(g("yardMan")) if g("yardMan").isdigit() else None,
        })
    return {"area1": a1, "area2": a2, "q": q, "ncs": ncs, "total": int(total) if total.isdigit() else len(items), "items": items}


def _to_midnight():
    """지금부터 오늘(한국 시간) 자정까지 남은 초."""
    now = datetime.now(KST)
    return 86400 - (now.hour * 3600 + now.minute * 60 + now.second)


ALLOWED = {"programs": {"kind", "top"}, "training": {"kind", "area1", "area2", "q", "ncs"}}


def normalize(query):
    """요청 파라미터 → ((kind, 인자들), None) 또는 (None, 오류 문구).
    모르는 이름·틀린 값은 받지 않는다: 주소가 조금만 달라도(&_=1, top=x1 …) Vercel·미리보기 서버 캐시를 비켜 가
    고용24 를 다시 부르게 되어 하루 사용량(1,000회)을 금방 쓴다. 미리보기 서버(backend/server.py)는 이 결과를 캐시 열쇠로 쓴다."""
    kind = (query.get("kind") or [""])[0]
    if kind not in ALLOWED:
        return None, "kind 는 programs 또는 training 이어야 합니다"
    if set(query) - ALLOWED[kind] or any(len(v) != 1 for v in query.values()):
        return None, "알 수 없거나 두 번 들어간 파라미터가 있습니다 (programs: top / training: area1, area2, q, ncs)"
    a = {k: v[0] for k, v in query.items() if k != "kind"}
    if any(v != v.strip() for v in a.values()):   # 공백만 다른 주소로 캐시를 비켜 가지 못하게 (화면은 앞뒤 공백을 지워 보낸다)
        return None, "값 앞뒤에 공백을 넣을 수 없습니다"
    if kind == "programs":
        top = a.get("top", "")
        if top and top not in OFFICES:
            return None, "top 은 지방고용노동청 코드여야 합니다"
        return ("programs", top), None
    a1, a2, q, ncs = (a.get(k, "") for k in ("area1", "area2", "q", "ncs"))
    digits = lambda s: s.isascii() and s.isdigit()   # isdigit 만으로는 전각 숫자(１２)·위첨자(²)도 통과한다
    if ((a1 and not (len(a1) == 2 and digits(a1))) or (a2 and not (a1 and len(a2) == 5 and digits(a2) and a2.startswith(a1)))
            or (ncs and not (digits(ncs) and len(ncs) in (2, 4, 6))) or len(q) > 30):
        return None, "area1(시·도 2자리)·area2(시·군·구 5자리)·ncs(2·4·6자리) 코드나 검색어(30자 이하)가 올바르지 않습니다"
    return ("training", a1, a2, q, ncs), None


def handle(query):
    """query: parse_qs(…, keep_blank_values=True) 결과. (HTTP 상태, 돌려줄 dict, 캐시 초) 를 돌려준다."""
    norm, err = normalize(query)
    if err:
        return 400, {"error": err}, 0
    try:
        if norm[0] == "programs":
            return 200, programs(norm[1]), PROGRAM_CACHE_SECONDS
        # 훈련과정은 '내일부터 시작' 목록이라 날짜가 바뀌면 틀린 목록이 된다 → 캐시가 자정을 넘지 않게 한다
        return 200, training(*norm[1:4], ncs=norm[4]), max(60, min(CACHE_SECONDS, _to_midnight()))
    except Work24Error as e:
        return 503, {"error": str(e)}, 0
    except Exception as e:
        return 502, {"error": f"고용24 응답을 읽지 못했습니다 ({type(e).__name__})"}, 0


class handler(BaseHTTPRequestHandler):  # Vercel 이 찾는 이름 (소문자 handler)
    def do_GET(self):
        query = parse_qs(urlparse(self.path).query, keep_blank_values=True)
        if self.headers.get("Authorization") is not None:   # 이 헤더가 있으면(빈 값이어도) Vercel 이 캐시를 건너뛰어 요청마다 고용24 를 부르게 된다
            status, body, max_age = 400, {"error": "Authorization 헤더는 받지 않습니다"}, 0
        else:
            status, body, max_age = handle(query)
        swr = 86400 if query.get("kind") == ["programs"] else 0   # 묵은 응답을 먼저 주는 것은 프로그램만 (훈련과정은 하루 묵으면 틀린 목록)
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", f"public, s-maxage={max_age}, stale-while-revalidate={swr}" if status == 200 else "no-store")
        self.end_headers()
        self.wfile.write(data)
