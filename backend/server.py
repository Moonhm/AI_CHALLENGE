"""미리보기·시연용 웹 서버.

    python3 backend/server.py              # 실습 서버: https://ahnbi4.suwon.ac.kr:5400/<아이디>/
    python3 backend/server.py --port 8000  # 다른 포트로 (내 컴퓨터에서 볼 때)

- frontend/ 폴더를 그대로 보여준다 (Vercel 에 배포되는 것과 같은 화면).
- data/ 의 원본(엑셀·JSON)이 바뀌면 다음 접속 때 자동으로 build_data.py 를 돌려 반영한다.
  자료에 문제가 있으면 터미널에 이유를 출력하고, 직전 자료로 계속 보여준다.
- /api/... 아래에 파이썬 API 를 추가할 수 있다 (아래 API_ROUTES). 단, Vercel 정적 배포에는
  이 서버가 올라가지 않으므로 배포 사이트에서 쓰려면 별도 백엔드 호스팅이 필요하다.
"""
import argparse
import functools
import glob
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data  # noqa: E402

FRONTEND = os.path.join(build_data.ROOT, "frontend")
_lock = threading.Lock()
_last_seen = None


def data_signature():
    files = sorted(glob.glob(os.path.join(build_data.DATA, "*")))
    return tuple((f, os.path.getmtime(f)) for f in files if not os.path.basename(f).startswith(("~$", ".")))


def rebuild_if_changed():
    global _last_seen
    with _lock:
        sig = data_signature()
        if sig == _last_seen:
            return
        _last_seen = sig
        try:
            print("자료 반영:", build_data.build(), flush=True)
        except build_data.DataError as e:
            print("자료 반영 실패 (직전 자료로 계속 표시):", e, flush=True)
        except Exception as e:  # 엑셀 저장 도중 등
            print("자료 반영 실패:", repr(e), flush=True)


# ── API: 경로 → (요청 핸들러를 받아 dict 를 돌려주는 함수) ───────────
def api_health(_req):
    out = {"ok": True}
    for name in ["stats", "job_groups", "graduates"]:
        out[name] = os.path.exists(os.path.join(FRONTEND, "data", name + ".json"))
    return out


API_ROUTES = {
    "/api/health": api_health,
}


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        if path in API_ROUTES:
            return self.send_json(API_ROUTES[path](self))
        if path in ("/", "/index.html"):
            rebuild_if_changed()
        return super().do_GET()

    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # 고친 내용이 새로고침에 바로 보이도록
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if str(getattr(code, "value", code)).startswith(("4", "5")):  # 오류 응답만 출력
            super().log_request(code, size)


def main():
    p = argparse.ArgumentParser(description="선배 어디가 미리보기 서버")
    p.add_argument("--host", default="0.0.0.0", help="기본 0.0.0.0 (실습 서버 외부 접속에 필요)")
    p.add_argument("--port", type=int, default=6000, help="기본 6000 (실습 서버에서 밖으로 열리는 유일한 포트)")
    a = p.parse_args()
    rebuild_if_changed()
    handler = functools.partial(Handler, directory=FRONTEND)
    try:
        httpd = ThreadingHTTPServer((a.host, a.port), handler)
    except OSError as e:
        sys.exit(f"{a.port}번 포트를 열 수 없습니다 ({e}). 이미 켜진 서버가 있으면 먼저 끄세요: pkill -f backend/server.py")
    user = os.environ.get("JUPYTERHUB_USER")
    print(f"서버 시작: http://{a.host}:{a.port}/", flush=True)
    if user and a.port == 6000:
        print(f"외부 주소: https://ahnbi4.suwon.ac.kr:5400/{user}/", flush=True)
    print("끄려면 Ctrl+C", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
