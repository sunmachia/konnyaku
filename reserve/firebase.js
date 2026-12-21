/*
 * 予約ページ用の Firebase 初期化ヘルパーです。
 *
 * reserve/index.html と reserve/admin/index.html の両方で、
 * Firebase SDK → config.js → このファイル の順に読み込みます。
 */
(function () {
  'use strict';

  var config = (window.KONNYAKU_RESERVE_CONFIG || {}).firebase || {};
  var appInstance = null;
  var dbInstance = null;
  var authInstance = null;

  function isConfigured() {
    return Boolean(
      config.apiKey &&
      config.authDomain &&
      config.projectId &&
      config.appId &&
      window.firebase
    );
  }

  function getApp() {
    if (!isConfigured()) {
      throw new Error('Firebaseの設定がまだ入っていません。');
    }
    if (!appInstance) {
      appInstance = window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(config);
    }
    return appInstance;
  }

  function getDb() {
    if (!dbInstance) {
      getApp();
      dbInstance = window.firebase.firestore();
    }
    return dbInstance;
  }

  function getAuth() {
    if (!authInstance) {
      getApp();
      authInstance = window.firebase.auth();
    }
    return authInstance;
  }

  function serverTimestamp() {
    return window.firebase.firestore.FieldValue.serverTimestamp();
  }

  window.KONNYAKU_RESERVE_FIREBASE = {
    isConfigured: isConfigured,
    getApp: getApp,
    db: getDb,
    auth: getAuth,
    serverTimestamp: serverTimestamp,
    config: config
  };
})();
