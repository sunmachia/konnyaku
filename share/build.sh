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
school_url="${SCHOOL_URL:-https://www.jutoku.ed.jp/high/product-jutoku/}"

rm -rf "$out" "$zip_path"
mkdir -p "$out/assets/photos" "$out/assets/videos" "$out/assets/logos" "$out/assets/ogp"

cp "$root/product/index.html" "$out/index.html"
cp "$root/share/README-for-teacher.txt" "$out/README.txt"

for file in brand.css brand.js product.css product.js \
  project-emblem.png strawberry-illustration.png strawberry-illustration.webp \
  favicon-192.png apple-touch-icon.png; do
  cp "$root/assets/$file" "$out/assets/$file"
done

for file in project.jpg product.jpg survey.jpg; do
  cp "$root/assets/ogp/$file" "$out/assets/ogp/$file"
done

for file in yatsudoki-logo.png; do
  cp "$root/assets/logos/$file" "$out/assets/logos/$file"
done

for file in \
  crepe-hero.jpg crepe-hero.webp \
  crepe-product.jpg crepe-product.webp \
  crepe-making.jpg crepe-making.webp \
  shop-exterior.jpg shop-exterior.webp \
  shop-exterior-2.jpg shop-exterior-2.webp \
  shop-menu.jpg shop-menu.webp; do
  cp "$root/assets/photos/$file" "$out/assets/photos/$file"
done

cp "$root/assets/videos/route.mp4" "$out/assets/videos/route.mp4"
cp "$root/assets/videos/route-poster.jpg" "$out/assets/videos/route-poster.jpg"

# 学校サイトの /high/product-jutoku/ に置けるよう、リンクと相対パスを調整する。
python3 - "$out/index.html" "$project_url" "$survey_url" "$school_url" "$render_base" <<'PY'
import json
import pathlib
import re
import sys

path = pathlib.Path(sys.argv[1])
project_url = sys.argv[2]
survey_url = sys.argv[3]
school_url = sys.argv[4]
render_base = sys.argv[5].rstrip("/")
html = path.read_text(encoding="utf-8")

html = html.replace("../assets/", "assets/")

# ページ自身の絶対URL（canonical・OGP・商品構造化データ・画像）を学校URLへ差し替える。
html = html.replace(f"{render_base}/product/", school_url)
html = html.replace(f"{render_base}/assets/", f"{school_url}assets/")

# 学校ページ用のパンくず構造化データに差し替える。
school_breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
        {
            "@type": "ListItem",
            "position": 1,
            "name": "群馬こんにゃくプロジェクト",
            "item": project_url,
        },
        {
            "@type": "ListItem",
            "position": 2,
            "name": "もちもちいちごクレープ",
            "item": school_url,
        },
    ],
}
breadcrumb_json = json.dumps(school_breadcrumb, ensure_ascii=False, indent=2)
html, count = re.subn(
    r'<script type="application/ld\+json" data-breadcrumb>.*?</script>',
    lambda _match: (
        '<script type="application/ld+json" data-breadcrumb>\n'
        + breadcrumb_json
        + "\n  </script>"
    ),
    html,
    flags=re.S,
)
if count != 1:
    raise SystemExit("学校用HTMLのパンくず構造化データを置き換えられませんでした。")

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

# 学校ページ用のサイトマップ（画像情報つき）。
cat > "$out/sitemap.xml" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${school_url}</loc>
    <lastmod>2026-12-18</lastmod>
    <image:image>
      <image:loc>${school_url}assets/photos/crepe-hero.jpg</image:loc>
      <image:title>もちもちいちごクレープ</image:title>
      <image:caption>こんにゃく粉入りのクレープ生地に、生クリーム・苺・チョコソースを合わせた「もちもちいちごクレープ」。</image:caption>
    </image:image>
    <image:image>
      <image:loc>${school_url}assets/photos/crepe-product.jpg</image:loc>
      <image:title>もちもちいちごクレープ 商品写真</image:title>
    </image:image>
    <image:image>
      <image:loc>${school_url}assets/photos/crepe-making.jpg</image:loc>
      <image:title>仕込みの様子</image:title>
    </image:image>
    <image:image>
      <image:loc>${school_url}assets/photos/shop-exterior.jpg</image:loc>
      <image:title>ヤツドキクレープ 店舗外観</image:title>
    </image:image>
    <image:image>
      <image:loc>${school_url}assets/photos/shop-menu.jpg</image:loc>
      <image:title>ヤツドキクレープ 通常メニュー</image:title>
    </image:image>
  </url>
</urlset>
EOF

cd "$root/share"
zip -qr "product-jutoku.zip" "product-jutoku" -x "*.DS_Store"

echo "done: share/product-jutoku.zip"
echo "upload: product-jutoku/ を学校サイトの /high/ 直下に置く"
