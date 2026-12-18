# 学校サイト用の商品ページ

`product-jutoku/` と `product-jutoku.zip` は、学校サイトへそのまま置ける商品ページ一式です。zipを渡せば、先生側で展開してアップロードするだけで表示できます。

## 学校サイトのURL

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

フォルダ名はこのURLに合わせています。中身は学校のヘッダー・フッターを付けていない、通常デザインの商品ページです。

## 共有するもの

- `product-jutoku.zip` — アップロードするサイト一式のzip
- `product-jutoku/` — 同じ内容のフォルダ（zipが使えない場合）
- `product-jutoku/README.txt` — 先生向けの簡単な説明（`README-for-teacher.txt` のコピー）
- `README-for-teacher.txt` — 上記の元ファイル

## 含まれるもの

- `index.html` — 商品ページ（通常デザイン）
- `assets/` — デザイン、商品・店舗・通常メニュー写真、コラボ帯のエンブレムとロゴ、道案内動画、OGP画像、favicon
- `sitemap.xml` — 学校ページ用のサイトマップ（画像情報つき）
- `README.txt` — 先生向けの説明

## 含めないもの

- `index.html`（リポジトリ直下） — 探究紹介ページ（Renderで公開）
- `survey/` — アンケート・管理画面（Renderで公開）
- `gas/` — アンケートのGoogle Apps Script
- `product-jutoku/`（旧） — 学校のヘッダー・フッター付きページ
- `assets/jutoku/`、`assets/jutoku-chrome.*` — 学校サイトのヘッダー・フッター素材
- `go/` — ポスターQRの転送ページ
- `source-media/` — 撮影した元データ（容量が大きいためGit管理外）

学校用の `index.html` では、プロジェクト紹介とアンケートのリンクをRenderの絶対URLに差し替えています。canonical・OGP・商品構造化データ・パンくずのページURLも学校URLへ差し替えています。学校URLは `SCHOOL_URL` で上書きできます（既定: `https://www.jutoku.ed.jp/high/product-jutoku/`）。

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

- ポスターQRの `/go/` は、現在Renderの商品ページへ転送しています。学校ページを再公開する場合は `go/index.html` の転送先を確認してください。
- 道案内動画は完成版を一本にまとめた `assets/videos/route.mp4` を使用しています。音声が流れるため、再生時はご注意ください。
- 商品名は「もちもちいちごクレープ」、販売期間は12月13日(日)〜1月31日(日)に確定しています。
