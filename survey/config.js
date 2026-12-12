/*
 * アンケートの送信先・表示設定
 *
 * Firebaseを使う場合は、下の firebase にWebアプリの設定値を入れてください。
 * Firebase Console → プロジェクトの設定 → マイアプリ → ウェブアプリ で確認できます。
 * 設定値そのものは秘密情報ではありません（公開前提の値です）。
 *
 * Firebaseの設定が空の場合は、移行前のGAS（gasEndpoint）へ送信します。
 * 移行が完了したら gasEndpoint は空にしても問題ありません。
 */
window.KONNYAKU_SURVEY_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyCh69erpvxUwluITgSP8UpqxQFFsHD75qM',
    authDomain: 'konnyaku-survey.firebaseapp.com',
    projectId: 'konnyaku-survey',
    storageBucket: 'konnyaku-survey.firebasestorage.app',
    messagingSenderId: '338206365156',
    appId: '1:338206365156:web:292daaa673846708f3e3f1'
  },
  // 同じブラウザからの連続回答を止める時間（時間）。0で無効。
  repeatLockHours: 48,
  surveyVersion: '2026-12-12',
  adminAutoRefreshSeconds: 30,
  // 全件削除ボタンを表示し始める日時（日本時間）。
  bulkDeleteFrom: '2027-03-01T00:00:00+09:00',
  // 移行前のGAS。切り戻し用に残しています。Firebase設定後は使われません。
  gasEndpoint: 'https://script.google.com/macros/s/AKfycbxZNFNCPssD02y4pQoGirCiMem81NU0PtUO57_v8UP6ll9sDIQ5KHW1gHcU1ct3wyB4cA/exec'
};
