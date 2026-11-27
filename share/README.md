# 先生に共有するファイル

`konnyaku-site/` と `konnyaku-site.zip` は、学校の静的サーバーへそのまま置けるサイト一式です。zipをそのまま渡せば、先生側で展開してアップロードするだけで商品ページが表示できます。

## 共有するもの

- `konnyaku-site.zip` — アップロードするサイト一式のzip
- `konnyaku-site/` — 同じ内容のフォルダ（zipが使えない場合）
- `konnyaku-site/README.txt` — 先生向けの簡単な説明（`README-for-teacher.txt` のコピー）
- `README-for-teacher.txt` — 上記の元ファイル

## 含まれるもの

- `product-jutoku/` — 学校サイトのヘッダー・フッター付き商品ページ
- `index.html` — プロジェクト紹介ページ
- `assets/` — デザイン、商品・店舗写真、道案内動画、学校ロゴ
- `404.html`、`robots.txt`

## 含めないもの

- `product/` — 商品ページ単体版（学校向けパッケージでは不要）
- `survey/` — アンケートページ（Render側で管理）
- `source-media/` — 撮影した元のJPEG・MOV（容量が大きいためGit管理外）
- `gas/` — アンケートのGoogle Apps Script（サーバー側の設定用）

学校向けコピーでは、アンケートのリンクだけRenderで公開しているアンケートURLに差し替えます。元の `product-jutoku/index.html` は変更しません。

## 作り直すとき

`SURVEY_URL` にRenderのアンケートURLを指定して、リポジトリのルートで実行します。

```bash
SURVEY_URL=https://konnyaku-ss.onrender.com/survey/ ./share/build.sh
```

`share/konnyaku-site/` と `share/konnyaku-site.zip` が自動で作り直されます。`README.txt` のコピーとzip作成もスクリプトが行います。

## アップロード後のURL

```text
https://<学校サイトのURL>/product-jutoku/
```

## 注意

- 学校サイトのヘッダー・フッターは2026年9月時点のデザインを再現したものです。公開時は学校の公式素材・最新メニューに差し替えてください。
- 道案内動画の後半（信号から店舗まで）は準備中です。`source-media/videos/IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再共有されたら `assets/videos/route-2.mp4` として追加してください。
- 商品名は検討中のため、ページ内では「（仮）」と表示しています。開始日が決まったら販売期間の表記を確定してください。
