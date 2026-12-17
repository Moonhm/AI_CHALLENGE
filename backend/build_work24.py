"""고용24 자료를 미리 받아 frontend/data/ 에 저장한다 (인증키는 파일에 들어가지 않는다).

    python3 backend/build_work24.py

만드는 파일
- frontend/data/work24_areas.json  지역 거르기 목록 (고용24 와 같은 기준)
    · 훈련과정: 시·도 → 시·군·구. 고용24 훈련 검색 화면이 쓰는 공개 목록을 그대로 받아 온다.
    · 고용센터 프로그램: 지방고용노동청 → 고용센터. data/work24_centers.json (고용24 공식 코드표)에서 옮긴다.
- frontend/data/work24.json  미리 받아 둔 목록. 배포 사이트에 인증키 환경변수가 없을 때 화면이 대신 보여준다
  ('고용24 · 12월 8일 기준' 표시). 키가 생기면 화면이 알아서 실시간(api/work24.py)으로 바뀐다.
    · 고용센터 프로그램: 지방고용노동청 7곳 × 오늘부터 30일
    · 훈련과정: 전국·시·도마다 두 달을 1주씩 나눠 주마다 시작일이 가까운 15개씩(최대 135개), 수원시는 전체.
      (시작일이 가까운 100개만 받으면 모두 같은 날 시작하는 과정이라, 하루만 지나도 화면에 보일 과정이 없어진다)

- 고용24 호출: 프로그램 키 약 210번, 훈련과정 키 약 160번 (키마다 하루 1,000번까지).
- 자료가 오래되면 (특히 발표 전) 다시 실행하고 frontend/data/work24*.json 을 커밋·푸시한다.
- 인증키는 저장소 맨 위 .env 에서 읽는다 (.env.example 참고).
"""
import json
import os
import sys
import time
from datetime import datetime
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "backend"))
from api import work24  # noqa: E402
from server import load_env  # noqa: E402

OUT_DIR = os.path.join(ROOT, "frontend", "data")
CENTERS = os.path.join(ROOT, "data", "work24_centers.json")
AREA_URL = "https://www.work24.go.kr/hr/a/a/0900/searchAreaListForTracsePost.do"  # 고용24 훈련 검색 화면의 지역 목록
# 고용24 훈련 검색 화면과 같은 시·도 순서. 코드는 고용24 가 정한 것 (전남광주 12, 전북 52, 강원 51)
SIDO = [("11", "서울"), ("12", "전남광주"), ("26", "부산"), ("27", "대구"), ("28", "인천"), ("30", "대전"), ("31", "울산"),
        ("36", "세종"), ("41", "경기"), ("43", "충북"), ("44", "충남"), ("47", "경북"), ("48", "경남"), ("50", "제주"),
        ("51", "강원"), ("52", "전북")]
PROGRAM_DAYS = 30
TRAINING_WEEKLY = 15          # 전국·시·도: 주마다 받는 수
TRAINING_FULL = {"41": "41110"}  # 전체를 받아 둘 시·군·구 (수원시)


def training_areas():
    out = []
    for code, name in SIDO:
        req = Request(AREA_URL, data=urlencode({"searchUpperAreaCd": code, "depthNo": 2}).encode(),
                      headers={"Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                               "X-Requested-With": "XMLHttpRequest", "User-Agent": "sunbae-eodiga/1.0"})
        with urlopen(req, timeout=20) as r:
            subs = [[x["areaCd"], x["areaNm"]] for x in json.loads(r.read().decode("utf-8")).get("areaList", [])]
        out.append({"code": code, "name": name, "subs": sorted(subs, key=lambda s: s[1])})
        time.sleep(0.2)
    if any(not a["subs"] for a in out):   # 200 응답인데 목록이 빈 경우 (화면 내부 주소라 형식이 바뀔 수 있다). 빈 지역 목록으로 덮어쓰지 않는다
        raise ValueError("시·군·구 목록이 빈 시·도가 있음")
    return out


def training_spread(area1):
    """두 달(내일 ~ TRAINING_DAYS 일 뒤)을 1주씩 나눠 주마다 시작일이 가까운 과정을 받아 합친다. total 은 주별 전체 수의 합."""
    out = None
    for start in range(1, work24.TRAINING_DAYS + 1, 7):
        part = work24.training(area1, "", "", TRAINING_WEEKLY, 1, start_day=start, end_day=min(start + 6, work24.TRAINING_DAYS))
        if out is None:
            out = part
        else:
            out["items"] += part["items"]
            out["total"] += part["total"]
        time.sleep(0.2)
    out["spread"] = True   # 화면이 '주마다 고른 N개' 로 안내한다
    return out


def save(name, obj):
    path = os.path.join(OUT_DIR, name)
    with open(path + ".tmp", "w", encoding="utf-8") as f:   # 임시 파일에 쓴 뒤 바꿔치기 (쓰는 도중 끊겨도 잘린 파일이 되지 않게)
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)
    return f"{os.path.relpath(path, ROOT)} ({os.path.getsize(path) // 1024}KB)"


def main():
    load_env()
    with open(CENTERS, encoding="utf-8") as f:
        offices = json.load(f)["offices"]
    try:
        areas = {"training": training_areas(),
                 "programs": [{"code": o["code"], "name": o["name"], "area": o["area"], "centers": o["centers"]} for o in offices]}
    except Exception as e:
        sys.exit(f"실패: 고용24 지역 목록을 받지 못했습니다 ({type(e).__name__}). 기존 파일은 그대로 둠")

    snap = {"updated": datetime.now(work24.KST).strftime("%Y-%m-%dT%H:%M"), "programs": {}, "training": {}}
    try:
        for o in offices:
            snap["programs"][o["code"]] = work24.programs(o["code"], PROGRAM_DAYS)
        snap["training"][""] = training_spread("")
        for code, _ in SIDO:
            snap["training"][code] = training_spread(code)
        for a1, a2 in TRAINING_FULL.items():
            snap["training"][f"{a1}-{a2}"] = work24.training(a1, a2, "", 100, 20)
    except work24.Work24Error as e:
        sys.exit(f"실패: {e} (기존 파일은 그대로 둠)")
    # 안전장치: 훈련과정이나 고용센터 프로그램이 전부 0건이면 키·응답 이상일 가능성이 크다. 빈 자료로 덮어쓰지 않는다
    if not any(v["items"] for v in snap["training"].values()) or not any(v["items"] for v in snap["programs"].values()):
        sys.exit("실패: 훈련과정 또는 고용센터 프로그램이 모두 0건입니다. 인증키와 고용24 응답을 확인하세요 (기존 파일은 그대로 둠)")

    print("완료:", save("work24_areas.json", areas))
    print("완료:", save("work24.json", snap), f"{snap['updated']} 기준")
    print("  고용센터 프로그램:", {k: len(v["items"]) for k, v in snap["programs"].items()})
    print("  훈련과정 (받은 수/전체):", {k or "전국": f'{len(v["items"])}/{v["total"]}' for k, v in snap["training"].items()})


if __name__ == "__main__":
    main()
