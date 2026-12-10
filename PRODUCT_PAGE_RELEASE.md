# 商品ページ公開メモ

## 公開ページ（Render）

```text
プロジェクト紹介 : https://konnyaku-ss.onrender.com/
商品ページ       : https://konnyaku-ss.onrender.com/product/
アンケート       : https://konnyaku-ss.onrender.com/survey/
QRの転送         : https://konnyaku-ss.onrender.com/go/
```

- 管理画面は `/survey/admin/` です。一般公開はしていません。
- 以前の確認用ページ `/product-jutoku/`（樹徳高校のヘッダー・フッター付き）は削除しました。

## 学校サイトの商品ページ

```text
https://www.jutoku.ed.jp/high/product-jutoku/
```

- 学校に置くのは、通常デザインの商品ページ1ページだけです。
- 樹徳高校のヘッダー・フッターは付けません。
- フォルダ名は学校サイトのURLに合わせて `product-jutoku` です。樹徳デザインという意味ではありません。
- 学校ページの公開確認後に、ポスターQRの `/go/` をこのURLへ切り替えます。公開まではRenderの商品ページ `/product/` へ転送します。

## 先生に共有するファイル

`share/product-jutoku/` に、学校サイトへそのまま置ける形で商品ページ一式を複製しています。`share/product-jutoku/` の中身を学校サイトの `/high/product-jutoku/` へアップロードすれば表示できます。

このフォルダと `share/product-jutoku.zip` は容量が大きいためGit管理外です。必要なときに次のコマンドで作り直してください。

```bash
./share/build.sh
```

```text
https://<学校サイトのURL>/high/product-jutoku/
```

- `share/README.md` に、アップロード方法と更新方法をまとめています
- 含まれるもの：商品ページ（`index.html`）、商品・店舗・4人の写真、道案内動画、CSS・JavaScript、先生向けREADME
- 含めないもの：探究紹介ページ、アンケート、管理画面、GAS、旧樹徳デザインページ、学校ロゴ、撮影元データ
- 学校用のページでは、プロジェクト紹介とアンケートのリンクをRenderの絶対URLに差し替えています
- ブランドリンクはページ上部（`#top`）へ戻します

## ページ内容

- 「もちもちいちごクレープ」の紹介
- 実際の商品写真・仕込み写真・店舗写真
- 商品を開発した樹徳高校2SS1班の4人の写真と紹介
- 2026年12月13日(日)〜2027年1月31日(日)の期間限定販売
- 価格700円（同じトッピングの通常メニューは750円）
- トッピング：こんにゃく粉入りクレープ生地、生クリーム、苺、チョコソース
- ヤツドキクレープの紹介、住所・営業時間・電話番号
- Instagram、Googleマップ、埋め込み地図へのリンク
- 樹徳高校から店舗方面への道案内動画（前半）
- アンケートへの導線
- デスクトップでのページ単位スクロール（画面が小さい場合と「視差効果を減らす」設定では通常スクロール）

商品名は「もちもちいちごクレープ」、販売期間は2026年12月13日(日)〜2027年1月31日(日)に確定しています。

店舗情報は桐生市公式ページを参照しています。営業時間・定休日は変更されることがあるため、来店前に最新情報をご確認ください。

### 今後追加するもの

- ヒーローと商品紹介の間に入れる「樹徳高校ロゴ × ヤツドキクレープロゴ」の帯
  - ロゴの使用許可待ちのため、まだ実装していません
- 店舗紹介に、お店で販売している通常メニューの写真
  - 素材が届いてから追加します

## 4人の写真について

`紹介.JPG` として共有された、樹徳高校2SS1班の4人と商品が写った写真を使用しています。

- 表示用：`assets/photos/team-crepe.jpg`、`assets/photos/team-crepe.webp`（1600×1067）
- 元データ：`source-media/photos/team-crepe.JPG`（Git管理外）
- 掲載許可は確認済みです
- 商品セクションと店舗セクションの間に「THE TEAM」として配置しています

## 道案内動画について

- `assets/videos/route-1.mp4` は、`IMG_0256.MOV` の前半（樹徳高校から桐生市街方面、信号待ちまで）を960×540に圧縮し、音声を外したものです
- `IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再共有されたら `assets/videos/route-2.mp4` として追加し、商品ページのダイアログに2本目を追加してください
- 音声トラックは含めていません（ページ側も `muted` 指定）
- 動画は `preload="none"` で掲載しているため、再生ボタンを押すまで本体は読み込まれません

## ポスターQRの飛び先

ポスターのQRコードは、商品ページ本体ではなくリダイレクト専用の `/go/` を指します。

```text
https://konnyaku-ss.onrender.com/go/
```

- 現在は、学校ページが公開されるまでの間、Renderの商品ページ `https://konnyaku-ss.onrender.com/product/` へ転送する
- 学校ページの公開確認後に、`go/index.html` 内の3か所を `https://www.jutoku.ed.jp/high/product-jutoku/` へ差し替える
- 切り替えたらRenderへ再デプロイし、`/go/` が学校ページを開くことを確認する
- `share/build.sh` は `go/` をコピーしないため、ZIPには含まれない

## 更新ファイル

- `product/index.html` — 商品ページ（Render・学校用の元ファイル）
- `assets/product.css` — 商品ページ専用のスタイル（4人の紹介、写真・動画ダイアログを含む）
- `assets/product.js` — ヘッダー演出、セクション連動ナビ、道案内動画ダイアログ
- `assets/photos/` — 商品・仕込み・店舗・4人の写真（WebP＋JPEG）
- `assets/videos/route-1.mp4`、`route-1-poster.jpg` — 道案内動画（前半）とポスター
- `assets/brand.css`、`assets/brand.js` — 共通スタイルと表示演出
- `assets/project-emblem.png` — サイトロゴ・アイコン
- `assets/strawberry-illustration.webp`、`assets/strawberry-illustration.png` — 苺のイラスト（WebP＋フォールバック）
- `share/product-jutoku/` — 学校サイト用の商品ページ一式（Git管理外）
- `share/build.sh` — 学校用フォルダとzipを作り直すスクリプト
- `share/README.md` — 共有・アップロード手順
- `share/README-for-teacher.txt` — 先生向け説明書の元ファイル
- `go/index.html` — ポスターQRの飛び先（公開まではRenderの商品ページへ転送。学校配布ZIPには含めない）

## 削除したもの

- `product-jutoku/index.html` — 樹徳高校のヘッダー・フッター付き商品ページ
- `assets/jutoku-chrome.css`、`assets/jutoku-chrome.js` — 学校ヘッダー・フッター用のスタイルとスクリプト
- `assets/jutoku/` — 学校ロゴ、ナビゲーション画像、フッター背景
