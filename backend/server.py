"""미리보기·시연용 웹 서버.

    python3 backend/server.py              # 실습 서버: https://ahnbi4.suwon.ac.kr:5400/<아이디>/
    python3 backend/server.py --port 8000  # 다른 포트로 (내 컴퓨터에서 볼 때)

- frontend/ 폴더를 그대로 보여준다 (Vercel 에 배포되는 것과 같은 화면).
- data/ 의 원본(엑셀·JSON)이 바뀌면 다음 접속 때 자동으로 build_data.py 를 돌려 반영한다.
  자료에 문제가 있으면 터미널에 이유를 출력하고, 직전 자료로 계속 보여준다.
- /api/work24 (고용24 중계)는 배포 사이트와 같은 api/work24.py 를 불러 쓴다. 인증키는 저장소 맨 위 .env 에서 읽는다.
- /api/career (수원대 진로취업 포털 채용공고)는 api/career.py 를 불러 쓴다. 학교 서버가 느려 10초쯤 걸리므로 3시간 동안 기억해 둔다.
- /api/... 아래에 파이썬 API 를 더 추가할 수 있다 (아래 API_ROUTES). 단, 배포 사이트에서도 쓰려면
  api/work24.py 처럼 저장소 맨 위 api/ 폴더에 Vercel 서버 함수로 만들어야 한다.
"""
import argparse
import functools
import glob
import json
import os
import re
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data  # noqa: E402

sys.path.insert(0, build_data.ROOT)
from api import career, work24  # noqa: E402  저장소 맨 위 api/*.py (Vercel 서버 함수와 같은 코드)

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


def load_env(path=os.path.join(build_data.ROOT, ".env")):
    """.env 의 '이름=값' 줄을 환경변수로 읽는다 (이미 값이 있는 환경변수는 덮어쓰지 않음).
    'export 이름=값', 값 뒤의 ' # 주석', 파일 맨 앞 BOM 도 받는다. 값이 빈 줄은 건너뛴다."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            line = line.strip()
            if line.startswith("export "):
                line = line[7:].lstrip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                k, v = k.strip(), re.split(r"(?:^|\s+)#", v.strip(), maxsplit=1)[0].strip().strip("\"'")
                if v and not os.environ.get(k):
                    os.environ[k] = v


# ── API: 경로 → (요청 핸들러를 받아 dict 또는 (상태, dict) 를 돌려주는 함수) ──
def api_health(_req):
    out = {"ok": True}
    for name in ["stats", "job_groups", "graduates"]:
        out[name] = os.path.exists(os.path.join(FRONTEND, "data", name + ".json"))
    out["work24_keys"] = {k: bool(os.environ.get(k)) for k in (work24.KEY_PROGRAM, work24.KEY_TRAINING)}
    return out


# 받은 결과 캐시: 배포 사이트의 Vercel 캐시처럼 고용24 하루 사용량과 학교 서버 부담을 아낀다.
# 같은 요청이 동시에 여러 개 와도 한 번만 새로 받고(열쇠마다 잠금), 새로 받기에 실패하면 예전 결과라도 돌려준다.
# 실패한 뒤 FAIL_SECONDS 동안은 다시 받지 않는다 (상대 서버가 죽어 있을 때 요청마다 차례로 시간 제한을 기다리지 않게).
FAIL_SECONDS = 60
_cache = {}   # 열쇠 → (받은 시각, 캐시 초, 응답)
_fail = {}    # 열쇠 → (실패한 시각, (상태, 응답))
_locks, _locks_guard = {}, threading.Lock()


def cached(key, fetch):
    """fetch() → (상태, 응답, 캐시 초). 캐시가 살아 있으면 그대로, 아니면 열쇠마다 한 번만 새로 받는다."""
    with _locks_guard:
        lock = _locks.setdefault(key, threading.Lock())
    with lock:
        at, ttl, body = _cache.get(key, (0, 0, None))
        if body is not None and time.time() - at <= ttl:
            return 200, body
        failed_at, failed = _fail.get(key, (0, None))
        if time.time() - failed_at < FAIL_SECONDS:   # 방금 실패했으면 다시 받지 않고 예전 결과나 그 실패를 그대로
            return (200, body) if body is not None else failed
        status, new, ttl_new = fetch()
        if status == 200:
            _fail.pop(key, None)
            if len(_cache) > 200:   # 검색어마다 쌓이는 훈련과정 캐시만 비운다 (채용·프로그램 캐시는 남긴다)
                for k in list(_cache):
                    if k[:2] == ("work24", "training"):
                        _cache.pop(k, None)
            _cache[key] = (time.time(), ttl_new, new)
            return 200, new
        if len(_fail) > 200:
            _fail.clear()
        _fail[key] = (time.time(), (status, new))
        return (200, body) if body is not None else (status, new)   # 실패하면 예전 결과라도


def api_work24(req):
    query = parse_qs(urlparse(req.path).query, keep_blank_values=True)
    norm, err = work24.normalize(query)   # 캐시 열쇠는 정리한 인자 (&_=1 같은 군더더기로 캐시를 비켜 가지 못하게)
    if err:
        return 400, {"error": err}
    return cached(("work24",) + norm, lambda: work24.handle(query))


def api_career(req):
    """배포 사이트에서는 Vercel 이 3시간 캐시한다. 미리보기 서버도 같은 시간 동안 받은 결과를 다시 쓴다 (?kind=programs 따로)."""
    query = parse_qs(urlparse(req.path).query, keep_blank_values=True)
    kind = (query.get("kind") or [""])[0]
    if set(query) - {"kind"} or kind not in ("", "programs") or len(query.get("kind", [])) > 1:
        return career.handle(query)[:2]   # 400 (career.handle 이 먼저 거절하므로 학교 서버는 부르지 않는다)
    return cached(("career", kind), lambda: career.handle(query))


API_ROUTES = {
    "/api/health": api_health,
    "/api/work24": api_work24,
    "/api/career": api_career,
}


class Handler(SimpleHTTPRequestHandler):
    server_version, sys_version = "preview", ""   # 응답 머리글에 파이썬 버전을 싣지 않는다

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in API_ROUTES:
            out = API_ROUTES[path](self)
            return self.send_json(out[1], out[0]) if isinstance(out, tuple) else self.send_json(out)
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

    def list_directory(self, path):   # index.html 이 없는 폴더(css/, data/ …)의 파일 목록은 보여주지 않는다
        self.send_error(404, "File not found")
        return None

    def send_head(self):
        try:
            return super().send_head()
        except ValueError:   # 주소에 %00 이 들어 있을 때 (GET·HEAD 둘 다 여기를 지난다)
            self.send_error(400, "Bad request")
            return None

    def end_headers(self):
        # 고친 내용이 새로고침에 바로 보이도록: API 는 저장하지 않고, 파일은 저장하되 매번 서버에 확인한다 (안 바뀌었으면 304)
        self.send_header("Cache-Control", "no-store" if getattr(self, "path", "").split("?")[0] in API_ROUTES else "no-cache")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if str(getattr(code, "value", code)).startswith(("4", "5")):  # 오류 응답만 출력
            super().log_request(code, size)


def main():
    p = argparse.ArgumentParser(description="선배 어디가 미리보기 서버")
    p.add_argument("--host", default="0.0.0.0", help="기본 0.0.0.0 (실습 서버 외부 접속에 필요)")
    p.add_argument("--port", type=int, default=6000, help="기본 6000 (실습 서버에서 밖으로 열리는 유일한 포트)")
    a = p.parse_args()
    load_env()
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
