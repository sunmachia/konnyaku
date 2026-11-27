#!/usr/bin/env bash
# 先生に渡す静的サイト一式を作り直す。
# 使い方: SURVEY_URL=https://xxxx.onrender.com/survey/ ./share/build.sh
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/share/konnyaku-site"
survey_url="${SURVEY_URL:-}"

if [ -z "$survey_url" ]; then
  echo "SURVEY_URL を指定してください。" >&2
  echo "例: SURVEY_URL=https://xxxx.onrender.com/survey/ ./share/build.sh" >&2
  exit 1
fi

# 単体版（product/）とアンケート（survey/）は学校向けパッケージに含めない。
rm -rf "$out"
mkdir -p "$out"
rsync -a \
  "$root/index.html" \
  "$root/404.html" \
  "$root/robots.txt" \
  "$root/product-jutoku" \
  "$root/assets" \
  "$out/"

cp "$root/share/README-for-teacher.txt" "$out/README.txt"

# 学校向けコピーだけリンクを差し替える。
# - プロジェクト紹介の商品リンク → 学校版商品ページ
# - アンケートリンク → Renderで公開しているアンケート
python3 - "$out" "$survey_url" <<'PY'
import pathlib
import sys

out = pathlib.Path(sys.argv[1])
survey_url = sys.argv[2]

def rewrite(path, replacements):
    p = out / path
    s = p.read_text(encoding="utf-8")
    for old, new in replacements:
        s = s.replace(old, new)
    p.write_text(s, encoding="utf-8")

rewrite("index.html", [
    ('href="product/"', 'href="product-jutoku/"'),
    ('href="survey/"', f'href="{survey_url}"'),
])
rewrite("product-jutoku/index.html", [
    ('href="../survey/"', f'href="{survey_url}"'),
])
PY

cd "$root/share"
rm -f konnyaku-site.zip
zip -qr konnyaku-site.zip konnyaku-site

echo "done: share/konnyaku-site.zip"
