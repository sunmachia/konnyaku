# こんにゃくで、群馬をおいしく。 | 群馬こんにゃくプロジェクト

群馬の名産こんにゃくを使って農家の方を間接的に支援し、群馬を盛り上げる探究プロジェクトのサイトです。

- 公開サイト: Render Static Site
- 技術: HTML + CSS + バニラJavaScript
- ビルド不要の静的サイト
- 商品: もちもちいちごクレープ。販売店はヤツドキクレープ。2026年12月13日(日)〜2027年1月31日(日)、700円（通常750円）で販売予定

## 開発

```bash
python3 -m http.server 8000 --directory .
# http://localhost:8000
```

## デプロイ（Render）

- Build Command: （空欄）
- Publish Directory: `.`

## 構成

- `index.html` — プロジェクト紹介サイト
- `product/index.html` — 商品ページ（Render公開用。学校用は `share/build.sh` で生成）
- `survey/index.html` — クレープの感想アンケート（回答・確認・送信完了）
- `survey/config.js` — Firebaseの設定、再回答の制限時間、全件削除の開始日
- `survey/firebase.js` — Firebaseの初期化をまとめるヘルパー
- `survey/questions.js` — 回答画面と管理画面で共有する設問定義
- `survey/survey.js` — 回答画面の描画・入力チェック・確認・Firestoreへの送信
- `survey/admin/index.html` — 管理者向けの回答レポート（ログイン・グラフ・自由記述・CSV・回答一覧）
- `survey/admin/admin.js` — 管理画面の認証、Firestoreの購読、グラフ描画、期間フィルター、削除
- `reserve/index.html` — e-konnyaku クレープ事前予約フォーム（学校アカウントでログイン・直リンク用・noindex）
- `reserve/config.js` — 予約の販売日・受取時間枠・定員・ログインを許可する学校ドメイン・Firebase設定
- `reserve/firebase.js` — 予約ページ用のFirebase初期化
- `reserve/auth.js` — 学校アカウント（メールリンク）ログインの共通処理
- `reserve/reserve.js` — ログイン確認、空き状況の取得、入力チェック、確認、Firestoreへの予約送信、この端末の予約控え保存
- `reserve/mypage/index.html` — e-konnyaku マイページ（学校アカウントの予約控え・この端末の控え・キャンセル連絡文コピー・直リンク用・noindex）
- `reserve/mypage/mypage.js` — 予約控えの表示・コピー・端末内控えの削除（ログイン中は自分の予約をFirestoreから取得）
- `reserve/admin/index.html` — e-konnyaku 予約管理画面（ログイン・日別集計・一覧・受取済み・キャンセル・CSV）
- `reserve/admin/admin.js` — 予約管理の認証、Firestoreの購読、集計、操作
- `assets/reserve.css` — 予約ページ専用のデザイン（1画面1ステップ・読み込み／画面切り替え時の回転ローダー・チケット風カード）
- `assets/reserve-mypage.css` — マイページ専用のデザイン
- `assets/reserve-admin.css` — 予約管理画面専用のデザイン
- `firestore.rules` — Firestoreのセキュリティルール
- `firebase.json` — Firestoreルールをデプロイするための設定
- `FIREBASE_SETUP.md` — Firebaseプロジェクトの作成から公開までの手順
- `calc/index.html` — 店舗スタッフ向けのこんにゃく液計算（直リンク専用・noindex）
- `gas/Code.gs` — 回答保存＋管理集計API（Google Apps Script）
- `gas/README.md` — GASのデプロイ・パスワード設定・運用の手順
- `assets/brand.css` — 共通デザイン（シンプルで見やすいポップなブランド表現）
- `assets/brand.js` — 控えめなスクロール表示アニメーション
- `assets/product.css` — 商品ページ専用のレイアウト・装飾
- `assets/product.js` — 商品ページのヘッダー演出とナビゲーション
- `assets/survey.css` — アンケート回答画面専用の水色・水彩デザイン
- `assets/survey-admin.css` — 管理画面専用のデザイン
- `assets/product-crepe.webp` — 旧商品イメージ（アンケートページで使用。WebP、PNGフォールバックあり）
- `assets/strawberry-illustration.webp` — 苺のイラスト（WebP、PNGフォールバックあり）
- `assets/crepe-illustration.svg` — プロジェクト紹介ページのクレープイラスト
- `assets/logos/` — ヤツドキクレープのロゴ（商品ページのコラボ帯で使用）
- `assets/ogp/` — SNS・検索向けのOGP画像（1200×630、プロジェクト・商品・アンケート）
- `sitemap.xml` — Renderサイトのサイトマップ（画像情報つき）
- `assets/photos/` — 商品・仕込み・店舗・通常メニューの写真（WebP＋JPEGフォールバック、撮影時の向きを補正済み）
- `assets/videos/route.mp4` — 店舗までの道案内動画（960×540に圧縮・音声あり）
- `assets/videos/route-poster.jpg` — 道案内動画のポスター画像
- `share/product-jutoku/` — 学校サイト用の商品ページ一式（`share/build.sh` で生成。商品ページと必要画像だけを含む。容量が大きいためGit管理外）
- `share/build.sh` — 学校用フォルダとzipを作り直すスクリプト
- `go/index.html` — ポスターQRの飛び先（現在はRenderの商品ページへ転送）
- `404.html` — ページが見つからないときの案内
- `robots.txt` — 検索エンジン向け設定（管理画面は除外）

## アンケートの仕組み

```text
QRコード → /survey/ で回答
        → 確認画面
        → ブラウザからFirestoreへ直接保存
        → /survey/admin/ で集計を確認
```

- 回答は全8問（うち性別は任意）＋任意の自由記述。所要時間は約2分で、氏名や連絡先は入力しません。
- 店舗・商品ごとのリンク分岐はせず、回答用URLは `/survey/` の1つだけです。
- 回答はブラウザから Cloud Firestore に直接保存します。GASの応答を待たないため、送信完了までの待ち時間を短くできます。
- 管理画面 `/survey/admin/` は Firebase Authentication（メール／パスワード）で保護されています。集計結果は一般公開しません。
- 管理画面では、期間フィルター（すべて・今日・7日・30日）、味の平均、また食べたい割合、設問別グラフ、日別推移、自由記述の検索、CSVダウンロード、回答1件ずつの削除を利用できます。リアルタイム更新にも対応しています。
- 全件削除ボタンは 2027-03-01 以降に表示されます。CSVを保存してから実行してください。
- Firebaseの設定が空のときは、移行前のGAS（`gasEndpoint`）へ送信します。設定手順は `FIREBASE_SETUP.md` を参照してください。

### 初回設定

1. `FIREBASE_SETUP.md` の手順に沿って、Firebaseプロジェクト・Firestore・Authenticationを準備する
2. Webアプリの設定値を `survey/config.js` の `firebase` に貼り付ける
3. `firestore.rules` をFirebaseに反映する
4. `admins/{UID}` に管理者2人のUIDを登録する
5. `/survey/` からテスト回答を送信し、Firestoreと `/survey/admin/` で確認する

### 予約の仕組み（e-konnyaku・仮データ）

`e-konnyaku` は、群馬こんにゃくプロジェクトの探究活動の一環として運営するクレープ事前予約サービスの名前です。公開予約ページは `/reserve/`、予約控えのマイページは `/reserve/mypage/`、管理画面は `/reserve/admin/` です。

```text
QR・直リンク → /reserve/ で学校のメールアドレスにログインリンクを送り、届いたリンクをタップ
             → 「受取日 → 受取時間 → 数量・名前 → 確認」を1画面ずつ切り替えて入力
             → 確認画面で予約を確定
             → Firestoreへトランザクションで予約作成＋枠の残数更新＋1日1件の記録
             → 予約完了画面で予約番号を表示し、この端末のマイページへも控えを保存
             → /reserve/mypage/ で控えの確認・キャンセル連絡文のコピー（ログイン中は別端末でも表示）
             → /reserve/admin/ で予約一覧・受取済み・キャンセル・CSVを確認
```

- ログインは学校のGoogleアカウントドメイン（既定 `@jutoku.ed.jp`、`reserve/config.js` の `emailDomain`）のメールアドレスだけに限定します。Firebase Authentication のメールリンク（パスワードなし）でログインし、画面側に加えて `firestore.rules` でもドメイン一致・メール確認済み・`uid` の一致を検証します。校外からはログインできません。
- 現在の仮データ：販売日は2027年1月18日(月)〜22日(金)の平日5日間、受取枠は13:00〜13:20の5分ごと（5枠）、1枠4個、1回の予約で4個まで、締切は各販売日の前日23:59です。同じアカウントは1日1件まで予約できます（1回の予約で4個まで、名前は呼び出し用に必須）。
- 校内販売向けに、お支払いは当日の販売ブースのみで、サイト内では決済しません。受取時間に販売ブースで予約番号をお伝えください。アレルギー（小麦・卵・乳・大豆・やまいも）の案内も予約画面に表示します。受取場所名・住所・連絡先・連絡文は `reserve/config.js` の `pickupName` / `pickupAddress` / `contactPhone` / `contactNote` で変更できます（空欄なら画面に表示しません）。
- 予約データは `reserveReservations/{予約ID}`（`uid`・メールアドレス・お名前・予約番号など）、1日1件の管理は `reserveUserDays/{uid_日付}`、枠の残数は `reserveSlots/{日付_時間}` に保存します。残数カウンターだけは空き状況表示のため公開し、予約データは管理者とログイン中の本人だけが読めます。
- 予約作成・枠の残数更新・1日1件の記録・`reserveUserDays` の作成は同一トランザクションで行い、`firestore.rules` で整合と定員・上限・重複を検証します。管理画面でキャンセルすると、枠の残数と `reserveUserDays` を同じトランザクションで戻します。
- 管理画面はアンケート管理と同じ管理者アカウント（Firebase Authentication＋`admins/{UID}`）を使います。予約一覧とCSVにメールアドレスを表示します。ログインなしで画面を確認する場合は `/reserve/admin/?demo=1` を開きます。
- マイページは、ログイン中は学校のアカウントに紐づく自分の予約だけをFirestoreから取得して表示するため、別の端末・ブラウザでも控えを確認できます。未ログイン時は、予約完了時にブラウザの `localStorage` へ保存した控えだけを表示します。端末内の控えの削除はブラウザ内の記録を消すだけで、予約のキャンセルは完了しません。キャンセル・変更は販売担当者へご連絡いただく案内と、予約番号・内容入りの連絡文をコピーする機能を用意しています。保存キーは `reserve/config.js` の `storageKey` です。
- 予約ページ・マイページ・管理画面は検索結果に出さないよう `noindex,nofollow` にし、通常のナビゲーションやサイトマップには載せていません（直リンク運用）。正式に案内するときに各ページの `robots` を変更してください。
- 日程・時間枠・定員・最大数量・許可する学校ドメインを変えるときは、`reserve/config.js` と `firestore.rules`（`firestore-rules.txt` も同じ内容）の値をそろえてください。`reserve/index.html` の概要や `reserve/reserve.js` の案内文、`privacy/index.html` の予約に関する記載もあわせて見直してください。仮データの案内バナーは `draftNotice` を空文字にすると消えます。
- 予約を有効にするには、Firebase Console で Authentication のメールリンク（Email link）を有効化し、承認済みドメインに公開URLのドメインを追加したうえで、`firebase deploy --only firestore:rules` で予約用のルールを反映してください。未反映のまま予約すると、ログインや予約の送信、管理画面の読み込みが権限エラーになります。

### 設問を変更するとき

`survey/questions.js`、`gas/Code.gs` の `QUESTIONS`、`firestore.rules` の選択肢リストを同じID・値にしてください。どれか1つだけ変更すると、保存や集計が正しく行えません。既存の回答がある場合は、データを退避してから切り替えてください。

## 更新するとき

- **活動記録**: `index.html` の「活動記録」セクションを更新する
- **フェーズ**: 商品ページとプロジェクト紹介ページの表記を揃えて更新する
- **商品情報**: `product/index.html` に、商品名・販売期間・価格・トッピングを反映する。商品名は「もちもちいちごクレープ」で確定
- **共有用ファイル**: 更新後は `./share/build.sh` で `share/product-jutoku/` とzipを作り直す
- **アンケート**: 設問は `survey/questions.js`、`gas/Code.gs`、`firestore.rules` を更新する。Firebaseのルールは `firebase deploy --only firestore:rules` で反映する
- **予約**: 日程・時間枠・定員・最大数量・ログインを許可する学校ドメインは `reserve/config.js` と `firestore.rules`（`firestore-rules.txt` も同じ内容）をそろえて更新する。Firebaseのルールは `firebase deploy --only firestore:rules` で反映する。メールリンクの有効化と承認済みドメイン追加も必要
- **こんにゃく液計算**: `calc/calc.js` の `SERVING_BATTER_G`（90g）、`LIQUID_RATIO`（5%）、`POWDER_G` / `WATER_G`（8g / 120g）を変更する。商品ページからはリンクせず、`/calc/` の直リンクで使用する
- **SNS**: アカウントが決まったら「今後の予定」にリンクを追加する
- **OGP・SEO**: `index.html`・`product/index.html`・`survey/index.html`・`privacy/index.html` にOGP・canonical・構造化データを設定済み。OGP画像を差し替えるときは `assets/ogp/` のJPG（1200×630）を更新する。学校用ページでは `./share/build.sh` が canonical・OGP・商品構造化データ・パンくずを学校URLへ差し替える

## 検索・SNSでの見え方

Google検索結果の画像・サイトリンク（下に並ぶページ内リンク）・説明文は、Googleが自動で決めるため、こちらから直接指定できません。一方で、画像やページ構成をGoogleに伝える情報はこちらで用意できます。

- **OGP・Twitter Card**: SNSでURLを共有したときに画像つきで表示されるよう、ページごとに1200×630のOGP画像を設定している
- **robots meta**: `max-image-preview:large` を指定し、Googleが大きな画像プレビューを使えるようにしている
- **構造化データ（JSON-LD）**:
  - トップ: `WebSite`・`Organization`（サイト名の認識を助ける）
  - 商品ページ: `Product`・`Offer`（価格・販売期間・販売店）・`BreadcrumbList`
  - アンケート: `WebPage`
- **パンくず・ページ内リンク**: 商品ページにセクション区切りのナビゲーション、スマホ用の固定ページ内リンク（商品・お店・アンケート）を追加
- **サイトマップ**: Renderは `/sitemap.xml`（画像情報つき）。`robots.txt` から参照している。学校用ページは `share/build.sh` が `sitemap.xml` を生成する

学校サイトのページ（`https://www.jutoku.ed.jp/high/product-jutoku/`）については、学校サイト全体のトップページ・`sitemap.xml`・`robots.txt` はこちらの管理外です。学校の検索担当者がGoogle Search Consoleを使える場合は、学校用の `sitemap.xml` を登録すると発見されやすくなります。

## メモ

- 商品ページの商品写真・仕込み写真・店舗写真・通常メニューは、提供された写真をトリミングし、WebP＋JPEGで書き出しています。元データは容量が大きいため `source-media/`（Git管理外）に置いています。
- 店舗までの道案内動画は、完成版動画を960×540に圧縮した `assets/videos/route.mp4` を使用しています。一本にまとめ、音声も含めています。以前の前半・後半動画（`IMG_0256.MOV`、`IMG_0257.MOV`）は削除しました。
- チームの顔写真は公開サイトおよびGitHubから削除し、元データのみ `source-media/photos/team-crepe.JPG`（Git管理外）に保管しています。
- 商品ページを学校サーバーへ移すときは、`./share/build.sh` で作った `share/product-jutoku/` をそのまま使えます。zipは `share/product-jutoku.zip` です。
- 店舗スタッフ向けのこんにゃく液計算は `calc/` です。商品ページやアンケートからはリンクせず、`/calc/` の直リンクで使用します。`robots.txt` と `noindex` で検索対象外にしています。
- スクロール演出はOSの「視差効果を減らす」設定が有効な場合、自動的に停止します。
- 商品ページは、デスクトップの十分な高さがある画面で1セクションずつ止まるスクロールになります。小さい画面や「視差効果を減らす」設定では通常のスクロールになります。
- アンケートの回答には、個人が特定される情報を書かないよう画面上で注意を促しています。自由記述を外部へ共有するときは、内容を確認してください。
