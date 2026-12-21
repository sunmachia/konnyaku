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
- クレープ事前予約用に `reserveReservations`（予約者情報・管理者のみ読み取り）と `reserveSlots`（空き数カウンター・公開読み取り）のルールも含みます。予約作成と枠カウンター更新は同一トランザクションであることを検証します。販売日・時間枠・定員を変えたときは `reserve/config.js` とルールの値をそろえてください。

## 6. 公開ドメインを Authentication に追加する

1. 「Authentication」→「Settings」→「Authorized domains」。
2. Render の公開ドメイン（例：`konnyaku.onrender.com`）を追加する。
3. ローカル確認用に `localhost` が入っていることも確認する。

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
- 回答データの自動削除はしない。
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

### 回答の送信が `permission-denied` になる

ルールが未公開、または回答の形式がルールと一致していません。まず「ルール」タブで公開済みか確認し、それでも直らない場合はブラウザの開発者ツールに出るエラーを確認してください。
