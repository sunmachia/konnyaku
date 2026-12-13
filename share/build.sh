#!/usr/bin/env bash
# 学校サイト用の商品ページ一式を作り直す。
# 使い方: ./share/build.sh
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/share/product-jutoku"
zip_path="$root/share/product-jutoku.zip"

render_base="${RENDER_BASE:-https://konnyaku-ss.onrender.com}"
render_base="${render_base%/}"
project_url="${PROJECT_URL:-$render_base/}"
survey_url="${SURVEY_URL:-$render_base/survey/}"

rm -rf "$out" "$zip_path"
mkdir -p "$out/assets/photos" "$out/assets/videos" "$out/assets/logos"

cp "$root/product/index.html" "$out/index.html"
cp "$root/share/README-for-teacher.txt" "$out/README.txt"

for file in brand.css brand.js product.css product.js \
  project-emblem.png strawberry-illustration.png strawberry-illustration.webp; do
  cp "$root/assets/$file" "$out/assets/$file"
done

for file in jutoku-logo.png yatsudoki-logo.png; do
  cp "$root/assets/logos/$file" "$out/assets/logos/$file"
done

for file in \
  crepe-hero.jpg crepe-hero.webp \
  crepe-product.jpg crepe-product.webp \
  crepe-making.jpg crepe-making.webp \
  shop-exterior.jpg shop-exterior.webp \
  shop-exterior-2.jpg shop-exterior-2.webp \
  shop-menu.jpg shop-menu.webp \
  team-crepe.jpg team-crepe.webp; do
  cp "$root/assets/photos/$file" "$out/assets/photos/$file"
done

cp "$root/assets/videos/route.mp4" "$out/assets/videos/route.mp4"
cp "$root/assets/videos/route-poster.jpg" "$out/assets/videos/route-poster.jpg"

# 学校サイトの /high/product-jutoku/ に置けるよう、リンクと相対パスを調整する。
python3 - "$out/index.html" "$project_url" "$survey_url" <<'PY'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
project_url = sys.argv[2]
survey_url = sys.argv[3]
html = path.read_text(encoding="utf-8")

html = html.replace("../assets/", "assets/")
html = html.replace(
    '<a class="brand" href="../" aria-label="プロジェクトサイトへ戻る">',
    '<a class="brand" href="#top" aria-label="ページ上部へ">',
)
html = html.replace(
    '<a class="brand" href="../">',
    f'<a class="brand" href="{project_url}">',
)
html = html.replace(
    '<a href="../">プロジェクト紹介</a>',
    f'<a href="{project_url}">プロジェクト紹介</a>',
)
html = html.replace(
    '<a href="../survey/">アンケート</a>',
    f'<a href="{survey_url}">アンケート</a>',
)
html = html.replace(
    '<a class="button button--cream" href="../survey/">',
    f'<a class="button button--cream" href="{survey_url}">',
)
html = html.replace(
    '<a class="text-link" href="../">プロジェクトについて知る',
    f'<a class="text-link" href="{project_url}">プロジェクトについて知る',
)

path.write_text(html, encoding="utf-8")
PY

if grep -qE '\.\./assets/|href="\.\./' "$out/index.html"; then
  echo "学校用HTMLに相対リンクが残っています。" >&2
  exit 1
fi

cd "$root/share"
zip -qr "product-jutoku.zip" "product-jutoku" -x "*.DS_Store"

echo "done: share/product-jutoku.zip"
echo "upload: product-jutoku/ を学校サイトの /high/ 直下に置く"
