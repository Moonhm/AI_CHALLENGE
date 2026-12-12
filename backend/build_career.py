"""수원대 진로취업 포털 채용공고의 상세 내용(직무·업종·근무형태·지역 등)을 받아 frontend/data/career.json 에 쌓고,
신청 중인 교내 비교과 프로그램 목록을 frontend/data/career_programs.json 에 저장한다.

    python3 backend/build_career.py

- 실시간 서버 함수(api/career.py)는 학교 포털의 목록만 읽는다. 상세 화면은 열 때마다 학교 조회수가 오르기 때문이다.
  그래서 상세는 이 스크립트가 공고마다 한 번만 열고, 이미 받은 공고(career.json 에 있는 것)는 다시 열지 않는다.
  새 공고만 하나씩 0.7초 간격으로 연다 (동시에 열면 학교 서버가 오류를 낸다).
- 화면은 실시간 목록에 이 파일의 상세 내용을 공고 열쇠(key)로 붙인다. 실시간이 안 되면 이 파일만으로 보여준다
  ('12월 12일 기준' 표시). 마감일이 지난 공고는 화면에서 자동으로 빠진다.
- 새 공고가 쌓이면 (일주일에 한 번쯤, 특히 발표 전) 다시 실행하고 frontend/data/career.json 을 커밋·푸시한다.
- api/career.py 와 같은 코드로 받으므로, 학교 화면 구조가 바뀌었는지 시험할 때도 쓴다.
"""
import json
import os
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from api import career  # noqa: E402

OUT = os.path.join(ROOT, "frontend", "data", "career.json")
OUT_PROGRAMS = os.path.join(ROOT, "frontend", "data", "career_programs.json")   # 교내 비교과 프로그램 (목록만, 상세는 열지 않음)


def main():
    known = {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            known = {x["key"]: x for x in json.load(f).get("items", []) if "key" in x}
    try:
        body = career.postings()
    except career.CareerError as e:
        sys.exit(f"실패: {e} (기존 파일은 그대로 둠)")
    if not body["items"]:
        sys.exit("실패: 마감 전 공고를 하나도 찾지 못했습니다. 학교 화면 구조가 바뀌었는지 확인하세요 (기존 파일은 그대로 둠)")
    need = sum(not all(k in known.get(x["key"], {}) for k in career.DETAIL_KEYS) for x in body["items"])
    print(f"목록 {body['pages']}쪽에서 마감 전 공고 {len(body['items'])}개 (상세가 없는 {need}개는 하나씩 엽니다)", flush=True)
    body["items"], opened, failed = career.add_details(body["items"], known)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    items = body["items"]
    print(f"완료: {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024}KB) {body['updated']} 기준")
    print(f"  공고 {len(items)}개 (추천채용 {sum(x['recommend'] for x in items)}개), 상세를 새로 연 공고 {opened}개")
    print("  고용형태:", dict(Counter(x.get("workType") or "미기재" for x in items)))
    if failed:
        print(f"  경고: 직무 표를 읽지 못한 공고 {len(failed)}개 (목록 제목으로 표시):", ", ".join(failed[:10]))
    try:
        progs = career.programs()
    except career.CareerError as e:
        sys.exit(f"실패(비교과 프로그램): {e} (career_programs.json 은 그대로 둠)")
    with open(OUT_PROGRAMS, "w", encoding="utf-8") as f:
        json.dump(progs, f, ensure_ascii=False, separators=(",", ":"))
    print(f"완료: {os.path.relpath(OUT_PROGRAMS, ROOT)} 신청 중인 비교과 프로그램 {len(progs['items'])}개")


if __name__ == "__main__":
    main()
