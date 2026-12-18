# 商品ページ公開メモ

## 公開ページ（Render）

```text
プロジェクト紹介 : https://konnyaku-ss.onrender.com/
商品ページ       : https://konnyaku-ss.onrender.com/product/
アンケート       : https://konnyaku-ss.onrender.com/survey/
QRの転送         : https://konnyaku-ss.onrender.com/go/
```

- 管理画面は `/survey/admin/` です。一般公開はしていません。
- 以前の確認用ページ `/product-jutoku/`（学校のヘッダー・フッター付き）は削除しました。

## 学校サイトの商品ページ

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

- 学校に置くのは、通常デザインの商品ページ1ページだけです。
- 学校のヘッダー・フッターは付けません。
- フォルダ名は学校サイトのURLに合わせて `product-jutoku` です。
- 現在、学校サイトのページは非公開のため、ポスターQRの `/go/` はRenderの商品ページへ転送しています。

## 先生に共有するファイル

`share/product-jutoku/` に、学校サイトへそのまま置ける形で商品ページ一式を複製しています。`share/product-jutoku/` の中身を学校サイトの `/high/product-jutoku/` へアップロードすれば表示できます。

このフォルダと `share/product-jutoku.zip` は容量が大きいためGit管理外です。必要なときに次のコマンドで作り直してください。

```bash
./share/build.sh
```

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

- `share/README.md` に、アップロード方法と更新方法をまとめています
- 含まれるもの：商品ページ（`index.html`）、商品・店舗・通常メニューの写真、ヤツドキクレープのロゴ、道案内動画、CSS・JavaScript、先生向けREADME
- 含めないもの：探究紹介ページ、アンケート、管理画面、GAS、旧学校デザインページ、チームの顔写真、撮影元データ
- 学校用のページでは、プロジェクト紹介とアンケートのリンクをRenderの絶対URLに差し替えています
- ブランドリンクはページ上部（`#top`）へ戻します

## ページ内容

- 「もちもちいちごクレープ」の紹介
- 実際の商品写真・仕込み写真・店舗写真
- 商品を考えたメンバー4人の紹介（顔写真は掲載しません）
- 2026年12月13日(日)〜2027年1月31日(日)の期間限定販売
- 価格700円（同じトッピングの通常メニューは750円）
- トッピング：こんにゃく粉入りクレープ生地、生クリーム、苺、チョコソース
- ヤツドキクレープの紹介、住所・営業時間・電話番号
- お店で販売している通常メニューの写真
- Instagram、Googleマップ、埋め込み地図へのリンク
- 店舗までの道案内動画（一本に統合）
- ヒーローと商品紹介の間に、群馬こんにゃくプロジェクトのエンブレム × ヤツドキクレープロゴのコラボ帯
- アンケートへの導線
- スマホ用の固定ページ内リンク（商品について・お店・アンケート）
- OGP・Twitter Card・canonical・構造化データ（Product / Offer / BreadcrumbList）
- デスクトップでのページ単位スクロール（画面が小さい場合と「視差効果を減らす」設定では通常スクロール）

商品名は「もちもちいちごクレープ」、販売期間は2026年12月13日(日)〜2027年1月31日(日)に確定しています。

店舗情報は桐生市公式ページを参照しています。営業時間・定休日は変更されることがあるため、来店前に最新情報をご確認ください。

## メンバー写真について

チームの顔写真は公開サイトおよびGitHubから削除しました。元データのみ `source-media/photos/team-crepe.JPG`（Git管理外）に保管しています。商品ページには顔写真を掲載していません。

## 道案内動画について

- `assets/videos/route.mp4` は、完成版の道案内動画（1920×1080、約85秒）を960×540に圧縮したものです
- 店舗までの道のりを、一本にまとめています
- 音声トラックを含めています
- 動画は `preload="none"` で掲載しているため、再生ボタンを押すまで本体は読み込まれません
- 元データは `source-media/videos/` 内の完成版動画（Git管理外）に保管しています
- 以前の前半・後半動画（`IMG_0256.MOV`、`IMG_0257.MOV`、`route-1.mp4`）は削除しました

## ポスターQRの飛び先

ポスターのQRコードは、商品ページ本体ではなくリダイレクト専用の `/go/` を指します。

```text
https://konnyaku-ss.onrender.com/go/
```

- 現在はRenderの商品ページ `https://konnyaku-ss.onrender.com/product/` へ転送する
- 転送先を変更する場合は、`go/index.html` 内のURLを差し替えてRenderへ再デプロイする
- `share/build.sh` は `go/` をコピーしないため、ZIPには含まれない

## 更新ファイル

- `product/index.html` — 商品ページ（Render・学校用の元ファイル）
- `assets/product.css` — 商品ページ専用のスタイル（メンバー紹介、写真・動画ダイアログを含む）
- `assets/product.js` — ヘッダー演出、セクション連動ナビ、道案内動画ダイアログ
- `assets/photos/` — 商品・仕込み・店舗・通常メニューの写真（WebP＋JPEG）
- `assets/logos/yatsudoki-logo.png` — コラボ帯で使用するロゴ（背景を透過したPNG）
- `assets/videos/route.mp4`、`route-poster.jpg` — 店舗までの道案内動画とポスター
- `assets/brand.css`、`assets/brand.js` — 共通スタイルと表示演出
- `assets/project-emblem.png` — サイトロゴ・アイコン
- `assets/strawberry-illustration.webp`、`assets/strawberry-illustration.png` — 苺のイラスト（WebP＋フォールバック）
- `share/product-jutoku/` — 学校サイト用の商品ページ一式（Git管理外）
- `share/build.sh` — 学校用フォルダとzipを作り直すスクリプト
- `share/README.md` — 共有・アップロード手順
- `share/README-for-teacher.txt` — 先生向け説明書の元ファイル
- `go/index.html` — ポスターQRの飛び先（現在はRenderの商品ページへ転送。学校配布ZIPには含めない）

## 削除・非公開にしたもの

- `assets/photos/team-crepe.jpg`、`assets/photos/team-crepe.webp` — チームの顔写真（Git履歴からも削除）
- `assets/logos/jutoku-logo.png` — 使用しなくなった学校ロゴ

- `product-jutoku/index.html` — 学校のヘッダー・フッター付き商品ページ
- `assets/jutoku-chrome.css`、`assets/jutoku-chrome.js` — 学校ヘッダー・フッター用のスタイルとスクリプト
- `assets/jutoku/` — 学校ロゴ、ナビゲーション画像、フッター背景
