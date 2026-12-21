/*
 * e-konnyaku 予約のログイン共通処理（学校アカウント・メールリンク）
 *
 * reserve/index.html と reserve/mypage/index.html で使います。
 * Firebase SDK → config.js → firebase.js → このファイル の順に読み込みます。
 *
 * ログインできるのは config.emailDomain（既定 jutoku.ed.jp）の
 * メールアドレスだけです。画面側の判定に加えて、Firestore のルールでも
 * 同じドメインとメール確認済みを検証しています。
 */
(function () {
  'use strict';

  var config = window.KONNYAKU_RESERVE_CONFIG || {};
  var firebaseClient = window.KONNYAKU_RESERVE_FIREBASE || null;
  var domain = String(config.emailDomain || 'jutoku.ed.jp').replace(/^@+/, '').toLowerCase();
  var emailStorageKey = 'e-konnyaku.signInEmail.v1';
  var listeners = [];
  var currentUser = null;
  var ready = false;
  var initStarted = false;
  var lastSignOutReason = '';

  function isAvailable() {
    return Boolean(
      firebaseClient
      && typeof firebaseClient.isConfigured === 'function'
      && firebaseClient.isConfigured()
    );
  }

  function getAuth() {
    return firebaseClient.auth();
  }

  function domainSuffix() {
    return '@' + domain;
  }

  function normalizeLocal(value) {
    var text = String(value == null ? '' : value).trim().toLowerCase();
    if (text.indexOf('@') !== -1) text = text.split('@')[0];
    return text.replace(/[^a-z0-9._-]/g, '');
  }

  function fullEmail(localPart) {
    var local = normalizeLocal(localPart);
    return local ? local + '@' + domain : '';
  }

  function isSchoolEmail(email) {
    var value = String(email == null ? '' : email).trim().toLowerCase();
    if (!value) return false;
    var at = value.lastIndexOf('@');
    if (at <= 0) return false;
    return value.slice(at + 1) === domain;
  }

  function notify() {
    listeners.slice().forEach(function (fn) {
      try {
        fn(currentUser, lastSignOutReason);
      } catch (error) {
        // 画面側のエラーでログイン処理を止めない
      }
    });
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    if (ready) fn(currentUser, lastSignOutReason);
    return function () {
      var index = listeners.indexOf(fn);
      if (index !== -1) listeners.splice(index, 1);
    };
  }

  function init() {
    if (initStarted) return;
    initStarted = true;

    if (!isAvailable()) {
      ready = true;
      notify();
      return;
    }

    getAuth().onAuthStateChanged(function (user) {
      if (user && !isSchoolEmail(user.email)) {
        // 学校のドメイン以外のアカウントは予約ページではログイン扱いにしない。
        // ここで signOut() を呼ぶと、同じブラウザの別タブで開いている管理画面
        // （メール＋パスワード）までログアウトしてしまうため呼ばない。
        lastSignOutReason = 'domain';
        currentUser = null;
        ready = true;
        notify();
        return;
      }
      lastSignOutReason = '';
      currentUser = user ? {
        uid: user.uid,
        email: String(user.email || ''),
        emailVerified: Boolean(user.emailVerified)
      } : null;
      ready = true;
      notify();
    });
  }

  function hasLink() {
    if (!isAvailable()) return false;
    try {
      return getAuth().isSignInWithEmailLink(window.location.href);
    } catch (error) {
      return false;
    }
  }

  function savedEmail() {
    try {
      return window.localStorage.getItem(emailStorageKey) || '';
    } catch (error) {
      return '';
    }
  }

  function rememberEmail(email) {
    try {
      window.localStorage.setItem(emailStorageKey, email);
    } catch (error) {
      // 保存できなくても、同じ端末ならリンクをそのまま開ける
    }
  }

  function forgetEmail() {
    try {
      window.localStorage.removeItem(emailStorageKey);
    } catch (error) {
      // 何もしない
    }
  }

  function cleanUrl() {
    try {
      var url = new URL(window.location.href);
      ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl'].forEach(function (key) {
        url.searchParams.delete(key);
      });
      var next = url.pathname + (url.search ? url.search : '') + url.hash;
      window.history.replaceState({}, document.title, next);
    } catch (error) {
      // 履歴を書き換えられない環境でもログインは続行する
    }
  }

  function sendLink(localPart) {
    if (!isAvailable()) return Promise.reject(new Error('not-configured'));
    var email = fullEmail(localPart);
    if (!email) return Promise.reject(new Error('invalid-email'));

    var actionCodeSettings = {
      url: window.location.origin + window.location.pathname,
      handleCodeInApp: true
    };

    return getAuth().sendSignInLinkToEmail(email, actionCodeSettings).then(function () {
      rememberEmail(email);
      return email;
    });
  }

  function completeLink(localPart) {
    if (!isAvailable()) return Promise.reject(new Error('not-configured'));
    var email = localPart ? fullEmail(localPart) : savedEmail();
    if (!email) return Promise.reject(new Error('missing-email'));

    return getAuth().signInWithEmailLink(email, window.location.href).then(function (result) {
      forgetEmail();
      cleanUrl();
      if (result && result.user) {
        return { uid: result.user.uid, email: String(result.user.email || '') };
      }
      return null;
    });
  }

  function signOut() {
    if (!isAvailable()) return Promise.resolve();
    return getAuth().signOut();
  }

  function messageFor(error) {
    var code = error && error.code
      ? String(error.code)
      : (error && error.message ? String(error.message) : '');

    if (code === 'not-configured') {
      return 'ログインの設定がまだ入っていません。管理者に連絡してください。';
    }
    if (code === 'missing-email' || code === 'invalid-email' || code.indexOf('auth/invalid-email') !== -1) {
      return '学校のメールアドレスを確認してください。' + domainSuffix() + ' のアドレスだけログインできます。';
    }
    if (code === 'domain') {
      return '学校のアカウント（' + domainSuffix() + '）でログインしてください。';
    }
    if (code.indexOf('auth/expired-action-code') !== -1) {
      return 'ログインリンクの有効期限が切れました。もう一度メールを送ってください。';
    }
    if (code.indexOf('auth/invalid-action-code') !== -1) {
      return 'ログインリンクを確認できませんでした。もう一度メールを送ってください。';
    }
    if (code.indexOf('auth/operation-not-allowed') !== -1) {
      return 'メールログインが有効になっていません。管理者に連絡してください。';
    }
    if (code.indexOf('auth/unauthorized-continue-uri') !== -1 || code.indexOf('auth/unauthorized-domain') !== -1) {
      return 'このページのドメインがログイン用に登録されていません。管理者に連絡してください。';
    }
    if (code.indexOf('auth/quota-exceeded') !== -1 || code.indexOf('auth/too-many-requests') !== -1) {
      return 'メールの送信回数が上限に達しました。時間をおいてもう一度お試しください。';
    }
    if (code.indexOf('auth/network-request-failed') !== -1) {
      return '通信できませんでした。通信環境を確認して、もう一度お試しください。';
    }
    if (code.indexOf('auth/user-disabled') !== -1) {
      return 'このアカウントは利用できません。学校のICT担当にご確認ください。';
    }
    return 'ログインできませんでした。時間をおいてもう一度お試しください。';
  }

  init();

  window.KONNYAKU_RESERVE_AUTH = {
    isAvailable: isAvailable,
    init: init,
    onChange: onChange,
    currentUser: function () { return currentUser; },
    hasLink: hasLink,
    savedEmail: savedEmail,
    domainSuffix: domainSuffix,
    normalizeLocal: normalizeLocal,
    fullEmail: fullEmail,
    isSchoolEmail: isSchoolEmail,
    sendLink: sendLink,
    completeLink: completeLink,
    signOut: signOut,
    messageFor: messageFor
  };
})();
