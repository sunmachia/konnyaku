# 学校サイト用の商品ページ

`product-jutoku/` と `product-jutoku.zip` は、学校サイトへそのまま置ける商品ページ一式です。zipを渡せば、先生側で展開してアップロードするだけで表示できます。

## 学校サイトのURL

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

フォルダ名はこのURLに合わせています。中身は樹徳高校のヘッダー・フッターを付けていない、通常デザインの商品ページです。

## 共有するもの

- `product-jutoku.zip` — アップロードするサイト一式のzip
- `product-jutoku/` — 同じ内容のフォルダ（zipが使えない場合）
- `product-jutoku/README.txt` — 先生向けの簡単な説明（`README-for-teacher.txt` のコピー）
- `README-for-teacher.txt` — 上記の元ファイル

## 含まれるもの

- `index.html` — 商品ページ（通常デザイン）
- `assets/` — デザイン、商品・店舗写真、4人の写真、道案内動画
- `README.txt` — 先生向けの説明

## 含めないもの

- `index.html`（リポジトリ直下） — 探究紹介ページ（Renderで公開）
- `survey/` — アンケート・管理画面（Renderで公開）
- `gas/` — アンケートのGoogle Apps Script
- `product-jutoku/`（旧） — 樹徳高校のヘッダー・フッター付きページ
- `assets/jutoku/`、`assets/jutoku-chrome.*` — 学校サイトのヘッダー・フッター素材
- `go/` — ポスターQRの転送ページ
- `source-media/` — 撮影した元データ（容量が大きいためGit管理外）

学校用の `index.html` では、プロジェクト紹介とアンケートのリンクをRenderの絶対URLに差し替えています。

## 作り直すとき

リポジトリのルートで実行します。

```bash
./share/build.sh
```

`share/product-jutoku/` と `share/product-jutoku.zip` が自動で作り直されます。RenderのURLを変更した場合は、次の環境変数で上書きできます。

```bash
PROJECT_URL=https://example.com/ \
SURVEY_URL=https://example.com/survey/ \
./share/build.sh
```

## アップロード後のURL

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

## 注意

- ポスターQRの `/go/` は、学校ページを公開するまではRenderの商品ページへ転送します。公開後に `go/index.html` を学校URLへ切り替えて再デプロイしてください。
- 道案内動画の後半（信号から店舗まで）は準備中です。`source-media/videos/IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再共有されたら `assets/videos/route-2.mp4` として追加してください。
- 商品名は「もちもちいちごクレープ」、販売期間は12月13日(日)〜1月31日(日)に確定しています。
- 樹徳ロゴ × ヤツドキクレープロゴの帯と、店舗の通常メニュー画像は、素材・許可の準備後に追加します。
