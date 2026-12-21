(function () {
  'use strict';

  var config = window.KONNYAKU_RESERVE_CONFIG || {};
  var firebaseClient = window.KONNYAKU_RESERVE_FIREBASE || null;
  var authGate = window.KONNYAKU_RESERVE_AUTH || null;
  var emailDomain = String(config.emailDomain || 'jutoku.ed.jp').replace(/^@+/, '').toLowerCase();
  var loginCooldownMs = Math.max(10000, Number(config.loginCooldownMs) || 60000);
  var saleDates = Array.isArray(config.saleDates) ? config.saleDates.slice() : [];
  var slots = Array.isArray(config.slots) ? config.slots.slice() : [];
  var capacity = Math.max(1, Number(config.slotCapacity) || 4);
  var maxQuantity = Math.max(1, Number(config.maxQuantity) || 4);
  var priceYen = Math.max(0, Number(config.priceYen) || 0);
  var deadlineDaysBefore = Math.max(0, Number(config.deadlineDaysBefore) || 0);
  var weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  var pickupAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var originalTitle = document.title;
  var pickupName = config.pickupName || config.shopName || '校内販売ブース';
  var pickupAddress = config.pickupAddress != null ? String(config.pickupAddress) : String(config.shopAddress || '');
  var storageKey = config.storageKey || 'e-konnyaku.reservations.v1';

  var elements = {
    form: document.getElementById('reserve-form'),
    formStart: document.getElementById('form-start'),
    draftBanner: document.getElementById('draft-banner'),
    previewNote: document.getElementById('preview-note'),
    availabilityStatus: document.getElementById('availability-status'),
    steps: document.getElementById('reserve-steps'),
    stage: document.getElementById('reserve-stage'),
    stepLoader: document.getElementById('step-loader'),

    loginGate: document.getElementById('login-gate'),
    loginForm: document.getElementById('login-form'),
    loginTitle: document.getElementById('login-title'),
    loginLead: document.getElementById('login-lead'),
    loginDomainLabel: document.getElementById('login-domain-label'),
    loginDomain: document.getElementById('login-domain'),
    loginEmail: document.getElementById('login-email'),
    loginCard: document.getElementById('login-card'),
    loginError: document.getElementById('login-error'),
    loginStatus: document.getElementById('login-status'),
    loginSubmit: document.getElementById('login-submit'),
    loginNote: document.getElementById('login-note'),
    accountBar: document.getElementById('account-bar'),
    accountEmail: document.getElementById('account-email'),
    logoutButton: document.getElementById('logout-button'),

    stepDate: document.getElementById('step-date'),
    dateOptions: document.getElementById('date-options'),
    dateCard: document.getElementById('date-card'),
    dateError: document.getElementById('date-error'),
    nextDate: document.getElementById('next-date'),

    stepSlot: document.getElementById('step-slot'),
    slotOptions: document.getElementById('slot-options'),
    slotCard: document.getElementById('slot-card'),
    slotError: document.getElementById('slot-error'),
    slotHint: document.getElementById('slot-hint'),
    backDate: document.getElementById('back-date'),
    nextSlot: document.getElementById('next-slot'),

    stepQuantity: document.getElementById('step-quantity'),
    selectionSummary: document.getElementById('selection-summary'),
    quantityInput: document.getElementById('quantity'),
    quantityMinus: document.getElementById('quantity-minus'),
    quantityPlus: document.getElementById('quantity-plus'),
    quantityNote: document.getElementById('quantity-note'),
    quantityPrice: document.getElementById('quantity-price'),
    quantityError: document.getElementById('quantity-error'),
    quantityHint: document.getElementById('quantity-hint'),
    nameInput: document.getElementById('name'),
    nameCount: document.getElementById('name-count'),
    nameError: document.getElementById('name-error'),
    website: document.getElementById('website'),
    proceedButton: document.getElementById('proceed-button'),
    sendStatus: document.getElementById('send-status'),
    backSlot: document.getElementById('back-slot'),

    successMeta: document.getElementById('success-meta'),
    confirmView: document.getElementById('confirm-view'),
    confirmList: document.getElementById('confirm-list'),
    confirmSend: document.getElementById('confirm-send'),
    confirmBack: document.getElementById('confirm-back'),
    confirmStatus: document.getElementById('confirm-status'),
    successView: document.getElementById('success-view'),
    pickupCode: document.getElementById('pickup-code'),
    copyCode: document.getElementById('copy-code'),
    copyStatus: document.getElementById('copy-status'),
    successSummary: document.getElementById('success-summary'),
    restartButton: document.getElementById('restart-button')
  };

  if (!elements.form || !elements.dateOptions || !elements.slotOptions) return;

  var state = {
    availability: 'loading', // loading | ready | error | preview
    availabilityLoaded: false,
    reserved: {},
    selection: { date: '', slot: '', quantity: 1, name: '' },
    step: 1,
    transitioning: false,
    sending: false,
    pending: null,
    lastPayload: null,
    authed: false,
    user: null,
    loginMode: 'send', // send | complete
    loginBusy: false,
    loginSentTo: '',
    loginCooldownTimer: null,
    loginCooldownUntil: 0
  };

  var idleConfirmHtml = elements.confirmSend.innerHTML;

  init();

  function init() {
    applyConfigText();
    bindEvents();
    bindAuthEvents();
    renderDates();
    renderSlots();
    updateQuantityUI(true);
    updateSelectionSummary();
    setStepView(1);
    updateHeaderOnScroll();
    startAuth();
  }

  function applyConfigText() {
    if (elements.successMeta) {
      elements.successMeta.textContent = '受取場所：' + pickupName + (pickupAddress ? '（' + pickupAddress + '）' : '');
    }
    if (elements.draftBanner && config.draftNotice) {
      elements.draftBanner.textContent = config.draftNotice;
      elements.draftBanner.hidden = false;
    }
    if (elements.loginDomain) elements.loginDomain.textContent = '@' + emailDomain;
    if (elements.loginDomainLabel) elements.loginDomainLabel.textContent = '@' + emailDomain;
    if (elements.loginEmail) elements.loginEmail.placeholder = 's1234567';
  }

  /* ---------- 学校アカウントのログイン ---------- */

  function bindAuthEvents() {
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

  function startAuth() {
    if (!authGate || typeof authGate.onChange !== 'function' || !authGate.isAvailable()) {
      // Firebaseの設定がないプレビュー時は、ログインなしでフォームを表示する
      state.authed = true;
      enterReservation();
      return;
    }

    if (authGate.hasLink()) {
      state.loginMode = 'complete';
      setLoginMode('complete');
      if (authGate.savedEmail()) {
        setLoginStatus('ログインを確認しています…');
        authGate.completeLink('').catch(function (error) {
          showLoginError(authGate.messageFor(error));
          if (String(error && error.code || '').indexOf('expired') !== -1) setLoginMode('send');
        });
      } else if (elements.loginStatus) {
        elements.loginStatus.textContent = 'メールのリンクを確認しました。学校のメールアドレスを入力してください。';
      }
    }

    authGate.onChange(function (user) {
      if (user) {
        state.user = user;
        state.authed = true;
        enterReservation();
        return;
      }
      var wasAuthed = state.authed;
      state.user = null;
      state.authed = false;
      showLoginGate();
      if (wasAuthed) {
        resetSelection();
        setLoginMode('send');
        if (elements.loginForm) elements.loginForm.reset();
        updateLoginSubmitLabel();
      }
    });
  }

  function enterReservation() {
    window.clearInterval(state.loginCooldownTimer);
    state.loginCooldownTimer = null;
    state.loginCooldownUntil = 0;
    state.loginSentTo = '';
    state.loginBusy = false;
    clearLoginError();
    if (elements.loginGate) elements.loginGate.hidden = true;
    if (elements.accountBar) elements.accountBar.hidden = !state.user;
    if (elements.accountEmail) elements.accountEmail.textContent = state.user ? state.user.email : '';
    if (elements.steps) elements.steps.hidden = false;
    elements.form.hidden = false;
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    elements.availabilityStatus.hidden = false;
    document.title = originalTitle;
    if (!state.availabilityLoaded) {
      state.availabilityLoaded = true;
      loadAvailability();
    } else {
      loadAvailability({ silent: true });
    }
  }

  function showLoginGate() {
    if (!elements.loginGate) return;
    state.availabilityLoaded = false;
    state.availability = 'loading';
    state.reserved = {};
    elements.loginGate.hidden = false;
    if (elements.accountBar) elements.accountBar.hidden = true;
    if (elements.steps) elements.steps.hidden = true;
    elements.form.hidden = true;
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    elements.availabilityStatus.hidden = true;
    elements.stepLoader.hidden = true;
    document.title = 'ログイン｜e-konnyaku';
    scrollToTarget(elements.loginGate);
    window.setTimeout(function () {
      if (elements.loginTitle) elements.loginTitle.focus({ preventScroll: true });
    }, 320);
  }

  function setLoginMode(mode) {
    state.loginMode = mode === 'complete' ? 'complete' : 'send';
    var complete = state.loginMode === 'complete';
    if (elements.loginTitle) elements.loginTitle.textContent = complete ? 'ログインを完了する' : '学校のアカウントでログイン';
    if (elements.loginLead) {
      elements.loginLead.textContent = complete
        ? 'メールのリンクを確認しました。学校のメールアドレスを入力してログインを完了してください。'
        : '校内の生徒・教職員のみ予約できます。@' + emailDomain + ' のメールアドレスに、ログイン用のリンクを送ります。';
    }
    if (elements.loginStatus) elements.loginStatus.textContent = '';
    if (elements.loginNote) elements.loginNote.hidden = complete;
    clearLoginError();
    updateLoginSubmitLabel();
  }

  function setLoginStatus(text) {
    if (elements.loginStatus) elements.loginStatus.textContent = text;
  }

  function showLoginError(message) {
    if (!elements.loginError) return;
    elements.loginError.textContent = message;
    elements.loginError.hidden = false;
    if (elements.loginCard) elements.loginCard.classList.add('is-missing');
  }

  function clearLoginError() {
    if (elements.loginError) elements.loginError.hidden = true;
    if (elements.loginCard) elements.loginCard.classList.remove('is-missing');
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
        if (String(error && error.code || '').indexOf('expired') !== -1) {
          setLoginMode('send');
        }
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
      setLoginSent(email);
      startLoginCooldown();
    }).catch(function (error) {
      showLoginError(authGate.messageFor(error));
    }).finally(function () {
      state.loginBusy = false;
      updateLoginSubmitLabel();
    });
  }

  function setLoginSent(email) {
    if (!elements.loginStatus) return;
    elements.loginStatus.innerHTML = '<strong>ログイン用のメールを送りました。</strong>'
      + escapeHtml(email) + ' の受信ボックスを開き、リンクをタップしてください。';
  }

  function updateLoginSubmitLabel() {
    if (!elements.loginSubmit) return;
    if (state.loginBusy) return;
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
    });
  }

  function bindEvents() {
    elements.dateOptions.addEventListener('change', function (event) {
      if (!event.target.matches('input[name="date"]')) return;
      state.selection.date = event.target.value;
      state.selection.slot = '';
      clearError(elements.dateCard, elements.dateError);
      clearError(elements.slotCard, elements.slotError);
      elements.sendStatus.textContent = '';
      renderSlots();
      updateQuantityUI(true);
      updateSelectionSummary();
    });

    elements.slotOptions.addEventListener('change', function (event) {
      if (!event.target.matches('input[name="slot"]')) return;
      state.selection.slot = event.target.value;
      clearError(elements.slotCard, elements.slotError);
      elements.sendStatus.textContent = '';
      updateQuantityUI(true);
      updateSelectionSummary();
    });

    elements.nextDate.addEventListener('click', function () {
      if (state.transitioning || !validateDate()) return;
      transitionTo(function () { showStep(2); });
    });

    elements.backDate.addEventListener('click', function () {
      if (state.transitioning) return;
      elements.sendStatus.textContent = '';
      transitionTo(function () { showStep(1); });
    });

    elements.nextSlot.addEventListener('click', function () {
      if (state.transitioning || !validateSlot()) return;
      transitionTo(function () { showStep(3); });
    });

    elements.backSlot.addEventListener('click', function () {
      if (state.transitioning) return;
      elements.sendStatus.textContent = '';
      transitionTo(function () { showStep(2); });
    });

    elements.quantityMinus.addEventListener('click', function () {
      setQuantity(state.selection.quantity - 1);
    });
    elements.quantityPlus.addEventListener('click', function () {
      setQuantity(state.selection.quantity + 1);
    });
    elements.quantityInput.addEventListener('input', function () {
      var value = parseInt(elements.quantityInput.value, 10);
      if (!isFinite(value)) return;
      state.selection.quantity = clampQuantity(value);
      updateQuantityUI(false);
      clearError(document.getElementById('quantity-card'), elements.quantityError);
    });
    elements.quantityInput.addEventListener('change', function () {
      var value = parseInt(elements.quantityInput.value, 10);
      setQuantity(isFinite(value) ? value : 1);
    });
    elements.quantityInput.addEventListener('blur', function () {
      var value = parseInt(elements.quantityInput.value, 10);
      setQuantity(isFinite(value) ? value : 1);
    });

    elements.nameInput.addEventListener('input', function () {
      state.selection.name = elements.nameInput.value;
      elements.nameCount.textContent = String(elements.nameInput.value.length);
      clearError(document.getElementById('name-card'), elements.nameError);
    });

    elements.form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (state.transitioning) return;
      elements.sendStatus.textContent = '';
      if (!validateDetails()) return;
      prepareConfirm();
      transitionTo(showConfirm);
    });

    elements.confirmBack.addEventListener('click', function () {
      if (state.transitioning || state.sending) return;
      state.pending = null;
      transitionTo(function () { showForm(3); });
    });

    elements.confirmSend.addEventListener('click', sendReservation);

    elements.restartButton.addEventListener('click', function () {
      resetForm();
    });

    elements.copyCode.addEventListener('click', function () {
      copyPickupCode();
    });

    document.addEventListener('click', function (event) {
      if (event.target.closest('#retry-availability')) {
        loadAvailability();
        return;
      }
      var link = event.target.closest('a[href="#reserve-form"]');
      if (!link) return;
      if (!elements.successView.hidden || !elements.confirmView.hidden) {
        event.preventDefault();
        if (!elements.successView.hidden) {
          resetForm();
        } else {
          showForm(3);
        }
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (elements.form.hidden) return;
      if (state.availability === 'loading') return;
      loadAvailability({ silent: true });
    });
  }

  function showLoader() {
    if (!elements.stepLoader || motionBehavior() === 'auto') return false;
    elements.stepLoader.hidden = false;
    elements.stepLoader.classList.remove('is-leaving');
    return true;
  }

  function hideLoader() {
    if (!elements.stepLoader || elements.stepLoader.hidden) return;
    elements.stepLoader.classList.add('is-leaving');
    window.setTimeout(function () {
      if (!elements.stepLoader.classList.contains('is-leaving')) return;
      elements.stepLoader.hidden = true;
      elements.stepLoader.classList.remove('is-leaving');
    }, 150);
  }

  function transitionTo(action) {
    if (state.transitioning) return;
    if (!showLoader()) {
      action();
      return;
    }
    state.transitioning = true;
    window.setTimeout(function () {
      action();
      window.setTimeout(function () {
        hideLoader();
        state.transitioning = false;
      }, 100);
    }, 300);
  }

  function updateHeaderOnScroll() {
    var header = document.querySelector('.survey-header');
    if (!header) return;
    var update = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
  }

  /* ---------- 日付・締切の計算 ---------- */

  function parseDateParts(dateStr) {
    var parts = String(dateStr).split('-');
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    return {
      y: y,
      m: m,
      d: d,
      w: new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    };
  }

  function dateStartMs(dateStr) {
    var p = parseDateParts(dateStr);
    return Date.UTC(p.y, p.m - 1, p.d) - 9 * 3600000;
  }

  function jstParts(ms) {
    var date = new Date(ms + 9 * 3600000);
    return {
      y: date.getUTCFullYear(),
      m: date.getUTCMonth() + 1,
      d: date.getUTCDate(),
      w: date.getUTCDay()
    };
  }

  function formatDateLong(dateStr) {
    return formatParts(parseDateParts(dateStr));
  }

  function formatParts(parts) {
    return parts.y + '年' + parts.m + '月' + parts.d + '日（' + weekdays[parts.w] + '）';
  }

  function deadlineEndMs(dateStr) {
    return dateStartMs(dateStr) - (deadlineDaysBefore - 1) * 86400000 - 1;
  }

  function isDeadlinePassed(dateStr) {
    return Date.now() > deadlineEndMs(dateStr);
  }

  function slotId(date, slot) {
    return date + '_' + slot;
  }

  function reservedOf(date, slot) {
    return Number(state.reserved[slotId(date, slot)] || 0);
  }

  function remainingOf(date, slot) {
    return Math.max(0, capacity - reservedOf(date, slot));
  }

  function dateRemaining(date) {
    return slots.reduce(function (sum, slot) {
      return sum + remainingOf(date, slot);
    }, 0);
  }

  /* ---------- 空き状況の読み込み ---------- */

  function loadAvailability(options) {
    options = options || {};
    state.availability = 'loading';
    var loaderShown = !options.silent && showLoader();
    var loaderStartedAt = Date.now();
    var finishLoader = function () {
      if (!loaderShown) return;
      var wait = Math.max(0, 320 - (Date.now() - loaderStartedAt));
      window.setTimeout(hideLoader, wait);
    };

    if (!options.silent && elements.previewNote) {
      elements.previewNote.hidden = true;
    }
    setAvailabilityStatus('空き状況を確認しています…', '');
    renderDates();
    renderSlots();
    updateQuantityUI(false);
    updateSelectionSummary();

    if (!firebaseClient || typeof firebaseClient.isConfigured !== 'function' || !firebaseClient.isConfigured()) {
      state.availability = 'preview';
      if (elements.previewNote) {
        elements.previewNote.hidden = false;
        elements.previewNote.innerHTML = '<strong>プレビュー表示です。</strong>Firebaseの設定がないため、予約は保存できません。';
      }
      setAvailabilityStatus('予約の送信先がまだ設定されていません。', 'is-error');
      renderDates();
      renderSlots();
      finishLoader();
      return;
    }

    var db;
    try {
      db = firebaseClient.db();
    } catch (error) {
      handleAvailabilityError(error);
      finishLoader();
      return;
    }

    db.collection('reserveSlots').get().then(function (snapshot) {
      var map = {};
      snapshot.docs.forEach(function (doc) {
        var data = doc.data() || {};
        map[doc.id] = Math.max(0, Number(data.reserved) || 0);
      });
      state.reserved = map;
      state.availability = 'ready';
      pruneSelection();
      renderDates();
      renderSlots();
      updateQuantityUI(true);
      updateSelectionSummary();

      var anyAvailable = saleDates.some(function (date) {
        return !isDeadlinePassed(date) && dateRemaining(date) > 0;
      });
      if (anyAvailable) {
        setAvailabilityStatus('空き状況を確認しました。', 'is-ready');
      } else {
        setAvailabilityStatus('現在予約できる枠がありません。受付期間または空き状況をご確認ください。', 'is-closed');
      }
      finishLoader();
    }).catch(function (error) {
      handleAvailabilityError(error);
      finishLoader();
    });
  }

  function handleAvailabilityError(error) {
    state.availability = 'error';
    var code = error && error.code ? String(error.code) : '';
    var message = '空き状況を取得できませんでした。通信環境を確認して、もう一度お試しください。';
    if (code.indexOf('permission-denied') !== -1) {
      message = '空き状況を取得できませんでした。Firestoreのルール設定を確認してください。';
    }
    setAvailabilityStatus(message, 'is-error', true);
    renderDates();
    renderSlots();
    updateQuantityUI(false);
    updateSelectionSummary();
  }

  function setAvailabilityStatus(text, className, withRetry) {
    elements.availabilityStatus.className = 'reserve-status' + (className ? ' ' + className : '');
    if (withRetry) {
      elements.availabilityStatus.innerHTML = escapeHtml(text)
        + ' <button class="reserve-retry" type="button" id="retry-availability">再読み込み</button>';
    } else {
      elements.availabilityStatus.textContent = text;
    }
  }

  function pruneSelection() {
    if (state.selection.date) {
      var selectedDate = state.selection.date;
      var dateOk = saleDates.indexOf(selectedDate) !== -1
        && !isDeadlinePassed(selectedDate)
        && dateRemaining(selectedDate) > 0;
      if (!dateOk) {
        state.selection.date = '';
        state.selection.slot = '';
      }
    }
    if (state.selection.date && state.selection.slot) {
      if (slots.indexOf(state.selection.slot) === -1 || remainingOf(state.selection.date, state.selection.slot) <= 0) {
        state.selection.slot = '';
      }
    }
    state.selection.quantity = clampQuantity(state.selection.quantity);
  }

  /* ---------- 入力欄の描画 ---------- */

  function renderDates() {
    var ready = state.availability === 'ready';
    var html = saleDates.map(function (date) {
      var parts = parseDateParts(date);
      var closed = isDeadlinePassed(date);
      var remaining = ready ? dateRemaining(date) : 0;
      var full = ready && remaining <= 0;
      var disabled = !ready || closed || full;
      var checked = state.selection.date === date && !disabled;
      var status;
      if (closed) status = '受付終了';
      else if (!ready) status = state.availability === 'loading' ? '確認中…' : '—';
      else if (full) status = '満席';
      else status = '残り' + remaining + '個';

      return '<div class="reserve-date-option">'
        + '<input type="radio" id="date-' + escapeHtml(date) + '" name="date" value="' + escapeHtml(date) + '"'
        + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '>'
        + '<label for="date-' + escapeHtml(date) + '">'
        + '<span class="date-main">' + escapeHtml(parts.m + '月' + parts.d + '日') + '</span>'
        + '<span class="date-weekday">（' + escapeHtml(weekdays[parts.w]) + '）</span>'
        + '<span class="date-remain">' + escapeHtml(status) + '</span>'
        + '</label>'
        + '</div>';
    }).join('');

    elements.dateOptions.innerHTML = html;
  }

  function renderSlots() {
    if (!state.selection.date) {
      elements.slotHint.textContent = '先に受取日を選ぶと、空き状況が表示されます。';
      elements.slotOptions.innerHTML = '<p class="reserve-slot-empty">先に受取日を選んでください。</p>';
      return;
    }

    var date = state.selection.date;
    elements.slotHint.textContent = formatDateLong(date) + 'の受取時間を選んでください。13:00〜13:20の5分ごとです。';

    if (state.availability !== 'ready') {
      elements.slotOptions.innerHTML = '<p class="reserve-slot-empty">'
        + (state.availability === 'loading' ? '空き状況を確認中です…' : '空き状況を取得できませんでした。')
        + '</p>';
      return;
    }

    var html = slots.map(function (slot) {
      var remaining = remainingOf(date, slot);
      var disabled = remaining <= 0;
      var checked = state.selection.slot === slot && !disabled;
      return '<div class="reserve-slot-option">'
        + '<input type="radio" id="slot-' + escapeHtml(slot.replace(':', '-')) + '" name="slot" value="' + escapeHtml(slot) + '"'
        + (checked ? ' checked' : '') + (disabled ? ' disabled' : '') + '>'
        + '<label for="slot-' + escapeHtml(slot.replace(':', '-')) + '">'
        + '<span class="slot-time">' + escapeHtml(slot) + '</span>'
        + '<span class="slot-remain">' + (disabled ? '満席' : '残り' + remaining + '個') + '</span>'
        + '</label>'
        + '</div>';
    }).join('');
    elements.slotOptions.innerHTML = html;
  }

  function getMaxQuantity() {
    if (!state.selection.date || !state.selection.slot) return maxQuantity;
    if (state.availability !== 'ready') return maxQuantity;
    var remaining = remainingOf(state.selection.date, state.selection.slot);
    if (remaining <= 0) return 1;
    return Math.max(1, Math.min(maxQuantity, remaining));
  }

  function clampQuantity(value) {
    var max = getMaxQuantity();
    if (!isFinite(value)) return 1;
    return Math.min(Math.max(1, Math.round(value)), max);
  }

  function setQuantity(value) {
    state.selection.quantity = clampQuantity(value);
    elements.quantityInput.value = String(state.selection.quantity);
    updateQuantityUI(false);
    clearError(document.getElementById('quantity-card'), elements.quantityError);
  }

  function updateQuantityUI(updateInput) {
    var max = getMaxQuantity();
    if (!isFinite(state.selection.quantity)) state.selection.quantity = 1;
    if (state.selection.quantity > max) state.selection.quantity = max;
    if (state.selection.quantity < 1) state.selection.quantity = 1;
    if (updateInput) elements.quantityInput.value = String(state.selection.quantity);
    elements.quantityInput.setAttribute('max', String(max));
    elements.quantityMinus.disabled = state.selection.quantity <= 1;
    elements.quantityPlus.disabled = state.selection.quantity >= max;

    if (state.selection.date && state.selection.slot && state.availability === 'ready') {
      var remaining = remainingOf(state.selection.date, state.selection.slot);
      elements.quantityHint.textContent = '1回につき1〜' + max + '個まで注文できます。';
      elements.quantityNote.textContent = formatDateLong(state.selection.date) + ' ' + state.selection.slot
        + 'の枠は残り' + remaining + '個です。';
    } else {
      elements.quantityHint.textContent = '1回につき1〜' + maxQuantity + '個まで注文できます。';
      elements.quantityNote.textContent = state.availability === 'ready'
        ? '受取日と時間を選ぶと、注文できる数が表示されます。'
        : '空き状況を確認しています…';
    }

    if (priceYen > 0) {
      var total = priceYen * state.selection.quantity;
      elements.quantityPrice.innerHTML = '参考価格 <strong>' + escapeHtml(formatYen(total)) + '</strong>（当日お支払い）';
    } else {
      elements.quantityPrice.textContent = 'お支払いは当日、販売ブースで。';
    }
    updateSelectionSummary();
  }

  function updateSelectionSummary() {
    if (!elements.selectionSummary) return;
    var selection = state.selection;
    if (!selection.date) {
      elements.selectionSummary.textContent = '受取日を選ぶと、ここにご予約内容が表示されます。';
      return;
    }
    if (!selection.slot) {
      elements.selectionSummary.textContent = formatDateLong(selection.date) + ' の受取時間を選んでください。';
      return;
    }
    elements.selectionSummary.textContent = formatDateLong(selection.date) + ' ' + selection.slot
      + ' の枠で ' + selection.quantity + '個 のご予約です。';
  }

  function formatYen(value) {
    try {
      return Number(value).toLocaleString('ja-JP') + '円';
    } catch (error) {
      return String(value) + '円';
    }
  }

  /* ---------- 入力チェック ---------- */

  function validateDate() {
    var nowPassed = state.selection.date && isDeadlinePassed(state.selection.date);
    if (!state.selection.date || nowPassed) {
      showError(elements.dateCard, elements.dateError,
        nowPassed ? 'この販売日の受付は終了しました。別の日を選んでください。' : '受取日を選んでください。');
      return false;
    }
    if (state.availability !== 'ready' || dateRemaining(state.selection.date) <= 0) {
      showError(elements.dateCard, elements.dateError, 'この販売日は満席になりました。別の日を選んでください。');
      return false;
    }
    clearError(elements.dateCard, elements.dateError);
    return true;
  }

  function validateSlot() {
    if (!validateDate()) {
      showStep(1);
      return false;
    }
    if (!state.selection.slot) {
      showError(elements.slotCard, elements.slotError, '受取時間を選んでください。');
      return false;
    }
    if (state.availability !== 'ready' || remainingOf(state.selection.date, state.selection.slot) <= 0) {
      showError(elements.slotCard, elements.slotError, 'この時間枠は満席になりました。別の枠を選んでください。');
      return false;
    }
    clearError(elements.slotCard, elements.slotError);
    return true;
  }

  function validateDetails() {
    if (!validateSlot()) {
      showStep(state.selection.date ? 2 : 1);
      return false;
    }

    var valid = true;
    var max = getMaxQuantity();
    var qty = state.selection.quantity;
    if (!isFinite(qty) || qty < 1 || qty > max || qty > maxQuantity) {
      showError(document.getElementById('quantity-card'), elements.quantityError,
        '注文数は1〜' + max + '個の範囲で選んでください。');
      valid = false;
    } else {
      clearError(document.getElementById('quantity-card'), elements.quantityError);
    }

    var name = elements.nameInput.value.trim();
    if (!name) {
      showError(document.getElementById('name-card'), elements.nameError, 'お名前を入力してください（呼び出し用）。');
      valid = false;
    } else if (name.length > 20) {
      showError(document.getElementById('name-card'), elements.nameError, 'お名前は20文字以内で入力してください。');
      valid = false;
    } else {
      clearError(document.getElementById('name-card'), elements.nameError);
    }

    if (!valid) {
      elements.sendStatus.textContent = '入力内容を確認してください。';
      return false;
    }
    return true;
  }

  function showError(card, errorEl, message) {
    if (card) card.classList.add('is-missing');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  function clearError(card, errorEl) {
    if (card) card.classList.remove('is-missing');
    if (errorEl) errorEl.hidden = true;
  }

  /* ---------- 画面（1ステップ＝1画面）の切り替え ---------- */

  function setStepView(step) {
    state.step = step;
    elements.stepDate.hidden = step !== 1;
    elements.stepSlot.hidden = step !== 2;
    elements.stepQuantity.hidden = step !== 3;
    elements.availabilityStatus.hidden = !state.authed;
    updateSteps(step);
  }

  function showStep(step) {
    elements.form.hidden = false;
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    elements.confirmStatus.textContent = '';
    elements.confirmSend.innerHTML = idleConfirmHtml;
    elements.confirmSend.disabled = false;
    elements.confirmBack.disabled = false;
    elements.form.setAttribute('aria-busy', 'false');
    elements.confirmView.setAttribute('aria-busy', 'false');
    document.title = originalTitle;

    if (step === 2) renderSlots();
    if (step === 3) {
      updateQuantityUI(true);
      updateSelectionSummary();
    }
    setStepView(step);

    var target = step === 1 ? elements.stepDate : step === 2 ? elements.stepSlot : elements.stepQuantity;
    var heading = target.querySelector('h1, h2');
    scrollToTarget(target);
    window.setTimeout(function () {
      if (heading) heading.focus({ preventScroll: true });
    }, 320);
  }

  /* ---------- 確認・送信 ---------- */

  function prepareConfirm() {
    state.pending = {
      requestId: createUuid(),
      pickupCode: createPickupCode(),
      date: state.selection.date,
      slot: state.selection.slot,
      quantity: state.selection.quantity,
      name: elements.nameInput.value.trim(),
      website: elements.website.value,
      uid: state.user ? state.user.uid : '',
      email: state.user ? state.user.email : ''
    };
  }

  function showConfirm() {
    renderConfirm();
    elements.form.hidden = true;
    elements.successView.hidden = true;
    elements.confirmView.hidden = false;
    elements.availabilityStatus.hidden = true;
    elements.confirmStatus.textContent = '';
    elements.confirmSend.innerHTML = idleConfirmHtml;
    elements.confirmSend.disabled = false;
    elements.confirmBack.disabled = false;
    updateSteps(4);
    document.title = '予約内容の確認｜e-konnyaku';
    scrollToTarget(elements.confirmView);
    window.setTimeout(function () { elements.confirmView.focus({ preventScroll: true }); }, 320);
  }

  function renderConfirm() {
    var pending = state.pending;
    if (!pending) return;
    var rows = [
      { no: '日', label: '受取日', value: formatDateLong(pending.date) },
      { no: '時', label: '受取時間', value: pending.slot + '（13:00〜13:20の枠）' },
      { no: '数', label: '注文数', value: pending.quantity + '個' },
      { no: '名', label: 'お名前', value: pending.name }
    ];
    if (pending.email) {
      rows.push({ no: '@', label: '予約アカウント', value: pending.email });
    }
    if (priceYen > 0) {
      rows.push({ no: '¥', label: 'お支払い（当日）', value: '参考 ' + formatYen(priceYen * pending.quantity) + '（販売ブースでお支払いください）' });
    }
    elements.confirmList.innerHTML = rows.map(function (row) {
      return '<div class="confirm-item">'
        + '<div class="confirm-item-main">'
        + '<span class="confirm-no" aria-hidden="true">' + escapeHtml(row.no) + '</span>'
        + '<div><p class="confirm-question">' + escapeHtml(row.label) + '</p>'
        + '<p class="confirm-answer">' + escapeHtml(row.value) + '</p></div>'
        + '</div>'
        + '</div>';
    }).join('');
  }

  function showForm(step) {
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    elements.form.hidden = false;
    elements.confirmStatus.textContent = '';
    elements.sendStatus.textContent = '';
    elements.confirmSend.innerHTML = idleConfirmHtml;
    elements.confirmSend.disabled = false;
    elements.confirmBack.disabled = false;
    showStep(step || 1);
  }

  function sendReservation() {
    if (state.sending) return;
    if (!state.pending) return;

    var pending = state.pending;
    if (isDeadlinePassed(pending.date)) {
      elements.confirmStatus.textContent = 'この販売日の受付は終了しました。入力に戻って別の日を選んでください。';
      return;
    }
    if (remainingOf(pending.date, pending.slot) < pending.quantity) {
      elements.confirmStatus.textContent = 'この時間枠の空きが変わりました。入力に戻って数量または枠を選び直してください。';
      loadAvailability({ silent: true });
      return;
    }

    // 画面に見えない項目が埋まっていたら、保存せずに完了したように見せる
    if (String(elements.website.value || '') !== '') {
      showSuccess(pending);
      return;
    }

    setSending(true);
    elements.confirmStatus.textContent = '予約を送信しています…';
    var loaderShown = showLoader();
    var loaderStartedAt = Date.now();
    var finishSend = function (action) {
      var wait = loaderShown ? Math.max(0, 420 - (Date.now() - loaderStartedAt)) : 0;
      window.setTimeout(function () {
        if (loaderShown) hideLoader();
        action();
      }, wait);
    };

    saveReservation(pending).then(function () {
      finishSend(function () { showSuccess(pending); });
    }).catch(function (error) {
      finishSend(function () {
        if (error && error.code === 'slot-full') {
          elements.confirmStatus.textContent = '申し訳ありません。この時間枠は満席になりました。入力に戻って別の枠を選んでください。';
          loadAvailability({ silent: true });
        } else {
          var message = firestoreErrorMessage(error);
          elements.confirmStatus.textContent = message;
          var code = error && error.code ? String(error.code) : '';
          if (isDebugEnabled() && code.indexOf('permission-denied') !== -1) {
            elements.confirmStatus.textContent = message + '［調査中…］';
            buildDebugReport(error, pending).then(function (detail) {
              elements.confirmStatus.textContent = message + detail;
            });
          }
        }
      });
    }).finally(function () {
      setSending(false);
    });
  }

  function isDebugEnabled() {
    try {
      return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch (e) {
      return false;
    }
  }

  // ?debug=1 のときだけ、権限エラーの調査に必要な最小限の情報を画面に添える。
  function buildDebugReport(error, pending) {
    var user = state.user || {};
    var projectId = (config.firebase && config.firebase.projectId) ? String(config.firebase.projectId) : '';
    var pieces = [
      'project=' + projectId,
      'uid=' + (user.uid || ''),
      'emailVerified=' + (user.emailVerified === true ? 'true' : String(user.emailVerified)),
      'code=' + (error && error.code ? String(error.code) : ''),
      'message=' + (error && error.message ? String(error.message).replace(/\s+/g, ' ') : '')
    ];
    if (pending) {
      pieces.push(
        'date=' + String(pending.date || ''),
        'slot=' + String(pending.slot || ''),
        'quantity=' + String(pending.quantity),
        'nameLen=' + String(String(pending.name || '').length),
        'pickupCode=' + String(pending.pickupCode || ''),
        'ridLen=' + String(String(pending.requestId || '').length),
        'pageUrlLen=' + String(String(window.location.href || '').length)
      );
    }
    var tasks = [];
    try {
      var auth = firebaseClient && firebaseClient.auth ? firebaseClient.auth() : null;
      if (auth && auth.currentUser) {
        tasks.push(auth.currentUser.getIdTokenResult().then(function (result) {
          var claims = (result && result.claims) || {};
          return 'token_email=' + String(claims.email || '')
            + ' token_email_verified=' + String(claims.email_verified)
            + ' sign_in_provider=' + String(claims.firebase && claims.firebase.sign_in_provider ? claims.firebase.sign_in_provider : '');
        }).catch(function (tokenError) {
          return 'token_error=' + String(tokenError && tokenError.code ? tokenError.code : tokenError);
        }));
      }
    } catch (authError) {
      tasks.push(Promise.resolve('token_error=' + String(authError)));
    }
    try {
      var db = firebaseClient.db();
      if (user.uid) {
        tasks.push(db.collection('reserveReservations').where('uid', '==', user.uid).limit(1).get().then(function (snapshot) {
          return 'read_reservations=ok(' + snapshot.size + ')';
        }).catch(function (readError) {
          return 'read_reservations=denied(' + String(readError && readError.code ? readError.code : readError) + ')';
        }));
        var date = pending && pending.date ? pending.date : '';
        tasks.push(db.collection('reserveUserDays').doc(user.uid + '_' + date).get().then(function (snapshot) {
          return 'read_userday=ok(exists=' + String(snapshot.exists) + ')';
        }).catch(function (readError) {
          return 'read_userday=denied(' + String(readError && readError.code ? readError.code : readError) + ')';
        }));
      }
    } catch (dbError) {
      tasks.push(Promise.resolve('probe_error=' + String(dbError)));
    }
    return Promise.all(tasks).then(function (results) {
      return '［debug ' + pieces.concat(results).join(' ') + '］';
    });
  }

  function setSending(isSending) {
    state.sending = isSending;
    elements.confirmSend.disabled = isSending;
    elements.confirmBack.disabled = isSending;
    elements.confirmView.setAttribute('aria-busy', String(isSending));
    elements.confirmSend.innerHTML = isSending ? '送信中…' : idleConfirmHtml;
  }

  function saveReservation(pending) {
    return new Promise(function (resolve, reject) {
      if (!firebaseClient || typeof firebaseClient.isConfigured !== 'function' || !firebaseClient.isConfigured()) {
        reject(new Error('not-configured'));
        return;
      }

      var db;
      try {
        db = firebaseClient.db();
      } catch (error) {
        reject(new Error('not-configured'));
        return;
      }

      if (!pending.uid) {
        reject(new Error('not-authenticated'));
        return;
      }

      var slotDocId = slotId(pending.date, pending.slot);
      var slotRef = db.collection('reserveSlots').doc(slotDocId);
      var reservationRef = db.collection('reserveReservations').doc(pending.requestId);
      var userDayRef = db.collection('reserveUserDays').doc(pending.uid + '_' + pending.date);
      var serverTimestamp = firebaseClient.serverTimestamp;

      var finished = false;
      var timer = window.setTimeout(function () {
        if (finished) return;
        finished = true;
        reject(new Error('timeout'));
      }, 25000);

      db.runTransaction(function (transaction) {
        return Promise.all([
          transaction.get(slotRef),
          transaction.get(userDayRef)
        ]).then(function (snapshots) {
          var snapshot = snapshots[0];
          var daySnapshot = snapshots[1];
          if (daySnapshot.exists) {
            var dayError = new Error('この日はすでに予約済みです。');
            dayError.code = 'already-booked';
            throw dayError;
          }
          var currentReserved = snapshot.exists ? Math.max(0, Number(snapshot.data().reserved) || 0) : 0;
          if (currentReserved + pending.quantity > capacity) {
            var fullError = new Error('この時間枠は満席になりました。');
            fullError.code = 'slot-full';
            throw fullError;
          }

          transaction.set(reservationRef, {
            date: pending.date,
            slot: pending.slot,
            quantity: pending.quantity,
            name: pending.name,
            pickupCode: pending.pickupCode,
            status: 'reserved',
            uid: pending.uid,
            email: pending.email,
            pageUrl: String(window.location.href).slice(0, 500),
            createdAt: serverTimestamp()
          });

          transaction.set(slotRef, {
            date: pending.date,
            slot: pending.slot,
            capacity: capacity,
            reserved: currentReserved + pending.quantity,
            lastReservationId: pending.requestId,
            updatedAt: serverTimestamp()
          });

          transaction.set(userDayRef, {
            uid: pending.uid,
            date: pending.date,
            reservationId: pending.requestId,
            quantity: pending.quantity,
            createdAt: serverTimestamp()
          });
          return true;
        });
      }).then(function () {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        resolve();
      }).catch(function (error) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        reject(error);
      });
    });
  }

  function firestoreErrorMessage(error) {
    if (window.console && typeof window.console.error === 'function') {
      window.console.error('[e-konnyaku reserve] reservation failed', error);
    }
    if (error && error.message === 'not-configured') {
      return '予約の送信先が設定されていません。管理者に連絡してください。';
    }
    if (error && error.message === 'timeout') {
      return '送信に時間がかかっています。通信環境を確認して、もう一度お試しください。予約番号が表示されるまで確定ではありません。';
    }
    if (error && error.message === 'not-authenticated') {
      return 'ログインしてから予約してください。ログインの有効期限が切れている場合は、もう一度ログインしてください。';
    }
    var code = error && error.code ? String(error.code) : '';
    if (code === 'slot-full') return 'この時間枠は満席になりました。入力に戻って別の枠を選んでください。';
    if (code === 'already-booked') {
      return 'この日はすでに予約済みです。1人1日1件までです。マイページで控えを確認してください。';
    }
    if (code.indexOf('permission-denied') !== -1) {
      return '予約を受け付けられませんでした。学校のアカウントでログインしているか確認し、時間をおいてもう一度お試しください。';
    }
    if (code.indexOf('unavailable') !== -1 || code.indexOf('deadline-exceeded') !== -1) {
      return '通信が不安定で予約を送信できませんでした。通信環境を確認して、もう一度お試しください。';
    }
    if (code.indexOf('aborted') !== -1) {
      return 'ほかの予約と重なりました。もう一度お試しください。';
    }
    return '予約を送信できませんでした。通信環境を確認して、もう一度お試しください。';
  }

  function showSuccess(pending) {
    state.lastPayload = pending;
    elements.pickupCode.textContent = pending.pickupCode;
    elements.copyStatus.textContent = 'この画面をスクリーンショットするか、予約番号を控えてください。';
    elements.copyStatus.className = 'pickup-note';
    var savedToMyPage = rememberReservation(pending);
    if (savedToMyPage) {
      elements.copyStatus.textContent = 'この端末のマイページに控えを保存しました。予約番号も控えてください。';
    }

    var rows = [
      ['受取日', formatDateLong(pending.date)],
      ['受取時間', pending.slot + '（13:00〜13:20）'],
      ['注文数', pending.quantity + '個']
    ];
    if (pending.name) rows.push(['お名前', pending.name]);
    if (pending.email) rows.push(['予約アカウント', pending.email]);
    if (priceYen > 0) rows.push(['お支払い（当日）', '参考 ' + formatYen(priceYen * pending.quantity)]);
    rows.push(['受取場所', pickupName + (pickupAddress ? '（' + pickupAddress + '）' : '')]);
    elements.successSummary.innerHTML = rows.map(function (row) {
      return '<div><dt>' + escapeHtml(row[0]) + '</dt><dd>' + escapeHtml(row[1]) + '</dd></div>';
    }).join('');

    // 予約済み数を画面内でも更新し、再予約時にすぐ反映する
    var id = slotId(pending.date, pending.slot);
    state.reserved[id] = Math.max(0, Number(state.reserved[id]) || 0) + pending.quantity;

    elements.form.hidden = true;
    elements.confirmView.hidden = true;
    elements.availabilityStatus.hidden = true;
    elements.successView.hidden = false;
    state.pending = null;
    updateSteps(5);
    document.title = '予約を受け付けました｜e-konnyaku';
    scrollToTarget(elements.successView);
    window.setTimeout(function () { elements.successView.focus({ preventScroll: true }); }, 320);
  }

  function copyPickupCode() {
    var code = elements.pickupCode.textContent || '';
    if (!code) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(code).then(function () {
        elements.copyStatus.textContent = '予約番号をコピーしました。';
        elements.copyStatus.className = 'pickup-note is-copied';
      }).catch(function () {
        elements.copyStatus.textContent = 'コピーできませんでした。予約番号を控えてください。';
        elements.copyStatus.className = 'pickup-note is-error';
      });
    } else {
      elements.copyStatus.textContent = 'このブラウザではコピーできません。予約番号を控えてください。';
      elements.copyStatus.className = 'pickup-note is-error';
    }
  }

  function resetSelection() {
    elements.form.reset();
    state.selection = { date: '', slot: '', quantity: 1, name: '' };
    state.pending = null;
    elements.nameCount.textContent = '0';
    elements.sendStatus.textContent = '';
    elements.confirmStatus.textContent = '';
    elements.confirmSend.innerHTML = idleConfirmHtml;
    elements.confirmSend.disabled = false;
    elements.confirmBack.disabled = false;
    [elements.dateCard, elements.slotCard, document.getElementById('quantity-card'), document.getElementById('name-card')].forEach(function (card) {
      if (card) card.classList.remove('is-missing');
    });
    [elements.dateError, elements.slotError, elements.quantityError, elements.nameError].forEach(function (errorEl) {
      if (errorEl) errorEl.hidden = true;
    });
    document.title = originalTitle;
    setStepView(1);
    renderDates();
    renderSlots();
    updateQuantityUI(true);
    updateSelectionSummary();
  }

  function resetForm() {
    resetSelection();
    elements.form.hidden = !state.authed;
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    if (state.authed) {
      elements.availabilityStatus.hidden = false;
      loadAvailability();
      scrollToTarget(elements.stepDate);
    }
  }

  function rememberReservation(pending) {
    if (!pending || pending.website || !window.localStorage) return false;
    try {
      var list = readSavedReservations();
      list = list.filter(function (item) {
        return item && item.id !== pending.requestId;
      });
      list.unshift({
        id: pending.requestId,
        pickupCode: pending.pickupCode,
        date: pending.date,
        slot: pending.slot,
        quantity: pending.quantity,
        name: pending.name || '',
        email: pending.email || '',
        uid: pending.uid || '',
        status: 'reserved',
        priceYen: priceYen,
        pickupName: pickupName,
        pickupAddress: pickupAddress,
        savedAt: new Date().toISOString()
      });
      if (list.length > 20) list = list.slice(0, 20);
      window.localStorage.setItem(storageKey, JSON.stringify(list));
      return true;
    } catch (error) {
      return false;
    }
  }

  function readSavedReservations() {
    try {
      var raw = window.localStorage.getItem(storageKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function updateSteps(step) {
    if (!elements.steps) return;
    Array.prototype.forEach.call(elements.steps.querySelectorAll('[data-step]'), function (item) {
      var index = Number(item.getAttribute('data-step'));
      item.classList.toggle('is-current', index === step);
      item.classList.toggle('is-done', index < step);
    });
  }

  function scrollToTarget(target) {
    if (!target) return;
    target.scrollIntoView({ behavior: motionBehavior(), block: 'start' });
  }

  function motionBehavior() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function createUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function createPickupCode() {
    var length = 8;
    var code = '';
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      var bytes = new Uint8Array(length * 2);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length && code.length < length; i++) {
        var limit = 256 - (256 % pickupAlphabet.length);
        if (bytes[i] >= limit) continue;
        code += pickupAlphabet.charAt(bytes[i] % pickupAlphabet.length);
      }
    }
    while (code.length < length) {
      code += pickupAlphabet.charAt(Math.floor(Math.random() * pickupAlphabet.length));
    }
    return code;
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
