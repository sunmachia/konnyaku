(function () {
  'use strict';

  var config = window.KONNYAKU_RESERVE_CONFIG || {};
  var firebaseClient = window.KONNYAKU_RESERVE_FIREBASE || null;
  var authGate = window.KONNYAKU_RESERVE_AUTH || null;
  var storageKey = config.storageKey || 'e-konnyaku.reservations.v1';
  var pickupName = config.pickupName || config.shopName || '校内販売ブース';
  var contactPhone = config.contactPhone != null ? String(config.contactPhone) : String(config.shopPhone || '');
  var contactNote = config.contactNote || '予約の変更・キャンセルは、e-konnyaku の販売担当者までご連絡ください。';
  var priceYen = Math.max(0, Number(config.priceYen) || 0);
  var emailDomain = String(config.emailDomain || 'jutoku.ed.jp').replace(/^@+/, '').toLowerCase();
  var loginCooldownMs = Math.max(10000, Number(config.loginCooldownMs) || 60000);
  var weekdays = ['日', '月', '火', '水', '木', '金', '土'];

  var elements = {
    list: document.getElementById('mypage-list'),
    empty: document.getElementById('mypage-empty'),
    count: document.getElementById('mypage-count'),
    toast: document.getElementById('mypage-toast'),
    contactNote: document.getElementById('mypage-contact-note'),
    phoneLink: document.getElementById('mypage-phone-link'),
    sourceNote: document.getElementById('mypage-source-note'),

    accountBar: document.getElementById('account-bar'),
    accountEmail: document.getElementById('account-email'),
    logoutButton: document.getElementById('logout-button'),

    login: document.getElementById('mypage-login'),
    loginForm: document.getElementById('mypage-login-form'),
    loginEmail: document.getElementById('mypage-login-email'),
    loginDomain: document.getElementById('mypage-login-domain'),
    loginError: document.getElementById('mypage-login-error'),
    loginStatus: document.getElementById('mypage-login-status'),
    loginSubmit: document.getElementById('mypage-login-submit')
  };

  var state = {
    reservations: [],
    localReservations: [],
    accountReservations: [],
    user: null,
    loadingAccount: false,
    accountError: '',
    fetchSeq: 0,
    loginMode: 'send', // send | complete
    loginBusy: false,
    loginSentTo: '',
    loginCooldownUntil: 0,
    loginCooldownTimer: null,
    removeConfirmId: '',
    removeTimer: null,
    toastTimer: null
  };

  init();

  function init() {
    if (!elements.list || !elements.empty) return;
    applyContact();
    updateHeaderOnScroll();
    bindEvents();
    bindAuthEvents();
    loadReservations();
    render();
    startAuth();
  }

  function applyContact() {
    if (elements.contactNote) elements.contactNote.textContent = contactNote;
    var phone = contactPhone.replace(/[^0-9]/g, '');
    if (!elements.phoneLink) return;
    if (phone) {
      elements.phoneLink.href = 'tel:' + phone;
      var label = elements.phoneLink.querySelector('span');
      if (label) label.textContent = '電話で連絡する（' + contactPhone + '）';
      elements.phoneLink.hidden = false;
    } else {
      elements.phoneLink.hidden = true;
    }
  }

  function bindEvents() {
    elements.list.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-action]');
      if (!button || !elements.list.contains(button)) return;
      var card = button.closest('.ticket-card');
      if (!card) return;
      var reservation = findReservation(card.getAttribute('data-id'));
      if (!reservation) return;
      var action = button.getAttribute('data-action');

      if (action === 'copy-code') {
        copyCode(reservation, button);
      } else if (action === 'copy-cancel') {
        copyCancelMessage(reservation, button);
      } else if (action === 'remove') {
        handleRemove(reservation, button);
      }
    });

    window.addEventListener('scroll', updateHeaderOnScroll, { passive: true });
    window.addEventListener('storage', function (event) {
      if (event.key !== storageKey && event.key !== null) return;
      loadReservations();
      render();
    });
  }

  function bindAuthEvents() {
    if (elements.loginDomain) elements.loginDomain.textContent = '@' + emailDomain;
    if (elements.loginForm) {
      elements.loginForm.addEventListener('submit', handleLoginSubmit);
    }
    if (elements.loginEmail) {
      elements.loginEmail.addEventListener('input', function () {
        clearLoginError();
        if (state.loginSentTo) {
          state.loginSentTo = '';
          updateLoginSubmitLabel();
        }
      });
    }
    if (elements.logoutButton) {
      elements.logoutButton.addEventListener('click', handleLogout);
    }
  }

  function updateHeaderOnScroll() {
    var header = document.querySelector('.survey-header');
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  }

  /* ---------- 学校アカウントのログイン ---------- */

  function startAuth() {
    if (!authGate || typeof authGate.onChange !== 'function' || !authGate.isAvailable()) {
      if (elements.login) elements.login.hidden = true;
      updateSourceNote();
      return;
    }

    if (authGate.hasLink()) {
      setLoginMode('complete');
      if (authGate.savedEmail()) {
        setLoginStatus('ログインを確認しています…');
        authGate.completeLink('').catch(function (error) {
          showLoginError(authGate.messageFor(error));
          if (String(error && error.code || '').indexOf('expired') !== -1) setLoginMode('send');
        });
      } else {
        setLoginStatus('メールのリンクを確認しました。学校のメールアドレスを入力してください。');
      }
    }

    authGate.onChange(function (user) {
      var hadUser = Boolean(state.user);
      state.user = user;
      if (user) {
        if (elements.login) elements.login.hidden = true;
        if (elements.accountBar) elements.accountBar.hidden = false;
        if (elements.accountEmail) elements.accountEmail.textContent = user.email;
        clearLoginError();
        window.clearInterval(state.loginCooldownTimer);
        state.loginCooldownTimer = null;
        state.loginCooldownUntil = 0;
        state.loginSentTo = '';
        fetchAccountReservations(user);
      } else {
        if (elements.login) elements.login.hidden = false;
        if (elements.accountBar) elements.accountBar.hidden = true;
        state.accountReservations = [];
        state.accountError = '';
        state.loadingAccount = false;
        rebuildList();
        render();
        updateSourceNote();
        if (hadUser) {
          setLoginMode('send');
          if (elements.loginForm) elements.loginForm.reset();
        }
      }
    });
  }

  function handleLoginSubmit(event) {
    event.preventDefault();
    if (state.loginBusy || !authGate) return;
    var local = elements.loginEmail ? elements.loginEmail.value : '';
    if (!authGate.normalizeLocal(local)) {
      showLoginError('メールアドレスの @ より前を入力してください。');
      if (elements.loginEmail) elements.loginEmail.focus();
      return;
    }
    clearLoginError();
    state.loginBusy = true;

    if (state.loginMode === 'complete') {
      setLoginStatus('ログインを確認しています…');
      if (elements.loginSubmit) {
        elements.loginSubmit.disabled = true;
        elements.loginSubmit.textContent = 'ログインしています…';
      }
      authGate.completeLink(local).catch(function (error) {
        showLoginError(authGate.messageFor(error));
        if (String(error && error.code || '').indexOf('expired') !== -1) setLoginMode('send');
      }).finally(function () {
        state.loginBusy = false;
        updateLoginSubmitLabel();
      });
      return;
    }

    if (elements.loginSubmit) {
      elements.loginSubmit.disabled = true;
      elements.loginSubmit.textContent = '送信しています…';
    }
    authGate.sendLink(local).then(function (email) {
      state.loginSentTo = email;
      if (elements.loginStatus) {
        elements.loginStatus.innerHTML = '<strong>ログイン用のメールを送りました。</strong>'
          + escapeHtml(email) + ' の受信ボックスを開き、リンクをタップしてください。';
      }
      startLoginCooldown();
    }).catch(function (error) {
      showLoginError(authGate.messageFor(error));
    }).finally(function () {
      state.loginBusy = false;
      updateLoginSubmitLabel();
    });
  }

  function setLoginMode(mode) {
    state.loginMode = mode === 'complete' ? 'complete' : 'send';
    clearLoginError();
    if (elements.loginStatus) elements.loginStatus.textContent = '';
    updateLoginSubmitLabel();
  }

  function setLoginStatus(text) {
    if (elements.loginStatus) elements.loginStatus.textContent = text;
  }

  function showLoginError(message) {
    if (!elements.loginError) return;
    elements.loginError.textContent = message;
    elements.loginError.hidden = false;
  }

  function clearLoginError() {
    if (elements.loginError) elements.loginError.hidden = true;
  }

  function updateLoginSubmitLabel() {
    if (!elements.loginSubmit || state.loginBusy) return;
    var complete = state.loginMode === 'complete';
    var remain = Math.ceil((state.loginCooldownUntil - Date.now()) / 1000);
    if (remain > 0) {
      elements.loginSubmit.disabled = true;
      elements.loginSubmit.textContent = '再送まで ' + remain + '秒';
      return;
    }
    elements.loginSubmit.disabled = false;
    elements.loginSubmit.innerHTML = (complete ? 'ログインする' : (state.loginSentTo ? 'もう一度リンクを送る' : 'ログインリンクを送る'))
      + ' <svg class="icon" aria-hidden="true"><use href="#i-arrow-right"></use></svg>';
  }

  function startLoginCooldown() {
    state.loginCooldownUntil = Date.now() + loginCooldownMs;
    window.clearInterval(state.loginCooldownTimer);
    updateLoginSubmitLabel();
    state.loginCooldownTimer = window.setInterval(function () {
      if (Date.now() >= state.loginCooldownUntil) {
        window.clearInterval(state.loginCooldownTimer);
        state.loginCooldownTimer = null;
      }
      updateLoginSubmitLabel();
    }, 1000);
  }

  function handleLogout() {
    if (!authGate || state.loginBusy) return;
    state.loginBusy = true;
    authGate.signOut().catch(function () {}).finally(function () {
      state.loginBusy = false;
      if (elements.loginForm) elements.loginForm.reset();
    });
  }

  /* ---------- 予約の読み込み ---------- */

  function loadReservations() {
    state.localReservations = readReservations();
    rebuildList();
  }

  function rebuildList() {
    var list = [];
    var seen = {};
    state.accountReservations.forEach(function (item) {
      seen[item.id] = true;
      list.push(item);
    });
    state.localReservations.forEach(function (item) {
      if (seen[item.id]) return;
      list.push({
        id: item.id,
        pickupCode: item.pickupCode,
        date: item.date,
        slot: item.slot,
        quantity: item.quantity,
        name: item.name,
        priceYen: item.priceYen,
        pickupName: item.pickupName,
        pickupAddress: item.pickupAddress,
        savedAt: item.savedAt,
        status: '',
        source: 'local'
      });
    });
    state.reservations = list;
  }

  function fetchAccountReservations(user) {
    if (!firebaseClient || typeof firebaseClient.isConfigured !== 'function' || !firebaseClient.isConfigured()) {
      updateSourceNote();
      return;
    }
    var db;
    try {
      db = firebaseClient.db();
    } catch (error) {
      state.accountError = 'アカウントの予約を読み込めませんでした。';
      updateSourceNote();
      return;
    }

    var seq = ++state.fetchSeq;
    state.loadingAccount = true;
    state.accountError = '';
    updateSourceNote();

    db.collection('reserveReservations').where('uid', '==', user.uid).get().then(function (snapshot) {
      if (seq !== state.fetchSeq) return;
      var list = snapshot.docs.map(function (doc) {
        return normalizeAccountReservation(doc.id, doc.data());
      }).filter(Boolean);
      list.sort(function (a, b) {
        return b.createdAtMs - a.createdAtMs;
      });
      state.accountReservations = list;
      state.loadingAccount = false;
      rebuildList();
      render();
      updateSourceNote();
    }).catch(function (error) {
      if (seq !== state.fetchSeq) return;
      state.loadingAccount = false;
      var code = error && error.code ? String(error.code) : '';
      state.accountError = code.indexOf('permission-denied') !== -1
        ? 'アカウントの予約を読み込めませんでした（Firestoreのルール設定を確認してください）。'
        : 'アカウントの予約を読み込めませんでした。通信環境を確認してください。';
      rebuildList();
      render();
      updateSourceNote();
    });
  }

  function normalizeAccountReservation(id, data) {
    if (!data || !data.date || !data.slot) return null;
    var quantity = Number(data.quantity);
    var created = data.createdAt;
    var createdAtMs = 0;
    if (created && typeof created.toMillis === 'function') createdAtMs = created.toMillis();
    else if (created instanceof Date) createdAtMs = created.getTime();
    else if (typeof created === 'number') createdAtMs = created;

    return {
      id: id,
      pickupCode: String(data.pickupCode || ''),
      date: String(data.date),
      slot: String(data.slot),
      quantity: isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
      name: typeof data.name === 'string' ? data.name : '',
      email: typeof data.email === 'string' ? data.email : '',
      status: ['reserved', 'picked_up', 'cancelled'].indexOf(data.status) !== -1 ? data.status : 'reserved',
      priceYen: priceYen,
      pickupName: pickupName,
      pickupAddress: '',
      savedAt: '',
      source: 'account',
      createdAtMs: createdAtMs
    };
  }

  function updateSourceNote() {
    if (!elements.sourceNote) return;
    if (!state.user) {
      elements.sourceNote.textContent = '学校のアカウントでログインすると、別の端末でも予約控えを表示できます。ログインしていない場合は、このブラウザに保存された控えだけを表示します。正式な受付状況は販売担当者が確認します。';
      return;
    }
    if (state.loadingAccount) {
      elements.sourceNote.textContent = '学校のアカウントの予約を読み込んでいます…';
      return;
    }
    if (state.accountError) {
      elements.sourceNote.textContent = state.accountError + ' この端末に保存された控えは表示しています。';
      return;
    }
    elements.sourceNote.textContent = state.user.email + ' のアカウントの予約と、この端末に保存された控えを表示しています。正式な受付状況は販売担当者が確認します。';
  }

  function readReservations() {
    try {
      if (!window.localStorage) return [];
      var raw = window.localStorage.getItem(storageKey);
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && typeof item.id === 'string' && item.id
          && typeof item.pickupCode === 'string' && item.pickupCode
          && typeof item.date === 'string' && item.date
          && typeof item.slot === 'string' && item.slot;
      }).map(function (item) {
        var quantity = Number(item.quantity);
        return {
          id: item.id,
          pickupCode: item.pickupCode,
          date: item.date,
          slot: item.slot,
          quantity: isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 1,
          name: typeof item.name === 'string' ? item.name : '',
          email: typeof item.email === 'string' ? item.email : '',
          priceYen: Math.max(0, Number(item.priceYen) || 0),
          pickupName: typeof item.pickupName === 'string' ? item.pickupName : '',
          pickupAddress: typeof item.pickupAddress === 'string' ? item.pickupAddress : '',
          savedAt: typeof item.savedAt === 'string' ? item.savedAt : ''
        };
      });
    } catch (error) {
      return [];
    }
  }

  function writeReservations() {
    try {
      if (!window.localStorage) return false;
      window.localStorage.setItem(storageKey, JSON.stringify(state.localReservations));
      return true;
    } catch (error) {
      return false;
    }
  }

  function render() {
    if (!elements.list || !elements.empty) return;
    if (elements.count) elements.count.textContent = state.reservations.length + '件の控え';

    if (!state.reservations.length) {
      elements.empty.hidden = false;
      elements.list.hidden = true;
      elements.list.innerHTML = '';
      return;
    }

    elements.empty.hidden = true;
    elements.list.hidden = false;
    elements.list.innerHTML = state.reservations.map(function (reservation, index) {
      return renderCard(reservation, index);
    }).join('');
  }

  function renderCard(reservation, index) {
    var titleId = 'ticket-title-' + index;
    var account = reservation.source === 'account';
    var cancelled = reservation.status === 'cancelled';
    var pickedUp = reservation.status === 'picked_up';
    var details = [
      { label: '受取日', value: formatDateLong(reservation.date) },
      { label: '受取時間', value: reservation.slot },
      { label: '注文数', value: reservation.quantity + '個' }
    ];
    if (reservation.name) details.push({ label: 'お名前', value: reservation.name });
    if (reservation.priceYen > 0) {
      details.push({ label: 'お支払い（当日）', value: '参考 ' + formatYen(reservation.priceYen * reservation.quantity) });
    }

    var place = reservation.pickupName || pickupName;
    var placeText = place + (reservation.pickupAddress ? '（' + reservation.pickupAddress + '）' : '');

    var badges = '';
    if (account) {
      badges += '<span class="ticket-badge ticket-badge--account">アカウントの予約</span>';
      if (cancelled) badges += '<span class="ticket-status is-cancelled">キャンセル済み</span>';
      else if (pickedUp) badges += '<span class="ticket-status is-picked">受取済み</span>';
      else badges += '<span class="ticket-status is-reserved">予約中</span>';
    } else {
      badges += '<span class="ticket-badge">この端末に保存</span>';
    }

    var actions = '';
    if (!cancelled) {
      actions += '<button class="button button--berry ticket-action" type="button" data-action="copy-cancel"><svg class="icon" aria-hidden="true"><use href="#i-copy"></use></svg>キャンセル連絡文をコピー</button>';
    }
    if (!account) {
      actions += '<button class="button button--outline ticket-action ticket-action--remove" type="button" data-action="remove">この端末の控えから削除</button>';
    }

    var footnote = account
      ? (cancelled
        ? 'この予約はキャンセル済みです。空き枠は戻っています。'
        : 'この控えは学校のアカウントに保存された予約です。キャンセル・変更は販売担当者へのご連絡が必要です。')
      : 'この控えは予約時の内容です。キャンセル・変更は販売担当者へのご連絡が必要です。控えを削除しても予約はキャンセルされません。';

    return '<article class="ticket-card' + (cancelled ? ' is-cancelled' : '') + '" data-id="' + escapeHtml(reservation.id) + '" aria-labelledby="' + titleId + '">'
      + '<header class="ticket-card-head">'
      + '<div><p class="ticket-card-kicker">e-konnyaku RESERVATION</p><h3 id="' + titleId + '">予約控え</h3></div>'
      + '<div class="ticket-badges">' + badges + '</div>'
      + '</header>'
      + '<div class="ticket-code-row">'
      + '<div><span class="ticket-code-label">予約番号</span><strong class="ticket-code">' + escapeHtml(reservation.pickupCode) + '</strong></div>'
      + '<button class="ticket-copy" type="button" data-action="copy-code" aria-label="予約番号 ' + escapeHtml(reservation.pickupCode) + ' をコピー"><svg class="icon" aria-hidden="true"><use href="#i-copy"></use></svg>コピー</button>'
      + '</div>'
      + '<dl class="ticket-details">'
      + details.map(function (row) {
        return '<div><dt>' + escapeHtml(row.label) + '</dt><dd>' + escapeHtml(row.value) + '</dd></div>';
      }).join('')
      + '</dl>'
      + '<p class="ticket-place">受取場所：' + escapeHtml(placeText) + '</p>'
      + (actions ? '<div class="ticket-actions">' + actions + '</div>' : '')
      + '<p class="ticket-footnote">' + escapeHtml(footnote) + '</p>'
      + '</article>';
  }

  function findReservation(id) {
    for (var i = 0; i < state.reservations.length; i++) {
      if (state.reservations[i].id === id) return state.reservations[i];
    }
    return null;
  }

  function copyCode(reservation, button) {
    copyText(reservation.pickupCode).then(function () {
      showToast('予約番号をコピーしました。');
      flashButton(button, 'コピーしました');
    }).catch(function () {
      showToast('コピーできませんでした。予約番号を控えてください。');
      flashButton(button, 'コピーできませんでした');
    });
  }

  function copyCancelMessage(reservation, button) {
    var place = reservation.pickupName || pickupName;
    var placeText = place + (reservation.pickupAddress ? '（' + reservation.pickupAddress + '）' : '');
    var lines = [
      'e-konnyaku の予約についてご連絡します。',
      '',
      '予約番号：' + reservation.pickupCode,
      '受取日：' + formatDateLong(reservation.date),
      '受取時間：' + reservation.slot,
      '注文数：' + reservation.quantity + '個'
    ];
    if (reservation.name) lines.push('お名前：' + reservation.name);
    if (reservation.email) lines.push('予約アカウント：' + reservation.email);
    lines.push('受取場所：' + placeText);
    lines.push('');
    lines.push('こちらの予約のキャンセルを希望します。ご確認をお願いします。');
    var message = lines.join('\n');

    copyText(message).then(function () {
      showToast('キャンセル連絡文をコピーしました。販売担当者へ送ってください。');
      flashButton(button, '連絡文をコピーしました');
    }).catch(function () {
      showToast('コピーできませんでした。予約番号を控えて販売担当者へご連絡ください。');
      flashButton(button, 'コピーできませんでした');
    });
  }

  function handleRemove(reservation, button) {
    if (reservation.source === 'account') {
      showToast('アカウントの予約は、この画面からは削除できません。');
      return;
    }
    if (state.removeConfirmId !== reservation.id) {
      state.removeConfirmId = reservation.id;
      button.classList.add('is-confirming');
      button.textContent = 'もう一度押して削除';
      showToast('もう一度押すと、この端末の控えから削除します。予約はキャンセルされません。');
      window.clearTimeout(state.removeTimer);
      state.removeTimer = window.setTimeout(function () {
        state.removeConfirmId = '';
        render();
      }, 5000);
      return;
    }

    window.clearTimeout(state.removeTimer);
    state.removeConfirmId = '';
    state.localReservations = state.localReservations.filter(function (item) {
      return item.id !== reservation.id;
    });
    if (!writeReservations()) {
      showToast('この端末の保存領域を更新できませんでした。');
      loadReservations();
      render();
      return;
    }
    rebuildList();
    render();
    showToast('この端末の控えから削除しました。予約はキャンセルされていません。');
  }

  function copyText(text) {
    return new Promise(function (resolve, reject) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(resolve).catch(function () {
          if (fallbackCopy(text)) resolve();
          else reject(new Error('copy-failed'));
        });
        return;
      }
      if (fallbackCopy(text)) resolve();
      else reject(new Error('copy-failed'));
    });
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.left = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    var succeeded = false;
    try {
      succeeded = document.execCommand('copy');
    } catch (error) {
      succeeded = false;
    }
    if (area.parentNode) area.parentNode.removeChild(area);
    return succeeded;
  }

  function flashButton(button, label) {
    if (!button) return;
    if (!button.getAttribute('data-original-html')) {
      button.setAttribute('data-original-html', button.innerHTML);
    }
    button.textContent = label;
    window.clearTimeout(button._labelTimer);
    button._labelTimer = window.setTimeout(function () {
      var original = button.getAttribute('data-original-html');
      if (original !== null) {
        button.innerHTML = original;
        button.removeAttribute('data-original-html');
      }
    }, 2400);
  }

  function showToast(message) {
    if (!elements.toast) return;
    elements.toast.textContent = message;
    elements.toast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      elements.toast.hidden = true;
    }, 3600);
  }

  function formatDateLong(dateStr) {
    var parts = String(dateStr).split('-');
    if (parts.length !== 3) return String(dateStr);
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return String(dateStr);
    var weekday = weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return y + '年' + m + '月' + d + '日（' + weekday + '）';
  }

  function formatYen(value) {
    try {
      return Number(value).toLocaleString('ja-JP') + '円';
    } catch (error) {
      return String(value) + '円';
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
