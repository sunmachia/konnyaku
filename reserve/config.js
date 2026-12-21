/*
 * e-konnyaku クレープ事前予約の設定
 *
 * 仮データで動かしています。正式な日程・定員が決まったら、
 * このファイルと firestore.rules の「クレープ事前予約」の値
 * （販売日・時間枠・1枠の定員・1回の最大数量・締切）を同じ値にそろえ、
 * reserve/index.html の案内文も必要に応じて更新してください。
 *
 * Firebase の設定値は公開前提の値です。秘密鍵や管理用パスワードは書かないでください。
 */
window.KONNYAKU_RESERVE_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyCh69erpvxUwluITgSP8UpqxQFFsHD75qM',
    authDomain: 'konnyaku-survey.firebaseapp.com',
    projectId: 'konnyaku-survey',
    storageBucket: 'konnyaku-survey.firebasestorage.app',
    messagingSenderId: '338206365156',
    appId: '1:338206365156:web:292daaa673846708f3e3f1'
  },

  // 販売日（YYYY-MM-DD）。2027年1月18日(月)〜22日(金)の平日5日間。
  saleDates: [
    '2027-01-18',
    '2027-01-19',
    '2027-01-20',
    '2027-01-21',
    '2027-01-22'
  ],
  // 受取時間枠（5分ごと）。13:00〜13:20。
  slots: ['13:00', '13:05', '13:10', '13:15', '13:20'],

  slotCapacity: 4,      // 1枠あたりの予約可能数（仮）
  maxQuantity: 4,       // 1回の予約で注文できる数
  deadlineDaysBefore: 1, // 販売日の何日前の日いっぱいまで受け付けるか（前日23:59まで）
  priceYen: 700,        // 参考表示用。支払いは当日の販売ブースのみで、サイト内決済はしません。

  // 予約できる学校アカウントのドメイン（@より後ろ）。
  // このドメインのメールアドレスだけがログイン・予約できます。
  emailDomain: 'jutoku.ed.jp',
  // ログインリンクの再送を待つ時間（ミリ秒）。
  loginCooldownMs: 60000,

  productName: 'もちもちいちごクレープ',
  // 校内販売向けの受取場所・連絡先。住所や電話番号は必要に応じて入力してください。
  pickupName: '校内販売ブース',
  pickupAddress: '',
  contactPhone: '',
  contactNote: '予約の変更・キャンセルは、e-konnyaku の販売担当者までご連絡ください。',

  // この端末のマイページに保存する予約控えのキー。
  storageKey: 'e-konnyaku.reservations.v1',

  // 仮データであることを画面に出す文言。正式公開時は空文字にしてください。
  draftNotice: '現在は仮の日程・枠で表示しています。正式な販売案内ではありません。'
};
