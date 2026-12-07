"""고용24 훈련과정을 받아 training.json으로 저장한다.
사용: WORK24_AUTH_KEY=인증키 python3 tools/fetch_training.py   (키는 파일에 저장하지 않는다)
"""
import json, os, sys, urllib.parse, urllib.request
from datetime import date, timedelta

KEY = os.environ.get("WORK24_AUTH_KEY")
if not KEY:
    sys.exit("WORK24_AUTH_KEY 환경변수가 필요합니다.")
BASE = "https://www.work24.go.kr/cm/openApi/call/hr/callOpenApiSvcInfo310L01.do"
AREAS = {"41": "경기", "11": "서울", "28": "인천"}
WORDS = ["데이터", "인공지능", "파이썬", "개발", "보안", "클라우드", "디자인", "영상", "회계", "마케팅", "간호", "반도체", "전기", "건축"]
today = date.today()
FIELDS = ["title", "subTitle", "address", "traStartDate", "traEndDate", "courseMan", "yardMan", "titleLink", "trprId", "trprDegr", "telNo"]

def call(area, word):
    q = {"authKey": KEY, "returnType": "JSON", "outType": "1", "pageNum": "1", "pageSize": "100",
         "srchTraStDt": today.strftime("%Y%m%d"), "srchTraEndDt": (today + timedelta(days=90)).strftime("%Y%m%d"),
         "sort": "ASC", "sortCol": "2", "srchTraArea1": area, "srchTraProcessNm": word}
    with urllib.request.urlopen(BASE + "?" + urllib.parse.urlencode(q), timeout=30) as r:
        return json.loads(r.read().decode("utf-8")).get("srchList", [])

seen = {}
for a in AREAS:
    for w in WORDS:
        for x in call(a, w):
            seen[(x["trprId"], x["trprDegr"])] = {f: x.get(f, "") for f in FIELDS}
out = sorted(seen.values(), key=lambda x: x["traStartDate"])
json.dump({"updated": today.isoformat(), "items": out}, open("training.json", "w", encoding="utf-8"), ensure_ascii=False)
print(len(out), "건 저장")
