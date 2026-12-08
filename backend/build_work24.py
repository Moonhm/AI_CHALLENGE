"""고용24 자료를 미리 받아 frontend/data/work24.json 으로 저장한다 (인증키는 파일에 들어가지 않는다).

    python3 backend/build_work24.py

- 배포 사이트(Vercel)에 인증키 환경변수가 없으면 화면은 이 파일을 대신 보여준다 ('고용24 · 12.8 기준' 표시).
  키가 생기면 화면이 알아서 실시간(api/work24.py)으로 바뀐다.
- 고용센터 프로그램은 오늘부터 30일, 훈련과정은 수원 전체 + 경기·서울·전국은 시작일이 가까운 100개씩 받는다.
  고용24 호출은 약 130번 (하루 한도 1,000번).
- 자료가 오래되면 (특히 발표 전) 다시 실행하고 frontend/data/work24.json 을 커밋·푸시한다.
- 인증키는 저장소 맨 위 .env 에서 읽는다 (.env.example 참고).
"""
import json
import os
import sys
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "backend"))
from api import work24  # noqa: E402
from server import load_env  # noqa: E402

OUT = os.path.join(ROOT, "frontend", "data", "work24.json")
PROGRAM_DAYS = 30
TRAINING = {"suwon": (100, 10), "gg": (100, 1), "seoul": (100, 1), "all": (100, 1)}  # 지역: (한 번에 받는 수, 최대 쪽수)


def main():
    load_env()
    out = {"updated": datetime.now(work24.KST).strftime("%Y-%m-%dT%H:%M"), "programs": {}, "training": {}}
    try:
        for region in work24.REGIONS:
            out["programs"][region] = work24.programs(region, PROGRAM_DAYS)
        for area, (size, pages) in TRAINING.items():
            out["training"][area] = work24.training(area, "", size, pages)
    except work24.Work24Error as e:
        sys.exit(f"실패: {e} (기존 {os.path.relpath(OUT, ROOT)} 는 그대로 둠)")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    p = {k: len(v["items"]) for k, v in out["programs"].items()}
    t = {k: f'{len(v["items"])}/{v["total"]}' for k, v in out["training"].items()}
    print(f"완료: {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) // 1024}KB, {out['updated']} 기준)")
    print("  고용센터 프로그램:", p)
    print("  훈련과정 (받은 수/전체):", t)


if __name__ == "__main__":
    main()
