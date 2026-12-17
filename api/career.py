"""수원대 진로취업 포털(career.suwon.ac.kr) '채용정보 > 학교제공채용정보' 중계 서버 함수.

  /api/career                 마감 전 채용공고 목록 (최근 등록 순)
  /api/career?kind=programs   지금 신청할 수 있는 교내 진로취업 비교과 프로그램 ('프로그램 > 진로취업 비교과프로그램')

학교 포털에는 Open API 가 없어서, 로그인 없이 열리는 공개 화면을 읽어 필요한 칸만 뽑는다.
- 목록: /Recruit/RecruitSchoolList.aspx?rp=쪽번호  (20개씩, 등록일 최신순, 2017년부터의 마감된 공고도 섞여 있다)
- 상세: /Recruit/RecruitView.aspx?rcdx=공고ID     (화면의 공고 링크도 이 주소. 공고ID 는 받을 때마다 달라지지만 모두 열린다)
  학교가 올리는 공고는 거의 모두 같은 양식(기업정보 표 + 채용정보 표)이라, 표에서 직무·수행업무·급여·근무지,
  업종·기업형태·소재지를 읽는다.

⚠ 상세 화면은 열 때마다 학교 포털의 공고 조회수가 1 오르고, 동시에 여러 개를 열면 학교 서버가 열람 기록 저장 오류를 낸다.
  그래서 이 서버 함수(실시간)는 목록만 읽고, 상세는 backend/build_career.py 가 공고마다 한 번만, 하나씩 천천히 읽어
  frontend/data/career.json 에 쌓아 둔다. 화면(app.js)이 둘을 공고 열쇠(key)로 합친다.
  새로 올라온 공고는 build_career.py 를 다시 돌리기 전까지 목록 정보(회사·제목·마감일·규모)만 보인다.
- 학교 서버가 느려 목록 한 쪽에 3~4초 걸린다. 쪽들을 동시에 받고, 응답은 Vercel 이 3시간 캐시한다
  (캐시가 지나도 새로 받는 동안은 직전 응답을 보여준다).
- 이 함수가 실패하면 화면은 career.json 만으로 보여준다.
- 비교과 프로그램: /Career/CareerTask/ProgramList.aspx?_category=procurr 목록 첫 쪽에 '진행중'(신청 가능)이 먼저 나온다.
  필요한 칸(제목·부서·대상자·역량·신청/참여 기간)이 목록에 다 있어 상세는 열지 않는다. 미리 받은 자료는 career_programs.json.
- 학교 화면 구조가 바뀌면 parse_list / parse_detail 을 고친다. python3 backend/build_career.py 로 바로 시험해 볼 수 있다.
"""
import gzip
import html as htmllib
import json
import re
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, urlopen

SITE = "https://career.suwon.ac.kr"
LIST_URL = SITE + "/Recruit/RecruitSchoolList.aspx"
VIEW_URL = SITE + "/Recruit/RecruitView.aspx?rcdx="
PROGRAM_LIST_URL = SITE + "/Career/CareerTask/ProgramList.aspx?_category=procurr"
PROGRAM_VIEW_URL = SITE + "/community/Program/programView.aspx?pgdx="
KST = timezone(timedelta(hours=9))
FIRST_PAGES = 8        # 먼저 동시에 받는 쪽 수 (평소 두 달 남짓)
MAX_PAGES = 16         # 공고가 몰리는 철에는 더 받되 여기까지
RECENT_DAYS = 75       # 마감일이 '채용시까지·상시채용' 인 공고는 이 기간 안에 올라온 것만 (오래된 것은 사실상 끝난 경우가 많다)
TEXT_LEN = 800         # 직무 내용은 검색·관심 직무 맞추기에만 쓰므로 앞부분만
# 학교 공고 원문의 오타 → 고친 글자 (_text 가 고친다). 드문 한글은 도현체에 모양이 없어 화면에서 눈에 띈다
TYPOS = {"기횎": "기획", "게싷 본": "게시해 본"}
COLUMNS = ("등록일", "기업명", "제목", "마감일")   # 채용 목록 표에서 꼭 있어야 하는 칸 (머리글 이름). '조회수'는 있으면 읽는다
CACHE_SECONDS = 3 * 3600
MEMO_SECONDS = 600     # 같은 서버 인스턴스가 이 시간 안에 또 불리면 학교 서버를 다시 읽지 않는다 (Vercel 캐시를 비켜 온 요청 대비)
SIDO = {"서울": "서울", "서울시": "서울", "서울특별시": "서울", "경기": "경기", "경기도": "경기", "인천": "인천", "인천시": "인천",
        "인천광역시": "인천", "부산": "부산", "부산광역시": "부산", "대구": "대구", "대구광역시": "대구", "광주": "광주",
        "광주광역시": "광주", "대전": "대전", "대전광역시": "대전", "울산": "울산", "울산광역시": "울산", "세종": "세종",
        "세종시": "세종", "세종특별자치시": "세종", "강원": "강원", "강원도": "강원", "강원특별자치도": "강원", "충북": "충북",
        "충청북도": "충북", "충남": "충남", "충청남도": "충남", "전북": "전북", "전라북도": "전북", "전북특별자치도": "전북",
        "전남": "전남", "전라남도": "전남", "경북": "경북", "경상북도": "경북", "경남": "경남", "경상남도": "경남",
        "제주": "제주", "제주도": "제주", "제주특별자치도": "제주"}


class CareerError(Exception):
    """학교 포털에 연결하지 못했거나 화면을 읽지 못했을 때. 메시지는 화면에 그대로 보여도 되는 내용만 담는다."""


def _get(url, timeout=20):
    for attempt in range(2):  # 학교 서버가 가끔 늦게 답하므로 한 번 더 시도한다
        try:
            req = Request(url, headers={"User-Agent": "sunbae-eodiga/1.0", "Accept-Encoding": "gzip"})   # 목록 한 쪽 108KB → 압축하면 23KB
            with urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    data = gzip.decompress(data)
                return data.decode("utf-8", "replace")
        except Exception as e:
            if attempt:
                raise CareerError(f"수원대 진로취업 포털에 연결하지 못했습니다 ({type(e).__name__})") from None


def _text(s):
    """HTML 조각 → 글자. 공고 본문은 워드에서 붙여 넣어 글자가 <span> 여러 개로 쪼개져 있으므로
    줄 단위 태그(p, td, br …)만 띄어 쓰고 나머지 태그는 그냥 지운다 (예: <span>㈜</span><span>텔레칩스</span> → ㈜텔레칩스)."""
    s = re.sub(r"<(script|style)\b.*?</\1>|<!--.*?-->", " ", s, flags=re.S | re.I)
    s = re.sub(r"<(?:br|/?(?:p|div|td|th|tr|li|table|h\d))\b[^>]*>", " ", s, flags=re.I)
    s = htmllib.unescape(re.sub(r"<[^>]+>", "", s)).replace("\xa0", " ")
    s = re.sub(r"\s+", " ", s).strip()
    for wrong, right in TYPOS.items():
        s = s.replace(wrong, right)
    return s


def _key(s):
    return re.sub(r"\s+", "", s)


def _deadline(s):
    """목록의 마감 칸: '26-12-25' → ('2026-12-25', ''), '채용시까지' → ('', '채용시까지')."""
    m = re.fullmatch(r"(\d\d)-(\d\d)-(\d\d)", s.strip())
    return (f"20{m[1]}-{m[2]}-{m[3]}", "") if m else ("", s.strip())


def _area(addr):
    """주소 글에서 '시·도 시·군·구' 만: '경기도 성남시 분당구 …' → '경기 성남시'. 못 찾으면 ''."""
    words = re.findall(r"[^\s,()·:/]+", addr or "")
    for i, w in enumerate(words):
        if w in SIDO:
            nxt = words[i + 1] if i + 1 < len(words) else ""
            return SIDO[w] + (" " + nxt if re.fullmatch(r"\S+[시군구]", nxt) else "")
    return ""


def parse_list(page):
    """목록 화면 한 쪽 → 공고 목록. 표(목록형)에서 기본 칸을, 카드(카드형)에서 기업 규모·지역을 읽는다."""
    start = page.find("<tbody")
    if start < 0:
        raise CareerError("채용 목록 화면을 읽지 못했습니다 (화면 구조가 바뀌었을 수 있음)")
    body = page[start:page.find("</tbody>", start)]
    # 칸 순서는 머리글 이름으로 찾는다 (2026-12 학교가 기업명과 제목 사이에 '채용직무' 칸을 넣어 칸이 밀린 적이 있다)
    head = page[page.rfind("<thead", 0, start):start]
    names = [_key(_text(h)) for h in re.findall(r"<th\b[^>]*>(.*?)</th>", head, re.S)]
    col = {k: names.index(k) for k in COLUMNS if k in names}
    if len(col) < len(COLUMNS):
        raise CareerError(f"채용 목록의 칸 이름이 바뀌었습니다 (지금 칸: {', '.join(names) or '없음'})")
    today = datetime.now(KST).strftime("%Y-%m-%d")
    cards = {}
    for m in re.finditer(r"onclick=\"detailView\('([^']+)'\)\"(.*?)recruitScrap", page, re.S):
        cards[m[1]] = {k: _text(v) for k, v in re.findall(r"<span class=\"text-muted\">(규모|지역)<b>(.*?)</b>", m[2], re.S)}
    items = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", body, re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        rid = re.search(r"detailView\('([^']+)'\)", tr)
        if len(tds) < len(names) or not rid:
            continue
        td = {k: tds[i] for k, i in col.items()}
        deadline, note = _deadline(_text(td["마감일"]))
        views = _text(tds[names.index("조회수")]) if "조회수" in names else ""
        posted = _text(td["등록일"])
        card = cards.get(rid[1], {})
        items.append({
            "id": rid[1],
            "posted": today if posted.upper() == "TODAY" else posted,   # 오늘 올라온 공고는 날짜 대신 'TODAY' 표시. 날짜로 바꿔야 내일도 같은 열쇠가 된다
            "company": _text(td["기업명"]),
            "title": _text(re.sub(r"<span class=\"badge.*?</span>", "", td["제목"], flags=re.S)),
            "recommend": "추천</span>" in td["제목"],   # 목록 제목 옆 빨간 '추천' 표시 = 학교 추천채용
            "deadline": deadline, "deadlineNote": note,
            "views": int(views) if views.isdigit() else None,
            "size": card.get("규모", ""), "area": card.get("지역", ""),
        })
    return items


def parse_detail(page):
    """상세 화면 → 근무형태, 마감 시각, 공고 본문 표의 직무 목록·업종·기업형태·소재지."""
    span = lambda name: _text((re.search(rf'<span Name="{name}" id="{name}">(.*?)</span>', page, re.S) or [None, ""])[1])
    out = {"workType": span("WorkType"), "edate": span("Edate"), "jobs": [], "info": {}}
    start = page.find('id="ALLTEXT"')
    if start < 0:
        return out
    end = page.find("첨부파일", start)
    body = page[start:end if end > 0 else start + 300000]
    rows = [[_text(c) for c in re.findall(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", tr, re.S | re.I)]
            for tr in re.findall(r"<tr\b[^>]*>(.*?)</tr>", body, re.S | re.I)]
    header, collecting = None, False
    for r in rows:
        keys = [_key(c) for c in r]
        if header is None and "직무" in keys and "수행업무" in keys:   # 채용정보 표 머리: 직무 | 수행업무 | 응시자격 및 우대사항 | 급여 | 근무지
            header, collecting = keys[keys.index("직무"):], True
            continue
        if collecting and len(r) >= len(header) and any(r[-len(header):]):   # 머리 바로 아래 줄들이 직무 하나씩 (왼쪽 세로 제목 칸은 건너뜀)
            out["jobs"].append(dict(zip(header, r[-len(header):])))
            continue
        collecting = False
        for i, k in enumerate(keys[:-1]):
            if k in ("업종(산업)", "기업형태/상장", "소재지", "고용형태") and k not in out["info"]:
                out["info"][k] = r[i + 1]
    if not out["jobs"]:   # 양식이 다른 공고: 본문 앞부분을 검색용으로만
        out["text"] = _text(body[body.find(">") + 1:])[:TEXT_LEN]
    return out


DETAIL_KEYS = ("jobs", "moreJobs", "industry", "size", "area", "workType", "pay", "deadlineNote", "text")


def detail_fields(x, d):
    """목록 정보 x + 상세 화면에서 읽은 d → 상세에서 나온 칸만 (DETAIL_KEYS). 화면이 목록 정보 위에 덮어쓴다."""
    info, jobs = d.get("info", {}), d.get("jobs", [])
    names = [j.get("직무", "") for j in jobs if j.get("직무", "").strip("- ")]
    pay = next((j.get("급여", "") for j in jobs if re.search(r"\d", j.get("급여", ""))), "")
    text = " ".join(" ".join((j.get("직무", ""), j.get("수행업무", ""), j.get("응시자격및우대사항", ""))) for j in jobs)
    note = x["deadlineNote"]
    if d.get("edate") and x["deadline"] and d["edate"].startswith(x["deadline"]):
        t = re.fullmatch(r"(\d+)시 ?(\d+)분", d["edate"][len(x["deadline"]):].strip())
        note = f"{int(t[1]):02d}:{int(t[2]):02d}" if t else ""   # '12시 00분' → '12:00', '9시 5분' → '09:05' ('정시' 등은 뺀다)
    return {
        "jobs": names[:3], "moreJobs": max(0, len(names) - 3),
        "industry": info.get("업종(산업)", "").strip("- "),
        "size": info.get("기업형태/상장", "").strip("- ") or x["size"],   # 목록 카드의 규모보다 공고 본문 값이 정확하다
        "area": next(filter(None, [_area(j.get("근무지")) for j in jobs] + [_area(info.get("소재지")), x["area"]]), ""),
        "workType": d.get("workType", "").replace(",", "·"),
        "pay": pay if len(pay) <= 40 else "",
        "deadlineNote": note,
        "text": text.strip()[:TEXT_LEN] if jobs else d.get("text", ""),   # 직무·수행업무·응시자격 (검색·관심 직무 맞추기용)
    }


def postings(today=None, first_pages=FIRST_PAGES, max_pages=MAX_PAGES):
    """마감 전 공고 목록 (목록 화면만 읽는다. 상세는 add_details)."""
    today = today or datetime.now(KST).date()
    recent = str(today - timedelta(days=RECENT_DAYS))
    def page(p):   # 학교 서버가 가끔 (동시에 여럿이 열면) 목록 대신 짧은 오류 화면을 준다. 잠깐 쉬었다 다시 받는다
        for attempt in range(3):
            html = _get(f"{LIST_URL}?rp={p}", timeout=10)   # 한 쪽에 보통 3~4초. 포털이 답하지 않을 때 화면의 30초 제한 안에 실패를 알리도록 짧게
            if "<tbody" in html or attempt == 2:
                return parse_list(html)
            time.sleep(1 + attempt)

    with ThreadPoolExecutor(8) as ex:
        pages = list(ex.map(page, range(1, first_pages + 1)))
        while len(pages) < max_pages and pages[-1] and pages[-1][-1]["posted"] >= recent:   # 아직 최근 공고가 이어지면 더 받는다
            pages += list(ex.map(page, range(len(pages) + 1, min(len(pages) + 4, max_pages) + 1)))
    if not any(pages):   # 표는 있는데 줄을 하나도 못 읽음 = 화면 구조가 바뀜. 빈 목록을 성공으로 캐시하지 않게 실패로 알린다
        raise CareerError("채용 목록에서 공고를 하나도 읽지 못했습니다 (화면 구조가 바뀌었을 수 있음)")
    rows = [x for p in pages for x in p]
    if sum(not x["deadline"] for x in rows) > len(rows) / 2:   # 마감일을 날짜로 못 읽으면 지난 공고까지 '상시'로 나간다 (평소 날짜 없는 공고는 0~2건)
        raise CareerError("채용 목록의 마감일 표기가 바뀌었습니다")
    # 공고 열쇠 = 등록일|회사|제목 (공고ID 는 받을 때마다 바뀌어 못 쓴다). career.json 의 상세 내용을 이 열쇠로 붙인다.
    # 받는 사이 새 공고가 올라오면 쪽이 밀려 앞 쪽의 공고가 다음 쪽에 다시 나온다 → 앞 쪽에서 이미 넣은 만큼은 건너뛴다.
    # 같은 날 같은 회사가 같은 제목으로 둘 올리면 두 번 나온다 → 두 번째는 '|2' 를 붙여 따로 센다.
    # 밀린 것인지 다른 공고인지는 마감일까지 같은지로 가린다 (열쇠가 같은 두 공고가 쪽 경계에 걸쳐도 마감일이 다르면 둘 다 남는다).
    seen, count, items = Counter(), Counter(), []
    for p in pages:
        here = Counter()
        for x in p:
            base = f'{x["posted"]}|{x["company"]}|{x["title"]}'
            sig = (base, x["deadline"], x["deadlineNote"])
            here[sig] += 1
            if here[sig] <= seen[sig]:
                continue
            seen[sig] = here[sig]
            count[base] += 1
            key = base if count[base] == 1 else f"{base}|{count[base]}"
            if x["deadline"] >= str(today) or (not x["deadline"] and x["posted"] >= recent):
                items.append({"key": key, **x, "url": VIEW_URL + x["id"]})
    return {"updated": datetime.now(KST).strftime("%Y-%m-%dT%H:%M"), "source": LIST_URL, "pages": len(pages), "items": items}


def add_details(items, known=None, delay=0.7, on_open=None):
    """공고마다 상세 칸을 붙인다. known(열쇠 → 예전에 받은 공고)에 있으면 다시 열지 않는다 (학교 조회수가 오르므로).
    새 공고만 하나씩 delay 초 간격으로 연다. (붙인 목록, 새로 연 수, 못 읽은 회사 목록) 을 돌려준다.
    on_open(지금까지의 목록): 상세를 하나 읽을 때마다 부른다 (도중에 끊겨도 읽은 상세가 남도록 그때그때 저장하는 데 쓴다)."""
    known, out, todo, opened, failed = known or {}, [], [], 0, []
    for x in items:   # 먼저 받아 둔 상세를 모두 붙인다 (도중 저장에 아직 차례가 안 온 공고의 예전 상세가 빠지지 않게)
        old = known.get(x["key"])
        if old and all(k in old for k in DETAIL_KEYS):
            d = {k: old[k] for k in DETAIL_KEYS}
            if old.get("deadline") != x["deadline"]:   # 마감일이 바뀌면 예전 마감 시각은 버린다
                d["deadlineNote"] = x["deadlineNote"]
            x = {**x, **d}
        else:
            todo.append(len(out))
        out.append(x)
    for i in todo:
        x = out[i]
        if opened:
            time.sleep(delay)
        opened += 1
        d = {}
        for attempt in range(2):   # 오류 화면(열람 기록 저장 오류 등)이면 조금 쉬었다 한 번 더
            try:
                d = parse_detail(_get(x["url"], timeout=15))
            except CareerError:
                d = {}
            if d.get("workType") or d.get("jobs"):
                break
            time.sleep(2)
        if not d.get("jobs"):
            failed.append(x["company"])
        if not d.get("workType") and not d.get("jobs"):   # 열지 못했거나 오류 화면: 다음에 다시 열도록 상세 칸을 붙이지 않는다
            continue
        out[i] = {**x, **detail_fields(x, d)}
        if on_open:
            on_open(out)
    return out, opened, failed


def parse_programs(page):
    """비교과 프로그램 목록 한 쪽 → 프로그램 목록 (상태·역량·대상자·제목·부서·신청 기간·참여 기간)."""
    items = []
    for m in re.finditer(r"<li\b[^>]*goView\('([^']+)'\)[^>]*>(.*?)</li>", page, re.S):   # 속성이 더 붙어도 읽는다
        li = m[2]
        part = lambda key: _text((re.search(rf'id="ctl\d+_{key}"[^>]*>(.*?)</div>', li, re.S) or [None, ""])[1])
        dates = lambda label: re.search(r"(\d{4}-\d\d-\d\d)\s*~\s*(\d{4}-\d\d-\d\d)", part(label)) or [None, "", ""]
        apply, period = dates("DateTime_txt"), dates("eduArea")
        items.append({
            "id": m[1], "url": PROGRAM_VIEW_URL + m[1],
            "status": _text((re.search(r'id="ctl\d+_finishDate"[^>]*>(.*?)</span>', li, re.S) or [None, ""])[1]),
            "skill": part("corecareer_txt").lstrip("#"),   # 핵심역량 (예: 지식탐구). 없을 수도 있다
            "target": re.sub(r"^대상자\s*:\s*", "", part("targeDept_txt")),
            "title": part("Title_txt"),
            "dept": re.sub(r"^부서\s*", "", part("deptrels_txt")),
            "applyFrom": apply[1], "applyTo": apply[2], "from": period[1], "to": period[2],
        })
    if not items and "programZone" not in page:
        raise CareerError("비교과 프로그램 목록 화면을 읽지 못했습니다 (화면 구조가 바뀌었을 수 있음)")
    return items


def programs(today=None, max_pages=3):
    """지금 신청할 수 있는('진행중') 비교과 프로그램. 진행중이 먼저 나오므로 마감이 나올 때까지만 쪽을 넘긴다."""
    today = str(today or datetime.now(KST).date())
    items = []
    for p in range(1, max_pages + 1):
        page = parse_programs(_get(f"{PROGRAM_LIST_URL}&rp={p}"))
        # 첫 쪽에는 마감된 것까지 늘 15개가 있다. 상태·제목을 하나도 못 읽었으면 화면 구조가 바뀐 것 (빈 목록을 성공으로 캐시하지 않게 실패로 알린다)
        if p == 1 and not any(x["status"] and x["title"] for x in page):
            raise CareerError("비교과 프로그램 목록을 읽지 못했습니다 (화면 구조가 바뀌었을 수 있음)")
        items += [x for x in page if x["status"] == "진행중" and (not x["applyTo"] or x["applyTo"] >= today)]
        if not page or any(x["status"] != "진행중" for x in page):
            break
    items.sort(key=lambda x: x["applyTo"] or "9999")
    return {"updated": datetime.now(KST).strftime("%Y-%m-%dT%H:%M"), "source": PROGRAM_LIST_URL, "items": items}


_memo = {}   # kind → (받은 시각, 응답)


def handle(query=None):
    """query: parse_qs 결과. (HTTP 상태, 돌려줄 dict, 캐시 초) 를 돌려준다."""
    query = query or {}
    kind = (query.get("kind") or [""])[0]
    if set(query) - {"kind"} or kind not in ("", "programs") or len(query.get("kind", [])) > 1:
        # 다른 값을 붙여 부르면 캐시를 건너뛰고 학교 서버를 매번 새로 읽게 되므로 받지 않는다
        return 400, {"error": "kind 는 비우거나 programs 만 쓸 수 있습니다"}, 0
    hit = _memo.get(kind)
    if hit and time.time() - hit[0] < MEMO_SECONDS:
        return 200, hit[1], CACHE_SECONDS
    try:
        body = programs() if kind == "programs" else postings()
        _memo[kind] = (time.time(), body)
        return 200, body, CACHE_SECONDS
    except CareerError as e:
        return 503, {"error": str(e)}, 0
    except Exception as e:
        return 502, {"error": f"수원대 진로취업 포털 화면을 읽지 못했습니다 ({type(e).__name__})"}, 0


class handler(BaseHTTPRequestHandler):  # Vercel 이 찾는 이름 (소문자 handler)
    def do_GET(self):
        if self.headers.get("Authorization") is not None:   # 이 헤더가 있으면(빈 값이어도) Vercel 이 캐시를 건너뛰어 요청마다 학교 서버를 읽게 된다
            status, body, max_age = 400, {"error": "Authorization 헤더는 받지 않습니다"}, 0
        else:
            status, body, max_age = handle(parse_qs(urlparse(self.path).query, keep_blank_values=True))   # ?x= 같은 빈 값도 보이게 (캐시 비켜 가기 막기)
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", f"public, s-maxage={max_age}, stale-while-revalidate=86400" if status == 200 else "no-store")
        self.end_headers()
        self.wfile.write(data)
