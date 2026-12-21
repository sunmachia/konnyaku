# Firebase 設定手順

アンケートの回答を Google Apps Script（GAS）から Firebase の Cloud Firestore へ移すための手順です。
クレジットカードは登録せず、Spark プランの無料枠だけで動かします。

> このリポジトリのコードは Firebase の設定値が空のとき、移行前の GAS へ送信します。
> 設定を入れた時点で Firestore に切り替わります。GAS は切り戻し用に残しています。

## 0. 先に決まっていること

- Firebase プロジェクトの所有者は、依頼者の個人 Google アカウントでよい（2026-12-12 決定）。
- クレジットカード・請求先は登録しない。Blaze プラン、Cloud Functions は使わない。
- Firestore は東京リージョン（`asia-northeast1`）にデフォルトデータベースを1つだけ作る。
- 管理者はメールアドレス／パスワード方式で2アカウント。公開の新規登録画面は作らない。
- 全件削除ボタンは 2027-03-01 以降に表示する（`survey/config.js` の `bulkDeleteFrom`）。

## 1. Firebase プロジェクトを作る

1. <https://console.firebase.google.com/> を開き、個人の Google アカウントでログインする。
2. 「プロジェクトを作成」を選ぶ。
3. プロジェクト名を決める（例：`konnyaku-survey`）。Google Analytics は初回は不要なのでオフでよい。
4. 作成後、左下などに「Spark プラン」と表示されていることを確認する。
5. 画面の案内でクレジットカードを求められても登録しない。Firestore と Authentication は Spark の範囲で使える。

## 2. Web アプリを登録して設定値をコピーする

1. プロジェクトの「設定」→「全般」→「マイアプリ」で、ウェブアプリ（`</>`）を追加する。
2. アプリ名は `konnyaku-survey-web` など。
3. 表示される `firebaseConfig` の値を、`survey/config.js` の `firebase` に貼り付ける。

```js
firebase: {
  apiKey: '...',
  authDomain: '....firebaseapp.com',
  projectId: '...',
  storageBucket: '....appspot.com',
  messagingSenderId: '...',
  appId: '...'
}
```

この設定値は秘密情報ではありません。公開サイトに置いてよい値です。
管理用のパスワードや秘密鍵は絶対に `config.js` に書かないでください。

## 3. Firestore データベースを作る

1. 「構築」→「Firestore Database」→「データベースを作成」。
2. モードは「本番環境」を選ぶ（テストモードにしない）。
3. リージョンは `asia-northeast1`（東京）を選ぶ。
4. 作成後、`responses` コレクションは最初の回答送信時に自動作成される。手動作成は不要。

> Firestore のリージョンは作成後に変更できません。
> 既定のデータベースがすでにある場合は、作り直さずにそのまま使ってください。

## 4. 管理者ログインを有効にする

1. 「構築」→「Authentication」→「始める」。
2. 「Sign-in method」で「メール / パスワード」を有効にする。
3. 「Users」タブで「ユーザーを追加」を2回行い、管理者2人のメールアドレスとパスワードを登録する。
   - 1人目：依頼者のメイン
   - 2人目：信頼できる予備
4. 追加したユーザーの `User UID` をコピーする。

### 管理者の許可リストを作る

Firestore の「データ」で、次のように `admins` コレクションを作る。

```text
admins/{UID}
  email: "admin@example.com"
```

- ドキュメント ID は、Authentication の `User UID` をそのまま使う。
- フィールドは `email`（文字列）だけでよい。値は管理用の連絡用。
- 2人分とも登録する。
- このドキュメントがない UID は、回答の閲覧・削除ができない。

> 公開の新規登録画面は作りませんが、メール／パスワードの仕組み上、API からアカウントを作ること自体は可能です。
> 回答への権限は `admins/{UID}` の有無だけで決まるため、勝手に作られたアカウントでは何も読めません。

## 4.5 学校アカウントのメールリンクログインを有効にする

e-konnyaku の予約ページ・マイページは、学校のメールアドレス（`@jutoku.ed.jp`）に
ログイン用リンクを送る「メールリンク（パスワードなし）」方式を使います。
Google ログインは学校側の管理者ブロックで止まることがあるため使いません。

1. 「構築」→「Authentication」→「Sign-in method」。
2. 「メール / パスワード」の編集画面を開く。
3. 同じ画面にある「メールリンク（パスワードなしでログイン）」を有効にする。
   - 「メール / パスワード」自体は管理画面用に残す。
4. 「テンプレート」→「メールアドレス認証」のリンク文面は、必要に応じて e-konnyaku 向けに調整する。
5. 「Settings」→「Authorized domains」に、公開ドメイン（Render）と `localhost` があることを確認する。

> リンクを受け取れるのは `reserve/config.js` の `emailDomain` で指定したドメインだけです。
> 画面側の入力補助に加えて、`firestore.rules` の `isSchoolAccount()` でも
> ドメイン一致・メール確認済み（`email_verified`）を検証します。
> ドメインを変えるときは `reserve/config.js` と `firestore.rules`（`firestore-rules.txt`）を両方更新してください。

> 送信元は Firebase の標準アドレス（例：`noreply@konnyaku-survey.firebaseapp.com`）です。
> 学校の受信環境によっては迷惑メール扱いになることがあるため、実運用前に学校アカウントへ
> 実際にメールが届くか、リンクからログインできるかを確認してください。
> メールが届かない場合は、学校の ICT 担当に Firebase の送信元アドレスの許可を相談してください。

## 5. セキュリティルールを反映する

このリポジトリの `firestore.rules` を Firebase に反映します。

### 方法 A：Firebase CLI を使う

```bash
npm install -g firebase-tools
firebase login
cd /workspaces/konnyaku
firebase use --add          # 作成したプロジェクトを選ぶ
firebase deploy --only firestore:rules
```

`firebase use --add` を実行すると、選択したプロジェクトが `.firebaserc` に保存されます（このファイルは自動生成されるため、リポジトリには含めていません）。

### 方法 B：コンソールに貼る

1. 「Firestore Database」→「ルール」タブ。
2. `firestore.rules` の内容を貼り付けて「公開」。

ルールの要点：

- 未ログインの回答者は `responses` の新規作成・再送だけ可能。
- 回答の読み取り・削除は `admins/{UID}` に登録された管理者だけ。
- 回答の項目名・型・選択肢・文字数はルールで検証する。
- `admins` はクライアントから書き換えられない。
- クレープ事前予約用に、次のルールも含みます。
  - `reserveReservations`：ログインした学校アカウント（`@jutoku.ed.jp`・メール確認済み）だけが新規作成でき、`uid` と `email` がログイン情報と一致することを検証する。読み取りは管理者と本人だけ。
  - `reserveUserDays`：`reserveReservations` と同じトランザクションで `reserveUserDays/{uid}_{日付}` を作り、1人1日1件を強制する。管理者がキャンセルしたときだけ削除する。
  - `reserveSlots`：空き数カウンターのみ公開読み取り。予約作成と同じトランザクションでの更新であることと、管理者キャンセル時の残数戻しを検証する。
- 販売日・時間枠・定員・許可する学校ドメインを変えたときは、`reserve/config.js` とルールの値をそろえてください。

## 6. 公開ドメインを Authentication に追加する

1. 「Authentication」→「Settings」→「Authorized domains」。
2. Render の公開ドメイン（例：`konnyaku.onrender.com`）を追加する。
3. ローカル確認用に `localhost` が入っていることも確認する。
4. メールリンクの遷移先として使うため、予約ページを配信するドメインがすべて登録されていることを確認する
   （未登録だと `auth/unauthorized-continue-uri` や `auth/unauthorized-domain` で失敗します）。

## 7. 動作確認

1. ローカルで `python3 -m http.server 8000 --directory .` を起動する。
2. `http://localhost:8000/survey/` を開き、回答を送信する。
3. Firebase Console の Firestore で `responses` に1件追加されていることを確認する。
4. `http://localhost:8000/survey/admin/` を開き、管理者メールとパスワードでログインする。
5. 回答数・グラフ・自由記述・回答一覧・CSV を確認する。
6. 回答一覧の「削除」でテスト回答を1件消せることを確認する。
7. 同じブラウザで48時間以内に再回答しようとすると、案内が出て止まることを確認する。
   - 動作確認中に何度も送りたい場合は、`survey/config.js` の `repeatLockHours` を一時的に `0` にする。
8. ブラウザの開発者ツールで、回答送信が GAS ではなく Firestore へ行っていることを確認する。

### e-konnyaku 予約の動作確認

1. `http://localhost:8000/reserve/` を開き、ログイン画面（STEP 0）で学校のメールアドレスの `@` より前を入力する。
2. 届いたメールのリンクを開き、予約フォームに進めることを確認する。
3. 受取日 → 受取時間 → 数量・名前 → 確認の順に進み、名前が必須になっていること、アレルギー案内が表示されることを確認する。
4. 予約を確定し、完了画面で予約番号が表示されること、Firestore の `reserveReservations` に `uid`・`email` が入ること、`reserveSlots` の `reserved` が増えること、`reserveUserDays/{uid}_{日付}` ができることを確認する。
5. 同じ日に2件目を予約しようとすると「この日はすでに予約済みです」と表示されることを確認する。
6. `http://localhost:8000/reserve/mypage/` をログイン状態で開き、自分の予約が表示されることを確認する。別ブラウザ・シークレットウィンドウで同じアカウントにログインしても表示されること、未ログインではこの端末の控えだけが表示されることを確認する。
7. `http://localhost:8000/reserve/admin/` で予約一覧にメールアドレスが表示され、CSV にもメールアドレス列が入ることを確認する。テスト予約をキャンセルすると枠の残数が戻り、`reserveUserDays` が削除されることを確認する。

### 無料枠の確認

Spark プランの Firestore は、目安として1日あたり読み取り50,000件、書き込み20,000件、削除20,000件、保存1GiBです。
管理画面は `onSnapshot`（差分購読）にしているため、開きっぱなしでも回答が増えた分だけ読み取ります。
それでも上限が気になる場合は、管理画面の「リアルタイム更新」をオフにして、必要なときだけ「更新」を押してください。

## 8. 切り替えと切り戻し

- Firebase の設定を入れると、回答画面は自動で Firestore に送信する。
- 管理画面は Firebase Authentication が必須になる。
- 問題があれば `survey/config.js` の `firebase` を空に戻すと、回答画面は GAS に戻る。
- 管理画面は Firebase 前提なので、GAS 版に戻す場合は `git revert` でこの変更を戻す。

## 9. 運用メモ

- 管理者を増やすとき：Authentication にユーザー追加 → UID を `admins/{UID}` に追加。`exists()` で認識されない場合は、`firestore.rules` の `isAdmin()` にもUIDを追加して再公開する。
- 管理者を外すとき：`admins/{UID}` を削除 → Authentication のユーザーを無効化または削除。
- 回答の全件削除：2027-03-01 以降に管理画面の「全件削除」が表示される。実行前に CSV を保存する。
- 回答データの自動削除はしない。クレープ予約のデータとログインに使ったメールアドレスは、販売期間終了後に速やかに削除する（`reserveReservations`・`reserveUserDays` を削除）。
- App Check（reCAPTCHA v3）は初回未導入。自動投稿が問題になった場合に、無料条件を確認して追加する。
- プライバシーポリシー（`privacy/index.html`）の保存先・保持期間・問い合わせ先を、公開前に確認する。
- 個人の学校メールを問い合わせ先にする場合は、掲載の許可を学校に確認する。

## 10. うまくいかないとき

### 管理画面で「管理者の許可リストに未登録です」と出る

ログイン自体は成功していますが、そのアカウントの UID が `admins` にない状態です。

1. Firebase Console の左上で、プロジェクトが `konnyaku-survey` になっているか確認する。
2. 「構築」→ **Firestore Database**（Realtime Database ではない）→「データ」を開く。
3. `admins` コレクションの中に、ドキュメントIDが**ログイン中のUIDと完全に一致**するドキュメントがあるか確認する。
   - 画面に出ているUIDをそのまま使う。前後の空白や改行を入れない。
   - ドキュメントを「自動ID」で作ってしまった場合は、いったん削除してUIDをIDにして作り直す。
4. ドキュメントの中身は `email`（文字列）だけでよい。
5. 管理画面の「更新」を押す。それでもだめならページを再読み込みしてログインし直す。

UIDは Authentication → Users の「UID」列でも確認できます。ログインに使ったメールアドレスの行を見てください。

### 管理画面で「セキュリティルールが最新か確認してください」と出る

`admins/{UID}` は存在するのに回答を読めない状態です。Firestore の「ルール」タブで、`firestore-rules.txt` の内容が「公開済み」になっているか確認してください。別のプロジェクトや Realtime Database のルールを編集している可能性もあります。

### 予約ページで「ログインリンクを送れない」または権限エラーになる

1. Authentication →「Sign-in method」で「メール / パスワード」内の「メールリンク」が有効か確認する（`auth/operation-not-allowed`）。
2. Authentication →「Settings」→「Authorized domains」に、開いているドメインが登録されているか確認する（`auth/unauthorized-continue-uri`）。
3. 予約・マイページで `permission-denied` になる場合は、Firestore のルールが最新の `firestore.rules` になっているか確認する。
4. ログインはできるのに予約だけ拒否される場合は、学校のメールアドレスが `@jutoku.ed.jp` で、メール確認済みになっているか確認する。
5. メールが届かない場合は、迷惑メールフォルダを確認し、学校の ICT 担当に `noreply@konnyaku-survey.firebaseapp.com` からのメール受信可否を相談する。

### 回答の送信が `permission-denied` になる

ルールが未公開、または回答の形式がルールと一致していません。まず「ルール」タブで公開済みか確認し、それでも直らない場合はブラウザの開発者ツールに出るエラーを確認してください。
