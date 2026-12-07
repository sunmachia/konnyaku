# 商品ページ共有メモ

## 公開ページ

Renderの公開サイトURLの末尾に `/product/` を付けたページです。

```text
https://konnyaku-ss.onrender.com/product/
```

樹徳高校サイトのヘッダー・フッターを組み込んだ確認用の複製は `/product-jutoku/` です。

```text
https://konnyaku-ss.onrender.com/product-jutoku/
```

## 先生に共有するファイル

`share/konnyaku-site/` に、そのまま静的サーバーへ置ける形でサイト一式を複製しています。`share/konnyaku-site/` の中身を学校のサーバーへアップロードすれば、以下のページが表示できます。

このフォルダと `share/konnyaku-site.zip` は容量が大きいためGit管理外です。必要なときに `SURVEY_URL=https://konnyaku-ss.onrender.com/survey/ ./share/build.sh` で作り直してください。

```text
https://<学校サイトのURL>/product-jutoku/
```

- `share/README.md` に、アップロード方法と更新方法をまとめています
- 商品ページ単体版（`product/`）とアンケート（`survey/`）は含めません。アンケートはRender側で管理し、学校版のボタンだけRenderのURLを指すように差し替えます
- 商品ページに加えて、プロジェクト紹介・404ページを含みます
- 写真・動画は最適化したものだけを含み、撮影した元データ（`source-media/`）は含みません
- 学校サイトのヘッダー・フッターは、2026年9月時点の公開デザインを再現したものです。公開時は学校の公式ロゴ・画像・最新のメニュー構成に差し替えてください
- 学校内の各リンクは、実際の樹徳高校サイトのURLを指しています

## ページ内容

- こんにゃく粉入りいちごクレープ（仮称）の紹介
- 実際の商品写真・仕込み写真・店舗写真
- 2026年12月12日(土)または13日(日)から1ヶ月間の期間限定販売（開始日は調整中）
- 価格700円（同じトッピングの通常メニューは750円）
- トッピング：こんにゃく粉入りクレープ生地、生クリーム、苺、チョコソース
- ヤツドキクレープの紹介、住所・営業時間・電話番号
- Instagram、Googleマップ、埋め込み地図へのリンク
- 樹徳高校から店舗方面への道案内動画（前半）
- アンケートへの導線
- デスクトップでのページ単位スクロール（画面が小さい場合と「視差効果を減らす」設定では通常スクロール）

商品名は検討中のため、ページ内では「（仮）」と「商品名：検討中」を併記しています。開始日が決まったら、販売期間の表記を確定してください。

店舗情報は桐生市公式ページを参照しています。営業時間・定休日は変更されることがあるため、来店前に最新情報をご確認ください。

## 道案内動画について

- `assets/videos/route-1.mp4` は、`IMG_0256.MOV` の前半（樹徳高校から桐生市街方面、信号待ちまで）を960×540に圧縮し、音声を外したものです
- `IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再共有されたら `assets/videos/route-2.mp4` として追加し、商品ページのダイアログに2本目を追加してください
- 音声トラックは含めていません（ページ側も `muted` 指定）
- 動画は `preload="none"` で掲載しているため、再生ボタンを押すまで本体は読み込まれません

## 公開範囲について

このサイトとGitHubリポジトリは公開設定です。ページURLを班内で共有できますが、URLを知る人だけに限定したアクセス制御はありません。また、Renderの公開ディレクトリはリポジトリルートのため、公開サイトには商品ページ以外の既存ページも含まれます。

## 更新ファイル

- `product/index.html` — 商品ページ
- `product-jutoku/index.html` — 学校ヘッダー・フッター付きの商品ページ複製
- `assets/product.css` — 商品ページ専用のスタイル（写真・動画ダイアログを含む）
- `assets/product.js` — ヘッダー演出、セクション連動ナビ、道案内動画ダイアログ
- `assets/photos/` — 商品・仕込み・店舗の写真（WebP＋JPEG）
- `assets/videos/route-1.mp4`、`route-1-poster.jpg` — 道案内動画（前半）とポスター
- `assets/brand.css`、`assets/brand.js` — 共通スタイルと表示演出
- `assets/jutoku-chrome.css`、`assets/jutoku-chrome.js` — 学校ヘッダー・フッターとモバイルメニュー
- `assets/jutoku/` — 学校ロゴ、ナビゲーション画像、フッター背景
- `assets/project-emblem.png` — サイトロゴ・アイコン
- `assets/strawberry-illustration.webp`、`assets/strawberry-illustration.png` — 苺のイラスト（WebP＋フォールバック）
- `assets/product-crepe.webp`、`assets/product-crepe.png` — アンケートページで使用する旧商品イメージ
- `share/konnyaku-site/` — 先生に共有する静的サイト一式（単体版商品ページ・アンケートは含めない）
- `share/build.sh` — 共有用フォルダとzipを作り直すスクリプト
- `share/README.md` — 共有・アップロード手順
- `share/README-for-teacher.txt` — 先生向け説明書の元ファイル
- `go/index.html` — ポスターQRの飛び先（リダイレクト専用。学校配布ZIPには含めない）

## ポスターQRの飛び先

ポスターのQRコードは、商品ページ本体ではなくリダイレクト専用の `/go/` を指す。

```text
https://konnyaku-ss.onrender.com/go/
```

- 現在は `https://konnyaku-ss.onrender.com/product-jutoku/` へ転送する
- 学校ページが公開されたら、`go/index.html` 内のURLを3か所とも学校ページのURLへ差し替える
- `product-jutoku/index.html` にはリダイレクトを入れない。学校配布用ZIPにそのまま入ってしまい、学校側のページが転送されてしまうため
- `share/build.sh` は `go/` をコピーしない（許可リスト方式）ので、ZIPには含まれない
- 印刷前にRenderへデプロイし、`/go/` が開くことを確認する
