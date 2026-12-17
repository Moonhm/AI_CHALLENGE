"""수원대학교 홈페이지의 학과 소개를 받아 '학과 소개' 화면(#about)용 frontend/data/dept_intro.json 을 만든다.

    python3 backend/build_dept_intro.py

- 어느 학과가 어느 페이지인지는 data/dept_pages.json (학과 이름 → menuno 목록). 첫 페이지의 소개를 받고, 나머지는 이름만 받아 링크로 단다.
- 페이지는 '.college_inner' 칸마다 제목(.title)과 내용(.cont)이 있다 (전공소개, 졸업 후 진로, 관련자격 및 시험 …).
  아래 KEEP 에 있는 제목만 가져오고, 홍보영상은 유튜브 영상 번호만, 연락처는 위치·대표전화만 가져온다
  (학부장 이름·이메일, 교수 목록은 가져오지 않는다).
- 학교 서버에 부담을 주지 않도록 한 페이지씩 0.7초 간격으로 연다 (약 70쪽, 1분 정도).
- 학교가 소개를 고치면 다시 실행하고 frontend/data/dept_intro.json 을 커밋·푸시한다.
"""
import html as htmllib
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
from build_data import DEPT_MERGE, DEPT_RENAME  # noqa: E402  화면에 보이는 학과 이름으로 맞춘다 (합친 학과는 빠짐)

PAGES = os.path.join(ROOT, "data", "dept_pages.json")
STATS = os.path.join(ROOT, "data", "school_stats.json")
OUT = os.path.join(ROOT, "frontend", "data", "dept_intro.json")
BASE = "https://www.suwon.ac.kr/index.html?menuno="
KST = timezone(timedelta(hours=9))

# 가져올 칸 제목 → 화면에 쓸 이름 (학교 페이지마다 '학부 소개', '학과 소개' 처럼 조금씩 다르다)
KEEP = {
    "전공소개": "소개", "학부 소개": "소개", "학부소개": "소개", "학과 소개": "소개",
    "전공의 미래": "전공의 미래", "전공의 자랑거리": "자랑거리",
    "특별프로그램": "특별 프로그램", "특별 프로그램": "특별 프로그램", "동아리": "동아리",
    "졸업 후 진로": "졸업 후 진로", "관련자격 및 시험": "관련 자격·시험", "해외교류 현황": "해외 교류",
}


def fetch(menuno):
    with urlopen(Request(BASE + menuno, headers={"User-Agent": "sunbae-eodiga/1.0"}), timeout=20) as r:
        return r.read().decode("utf-8", "replace")


def text(s):
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[a-zA-Z/][^>]*$", "", s)   # 끝에 닫히지 않은 태그 조각이 있으면 버린다 ('<그린카 …>' 같은 본문 꺾쇠는 그대로)
    s = htmllib.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"[ \t ]+", " ", s).strip()


def blocks(cont):
    """칸 내용 → 문단 목록과 항목(li) 목록"""
    # 목록 안에 목록이 있을 수 있어 <li> 마다 '다음 </li> 나 안쪽 목록이 시작·끝나는 곳'까지만 그 항목의 글로 본다
    items = [t for t in (re.sub(r"\s+", " ", text(re.split(r"</li>|</?(?:ul|ol)\b", li, maxsplit=1)[0]))
                         for li in re.split(r"<li\b[^>]*>", cont)[1:]) if t]
    rest = cont
    while True:   # 안쪽 목록부터 지운다 (바깥 목록의 남은 글이 문단으로 새지 않게)
        new = re.sub(r"<(ul|ol)\b[^>]*>(?:(?!<(?:ul|ol)\b).)*?</\1>", " ", rest, flags=re.S)
        if new == rest:
            break
        rest = new
    paras = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n|</p>", text(re.sub(r"</p>", "\n\n", rest)))]
    return [p for p in paras if p], items


def parse(page):
    t = re.sub(r"<!--.*?-->|<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    crumbs = [c.strip() for c in re.search(r"<title>(.*?)</title>", t, re.S).group(1).split(">")]
    name = crumbs[-2] if crumbs[-1] == "학과소개" and len(crumbs) > 1 else crumbs[-1]
    out = {"name": name, "location": "", "tel": "", "videos": [], "sections": []}
    # 본문 끝 = '본문 상단으로' 버튼 <a href="#" id="conttop">. 여기서 자르지 않으면 마지막 칸에 아래 만족도 조사·바닥글이 섞인다.
    # 버튼 태그가 시작하는 '<' 앞에서 자른다 (id 에서 자르면 '<a href="#"' 가 마지막 칸 글에 남는다)
    end = t.rfind("<", 0, t.find('id="conttop"')) if 'id="conttop"' in t else -1
    for inner in re.split(r'<div class="college_inner[^"]*">', t[:end] if end > 0 else t)[1:]:
        m = re.search(r'<div class="title">(.*?)</div>', inner, re.S)
        if not m:
            continue
        title = re.sub(r"\s+", " ", text(m.group(1)))
        if title in ("학과소개", "학부장소개"):   # 연락처 칸: 위치·전화만 (이름·이메일은 가져오지 않는다)
            for cls, li in re.findall(r'<li class="(\w+)">(.*?)</li>', inner, re.S):
                k, _, v = text(li).partition(":")
                v = v.strip()
                if cls == "location" and v and not out["location"]:
                    out["location"] = v
                elif cls == "tel" and v and "FAX" not in k.upper() and not out["tel"]:
                    out["tel"] = v
        elif title == "홍보영상":
            out["videos"] += [v for v in re.findall(r"(?:youtube(?:-nocookie)?\.com/(?:embed/|watch\?v=)|youtu\.be/)(?!videoseries)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])", inner) if v not in out["videos"]]
        elif title in KEEP:
            c = re.search(r'<div class="cont">(.*)', inner, re.S)
            paras, items = blocks(c.group(1)) if c else ([], [])
            if paras or items:
                out["sections"].append({"title": KEEP[title], "paras": paras, "items": items})
    return out


def main():
    with open(PAGES, encoding="utf-8") as f:
        pages = json.load(f)["pages"]
    with open(STATS, encoding="utf-8") as f:
        known = {DEPT_RENAME.get(d["dept"], d["dept"]) for d in json.load(f)["depts"]} - set(DEPT_MERGE)
    for n in sorted(set(pages) - known):
        print(f"경고: dept_pages.json 의 '{n}' 은 school_stats.json 에 없는 학과 이름입니다 (화면에 안 나옴)")
    for n in sorted(known - set(pages)):
        print(f"경고: '{n}' 학과가 dept_pages.json 에 없습니다 ('소개 페이지 없음'으로 표시)")

    old, old_updated = {}, None   # 이번에 받지 못한 학과는 예전 파일의 소개를 그대로 쓴다 (빠지면 화면이 '소개 페이지 없음'으로 잘못 안내)
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            old_body = json.load(f)
        old, old_updated = old_body.get("items", {}), old_body.get("updated")
    items, failed, n = {}, [], 0
    for dept, nums in pages.items():
        if not nums:
            continue
        try:
            main_page = parse(fetch(nums[0])); n += 1
            time.sleep(0.7)
            more = []
            for x in nums[1:]:
                more.append({"menuno": x, "name": parse(fetch(x))["name"]}); n += 1
                time.sleep(0.7)
        except Exception as e:   # 한 학과가 안 되어도 나머지는 만든다
            failed.append(f"{dept} ({type(e).__name__}{', 예전 소개 유지' if dept in old else ''})")
            if dept in old:
                items[dept] = old[dept]
            continue
        if not any(s["title"] == "소개" for s in main_page["sections"]):
            if any(s["title"] == "소개" for s in old.get(dept, {}).get("sections", [])):   # 200 이지만 본문이 없는 화면: 받아 둔 소개를 지우지 않는다
                failed.append(f"{dept} (소개 칸 없음, 예전 소개 유지)")
                items[dept] = old[dept]
                continue
            print(f"경고: {dept} (menuno={nums[0]}) 페이지에서 소개 글을 찾지 못했습니다")
        items[dept] = {"menuno": nums[0], **main_page, "more": more}
        print(f"  {dept} → {main_page['name']} (칸 {len(main_page['sections'])}개, 영상 {len(main_page['videos'])}개)", flush=True)
    if not items:
        sys.exit("실패: 학과 소개를 하나도 받지 못했습니다 (기존 파일은 그대로 둠)")
    if n == 0:
        sys.exit("실패: 새로 받은 페이지가 없습니다 (기존 파일은 그대로 둠)")
    # 화면에 '○월 ○일 기준'으로 나오는 날짜. 예전 소개가 섞였으면 새 날짜로 바꾸지 않는다
    updated = old_updated if failed and old_updated else datetime.now(KST).strftime("%Y-%m-%dT%H:%M")
    body = {"updated": updated, "source": "https://www.suwon.ac.kr/index.html?menuno=670", "items": items}
    with open(OUT + ".tmp", "w", encoding="utf-8") as f:   # 임시 파일에 쓴 뒤 바꿔치기 (쓰는 도중 끊겨도 잘린 파일이 되지 않게)
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(OUT + ".tmp", OUT)
    print(f"{'일부 실패' if failed else '완료'}: {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024}KB) 학과 {len(items)}개 · 페이지 {n}쪽 · {body['updated']} 기준")
    if failed:
        print("실패한 학과 (다시 실행하면 다시 시도):", ", ".join(failed))
        sys.exit(1)


if __name__ == "__main__":
    main()
