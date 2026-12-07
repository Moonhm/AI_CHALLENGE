# 엑셀(수원대_학과별_가상졸업생_840명.xlsx) -> app_index.html 의 `const SIM = [...]` 갱신
import glob, json, math, os, unicodedata
import pandas as pd

BASE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(BASE, "app_index.html")

def find_xlsx():
    # 한글 파일명이 NFD 로 저장된 경우가 있어 정규화해서 비교
    for f in glob.glob(os.path.join(BASE, "*.xlsx")):
        if "가상졸업생" in unicodedata.normalize("NFC", os.path.basename(f)):
            return f
    raise FileNotFoundError("가상졸업생 엑셀 파일이 없습니다")

def build():
    df = pd.read_excel(find_xlsx(), sheet_name=0)
    rows = []
    for r in df.itertuples(index=False):
        row = []
        for v in r:
            if isinstance(v, float) and math.isnan(v): v = None
            elif hasattr(v, "item"): v = v.item()
            if isinstance(v, float) and v.is_integer(): v = int(v)
            row.append(v)
        rows.append(row)
    new = "const SIM = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";"
    lines = open(HTML, encoding="utf-8").read().split("\n")
    i = next(k for k, l in enumerate(lines) if l.startswith("const SIM"))
    lines[i] = new
    open(HTML, "w", encoding="utf-8").write("\n".join(lines))
    return len(rows)

if __name__ == "__main__":
    print(build(), "행 반영")
