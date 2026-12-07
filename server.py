# 선배 어디가 웹앱 서버 (6000번 포트, 0.0.0.0)
# 엑셀이 바뀌면 접속 시 자동으로 app_index.html 에 반영한다.
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os, threading
BASE = os.path.dirname(os.path.abspath(__file__))
os.chdir(BASE)
import build
lock = threading.Lock(); last = 0

def refresh():
    global last
    with lock:
        m = os.path.getmtime(build.find_xlsx())
        if m != last:
            try: print("엑셀 반영:", build.build(), "행", flush=True); last = m
            except Exception as e: print("반영 실패:", e, flush=True)

class H(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] in ("/", ""):
            refresh(); self.path = "/app_index.html"
        super().do_GET()

refresh()
ThreadingHTTPServer(("0.0.0.0", 6000), H).serve_forever()
