(function () {
  'use strict';

  var config = window.KONNYAKU_RESERVE_CONFIG || {};
  var firebaseClient = window.KONNYAKU_RESERVE_FIREBASE || null;
  var saleDates = Array.isArray(config.saleDates) ? config.saleDates.slice() : [];
  var slots = Array.isArray(config.slots) ? config.slots.slice() : [];
  var capacity = Math.max(1, Number(config.slotCapacity) || 4);
  var weekdays = ['日', '月', '火', '水', '木', '金', '土'];

  var hasFirebase = Boolean(firebaseClient && typeof firebaseClient.isConfigured === 'function' && firebaseClient.isConfigured());
  var auth = null;
  var db = null;
  if (hasFirebase) {
    try {
      auth = firebaseClient.auth();
      db = firebaseClient.db();
    } catch (error) {
      hasFirebase = false;
    }
  }

  var statusLabels = {
    reserved: '予約中',
    picked_up: '受取済み',
    cancelled: 'キャンセル'
  };

  var elements = {
    loginView: document.getElementById('login-view'),
    dashboardView: document.getElementById('dashboard-view'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    togglePassword: document.getElementById('toggle-password'),
    loginButton: document.getElementById('login-button'),
    loginError: document.getElementById('login-error'),
    setupNote: document.getElementById('setup-note'),
    demoButton: document.getElementById('demo-button'),
    logoutButton: document.getElementById('logout-button'),
    demoBanner: document.getElementById('demo-banner'),
    demoExit: document.getElementById('demo-exit'),
    dashboardSummary: document.getElementById('dashboard-summary'),
    dashboardError: document.getElementById('dashboard-error'),
    summaryGrid: document.getElementById('summary-grid'),
    slotMatrix: document.getElementById('slot-matrix'),
    lastUpdated: document.getElementById('last-updated'),
    dateFilters: document.getElementById('date-filters'),
    statusFilter: document.getElementById('status-filter'),
    autoRefresh: document.getElementById('auto-refresh'),
    orderList: document.getElementById('order-list'),
    orderCount: document.getElementById('order-count'),
    ordersEmpty: document.getElementById('orders-empty'),
    ordersEmptyTitle: document.getElementById('orders-empty-title'),
    ordersEmptyText: document.getElementById('orders-empty-text'),
    refreshButton: document.getElementById('refresh-button'),
    csvButton: document.getElementById('csv-button'),
    printButton: document.getElementById('print-button'),
    toast: document.getElementById('admin-toast')
  };

  var loginIdleHtml = elements.loginButton.innerHTML;
  var state = {
    user: null,
    demo: false,
    autoRefresh: true,
    reservations: [],
    slots: {},
    loadedReservations: false,
    loadedSlots: false,
    loading: false,
    listeners: [],
    requestSeq: 0,
    dateFilter: 'all',
    statusFilter: 'all',
    loginMessage: '',
    toastTimer: null,
    demoData: null
  };

  init();

  function init() {
    if (!saleDates.length || !slots.length) {
      showLoginError('予約の設定を読み込めませんでした。reserve/config.js を確認してください。');
    }

    if (!hasFirebase) {
      elements.setupNote.hidden = false;
      elements.demoButton.hidden = false;
      elements.loginButton.disabled = true;
    }

    bindEvents();
    buildDateFilters();

    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      openDemo();
      return;
    }

    if (!hasFirebase) return;

    auth.onAuthStateChanged(function (user) {
      if (user) {
        state.user = user;
        state.demo = false;
        enterDashboard();
      } else {
        state.user = null;
        leaveDashboard();
      }
    });
  }

  function bindEvents() {
    elements.loginForm.addEventListener('submit', handleLogin);
    [elements.loginEmail, elements.loginPassword].forEach(function (input) {
      input.addEventListener('input', function () {
        if (elements.loginError.textContent) showLoginError('');
      });
    });
    elements.togglePassword.addEventListener('click', togglePassword);
    elements.demoButton.addEventListener('click', openDemo);
    elements.demoExit.addEventListener('click', closeDemo);
    elements.logoutButton.addEventListener('click', function () {
      logout();
    });
    elements.refreshButton.addEventListener('click', function () {
      refreshData();
    });
    elements.csvButton.addEventListener('click', downloadCsv);
    elements.printButton.addEventListener('click', function () { window.print(); });
    elements.autoRefresh.addEventListener('change', function () {
      state.autoRefresh = elements.autoRefresh.checked;
      if (state.demo) {
        elements.autoRefresh.checked = false;
        state.autoRefresh = false;
        return;
      }
      if (state.autoRefresh) {
        startRealtime();
      } else {
        stopListeners();
        if (state.user) loadOnce();
      }
    });

    elements.dateFilters.addEventListener('click', function (event) {
      var button = event.target.closest('[data-date-filter]');
      if (!button) return;
      state.dateFilter = button.getAttribute('data-date-filter') || 'all';
      updateDateFilterButtons();
      renderOrders();
    });

    elements.statusFilter.addEventListener('change', function () {
      state.statusFilter = elements.statusFilter.value || 'all';
      renderOrders();
    });

    elements.orderList.addEventListener('click', handleOrderClick);
  }

  /* ---------- ログイン ---------- */

  function handleLogin(event) {
    event.preventDefault();
    var email = elements.loginEmail.value.trim();
    var password = elements.loginPassword.value;

    if (!hasFirebase) {
      showLoginError('Firebaseの設定がまだ入っていません。管理者に連絡してください。');
      return;
    }
    if (!email) {
      showLoginError('メールアドレスを入力してください。');
      elements.loginEmail.focus();
      return;
    }
    if (!password) {
      showLoginError('パスワードを入力してください。');
      elements.loginPassword.focus();
      return;
    }

    setLoginBusy(true);
    showLoginError('');
    auth.signInWithEmailAndPassword(email, password).then(function () {
      elements.loginPassword.value = '';
      showToast('ログインしました。');
    }).catch(function (error) {
      showLoginError(authErrorMessage(error));
      elements.loginPassword.focus();
      elements.loginPassword.select();
    }).finally(function () {
      setLoginBusy(false);
    });
  }

  function setLoginBusy(isBusy) {
    elements.loginButton.disabled = isBusy || !hasFirebase;
    elements.loginButton.innerHTML = isBusy
      ? 'ログインしています…'
      : loginIdleHtml;
  }

  function authErrorMessage(error) {
    var code = error && error.code ? String(error.code) : '';
    if (code === 'auth/invalid-email') return 'メールアドレスの形式を確認してください。';
    if (code === 'auth/user-not-found' || code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return 'メールアドレスまたはパスワードが違います。';
    }
    if (code === 'auth/too-many-requests') return 'ログインの試行が多すぎます。時間をおいてお試しください。';
    if (code === 'auth/network-request-failed') return '通信できませんでした。通信環境を確認してください。';
    return 'ログインできませんでした。設定を確認してください。';
  }

  function togglePassword() {
    var isPassword = elements.loginPassword.type === 'password';
    elements.loginPassword.type = isPassword ? 'text' : 'password';
    elements.togglePassword.textContent = isPassword ? '隠す' : '表示';
    elements.togglePassword.setAttribute('aria-pressed', String(isPassword));
    elements.togglePassword.setAttribute('aria-label', isPassword ? 'パスワードを隠す' : 'パスワードを表示');
  }

  function showLoginError(message) {
    elements.loginError.textContent = message || '';
  }

  function enterDashboard() {
    state.demo = false;
    state.loading = false;
    elements.loginView.hidden = true;
    elements.dashboardView.hidden = false;
    elements.logoutButton.hidden = false;
    elements.demoBanner.hidden = true;
    elements.autoRefresh.disabled = false;
    elements.autoRefresh.checked = state.autoRefresh;
    elements.csvButton.disabled = false;
    elements.dashboardError.hidden = true;
    showLoginError('');

    state.reservations = [];
    state.slots = {};
    state.loadedReservations = false;
    state.loadedSlots = false;
    elements.dashboardSummary.textContent = '予約を読み込んでいます…';
    elements.lastUpdated.textContent = '最終更新 —';
    elements.summaryGrid.innerHTML = '';
    elements.slotMatrix.innerHTML = '';
    elements.orderList.innerHTML = '';
    elements.ordersEmpty.hidden = true;
    elements.orderCount.textContent = '0件';

    if (state.autoRefresh) {
      startRealtime();
    } else {
      loadOnce();
    }
  }

  function leaveDashboard() {
    stopListeners();
    state.user = null;
    state.reservations = [];
    state.slots = {};
    state.loadedReservations = false;
    state.loadedSlots = false;
    state.loading = false;
    state.requestSeq += 1;
    state.dateFilter = 'all';
    state.statusFilter = 'all';
    elements.statusFilter.value = 'all';
    elements.autoRefresh.checked = state.autoRefresh;
    elements.autoRefresh.disabled = false;
    elements.loginView.hidden = false;
    elements.dashboardView.hidden = true;
    elements.logoutButton.hidden = true;
    elements.demoBanner.hidden = true;
    elements.dashboardError.hidden = true;
    elements.dashboardSummary.textContent = '予約を読み込んでいます…';
    elements.lastUpdated.textContent = '最終更新 —';
    elements.summaryGrid.innerHTML = '';
    elements.slotMatrix.innerHTML = '';
    elements.orderList.innerHTML = '';
    elements.orderCount.textContent = '0件';
    elements.ordersEmpty.hidden = true;
    elements.loginEmail.value = '';
    elements.loginPassword.value = '';
    elements.loginPassword.type = 'password';
    elements.togglePassword.textContent = '表示';
    elements.togglePassword.setAttribute('aria-pressed', 'false');
    elements.loginButton.disabled = !hasFirebase;
    setLoginBusy(false);
    var message = state.loginMessage;
    state.loginMessage = '';
    showLoginError(message || '');
  }

  function logout(message) {
    if (state.demo) {
      closeDemo();
      return;
    }
    state.loginMessage = message || '';
    stopListeners();
    if (auth && state.user) {
      auth.signOut().catch(function () {
        leaveDashboard();
      });
      return;
    }
    leaveDashboard();
  }

  /* ---------- 読み込み ---------- */

  function startRealtime() {
    stopListeners();
    if (state.demo || !state.user || !db) return;
    state.loading = true;
    state.loadedReservations = false;
    state.loadedSlots = false;
    state.reservations = [];
    state.slots = {};
    hideDashboardError();
    elements.dashboardSummary.textContent = '予約を読み込んでいます…';

    var resUnsub = db.collection('reserveReservations').onSnapshot(function (snapshot) {
      if (!state.user) return;
      state.reservations = snapshot.docs.map(function (doc) {
        return normalizeReservation(doc.id, doc.data());
      }).filter(Boolean);
      state.loadedReservations = true;
      maybeRender();
    }, onSnapshotError);

    var slotUnsub = db.collection('reserveSlots').onSnapshot(function (snapshot) {
      if (!state.user) return;
      var map = {};
      snapshot.docs.forEach(function (doc) {
        map[doc.id] = normalizeSlot(doc.data());
      });
      state.slots = map;
      state.loadedSlots = true;
      maybeRender();
    }, onSnapshotError);

    state.listeners = [resUnsub, slotUnsub];
  }

  function maybeRender() {
    if (!state.user) return;
    if (!state.loadedReservations || !state.loadedSlots) return;
    state.loading = false;
    renderAll();
    elements.lastUpdated.textContent = '最終更新 ' + formatClock(new Date()) + '（リアルタイム）';
    hideDashboardError();
  }

  function onSnapshotError(error) {
    if (!state.user) return;
    state.loading = false;
    stopListeners();
    if (state.autoRefresh) {
      state.autoRefresh = false;
      elements.autoRefresh.checked = false;
    }
    handleDashboardError(error);
  }

  function stopListeners() {
    state.listeners.forEach(function (unsubscribe) {
      try {
        if (typeof unsubscribe === 'function') unsubscribe();
      } catch (error) {
        // 購読解除の失敗は無視してよい
      }
    });
    state.listeners = [];
  }

  function loadOnce() {
    if (state.demo) {
      renderAll();
      return;
    }
    if (!state.user || !db) return;
    var seq = ++state.requestSeq;
    state.loading = true;
    hideDashboardError();
    elements.dashboardSummary.textContent = '予約を読み込んでいます…';

    Promise.all([
      db.collection('reserveReservations').get(),
      db.collection('reserveSlots').get()
    ]).then(function (results) {
      if (seq !== state.requestSeq || !state.user) return;
      state.reservations = results[0].docs.map(function (doc) {
        return normalizeReservation(doc.id, doc.data());
      }).filter(Boolean);
      var map = {};
      results[1].docs.forEach(function (doc) {
        map[doc.id] = normalizeSlot(doc.data());
      });
      state.slots = map;
      state.loadedReservations = true;
      state.loadedSlots = true;
      state.loading = false;
      renderAll();
      elements.lastUpdated.textContent = '最終更新 ' + formatClock(new Date());
      hideDashboardError();
    }).catch(function (error) {
      if (seq !== state.requestSeq || !state.user) return;
      state.loading = false;
      handleDashboardError(error);
    });
  }

  function refreshData() {
    if (state.demo) {
      state.reservations = buildDemoReservations();
      rebuildDemoSlots();
      renderAll();
      elements.lastUpdated.textContent = '最終更新 ' + formatClock(new Date()) + '（サンプル）';
      showToast('サンプルデータを再表示しました。');
      return;
    }
    if (!state.user) return;
    hideDashboardError();
    if (state.autoRefresh) {
      startRealtime();
    } else {
      loadOnce();
    }
  }

  function handleDashboardError(error) {
    var code = error && error.code ? String(error.code) : '';
    if (code.indexOf('permission-denied') !== -1) {
      explainPermissionDenied();
      return;
    }
    var message = code.indexOf('unavailable') !== -1 || code.indexOf('failed-precondition') !== -1
      ? '通信できませんでした。通信環境を確認して、もう一度お試しください。'
      : (error && error.message ? error.message : '予約を読み込めませんでした。');
    showDashboardError(message);
  }

  function explainPermissionDenied() {
    var uid = state.user && state.user.uid ? String(state.user.uid) : '';
    var projectId = (config.firebase && config.firebase.projectId) ? String(config.firebase.projectId) : '';
    var context = '（ログイン中のUID: ' + (uid || '不明')
      + (projectId ? ' / 接続先プロジェクト: ' + projectId : '') + '）';

    if (!uid || !db) {
      showDashboardError('このアカウントには予約を表示する権限がありません。管理者の許可リストを確認してください。' + context);
      return;
    }

    db.collection('admins').doc(uid).get().then(function (snapshot) {
      if (snapshot.exists) {
        showDashboardError(
          'ログインはできましたが、予約を読み取れませんでした。'
          + 'Firestore Console の「ルール」タブで、firestore.rules の内容が「公開済み」になっているか確認してください。'
          + context
        );
        return;
      }
      showDashboardError(
        'このアカウントは管理者の許可リストに未登録です。'
        + 'Firebase Console → Firestore → admins で、ドキュメントIDが「' + uid + '」のドキュメントを作成してください。'
        + context
      );
    }).catch(function () {
      showDashboardError('このアカウントには予約を表示する権限がありません。Firestoreのルールと admins の設定を確認してください。' + context);
    });
  }

  function showDashboardError(message) {
    elements.dashboardError.textContent = message;
    elements.dashboardError.hidden = false;
  }

  function hideDashboardError() {
    elements.dashboardError.hidden = true;
    elements.dashboardError.textContent = '';
  }

  function normalizeReservation(id, data) {
    if (!data || !data.date || !data.slot) return null;
    var status = ['reserved', 'picked_up', 'cancelled'].indexOf(data.status) !== -1 ? data.status : 'reserved';
    return {
      id: id,
      date: String(data.date),
      slot: String(data.slot),
      slotId: String(data.date) + '_' + String(data.slot),
      quantity: Math.max(1, Number(data.quantity) || 1),
      name: String(data.name || ''),
      email: String(data.email || ''),
      uid: String(data.uid || ''),
      pickupCode: String(data.pickupCode || ''),
      status: status,
      createdAt: data.createdAt || null
    };
  }

  function normalizeSlot(data) {
    if (!data) return { reserved: 0, capacity: capacity };
    return {
      reserved: Math.max(0, Number(data.reserved) || 0),
      capacity: Math.max(1, Number(data.capacity) || capacity)
    };
  }

  /* ---------- 描画 ---------- */

  function buildDateFilters() {
    var items = [{ value: 'all', label: 'すべて' }];
    saleDates.forEach(function (date) {
      items.push({ value: date, label: formatDateShort(date) });
    });
    elements.dateFilters.innerHTML = items.map(function (item) {
      return '<button type="button" data-date-filter="' + escapeHtml(item.value) + '" class="'
        + (item.value === state.dateFilter ? 'is-active' : '')
        + '" aria-pressed="' + (item.value === state.dateFilter ? 'true' : 'false') + '">'
        + escapeHtml(item.label) + '</button>';
    }).join('');
  }

  function updateDateFilterButtons() {
    if (state.dateFilter !== 'all' && saleDates.indexOf(state.dateFilter) === -1) {
      state.dateFilter = 'all';
    }
    Array.prototype.forEach.call(elements.dateFilters.querySelectorAll('[data-date-filter]'), function (button) {
      var active = button.getAttribute('data-date-filter') === state.dateFilter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderAll() {
    updateDateFilterButtons();
    renderSummary();
    renderSlotMatrix();
    renderOrders();
  }

  function renderSummary() {
    var active = state.reservations.filter(function (item) { return item.status !== 'cancelled'; });
    var reserved = state.reservations.filter(function (item) { return item.status === 'reserved'; });
    var pickedUp = state.reservations.filter(function (item) { return item.status === 'picked_up'; });
    var cancelled = state.reservations.filter(function (item) { return item.status === 'cancelled'; });

    function sumQty(list) {
      return list.reduce(function (sum, item) { return sum + item.quantity; }, 0);
    }

    var activeQty = sumQty(active);
    var reservedQty = sumQty(reserved);
    var pickedUpQty = sumQty(pickedUp);
    var cancelledQty = sumQty(cancelled);

    elements.dashboardSummary.textContent = '予約 ' + active.length + '件・' + activeQty + '個'
      + '（予約中 ' + reserved.length + '件 / 受取済み ' + pickedUp.length + '件 / キャンセル ' + cancelled.length + '件）';

    var cards = [
      { label: '合計（キャンセル除く）', value: active.length, unit: '件', note: '合計 ' + activeQty + '個', accent: 'sky' },
      { label: '予約中', value: reserved.length, unit: '件', note: reservedQty + '個が受取待ち', accent: 'leaf' },
      { label: '受取済み', value: pickedUp.length, unit: '件', note: pickedUpQty + '個を受け渡し済み', accent: 'sun' },
      { label: 'キャンセル', value: cancelled.length, unit: '件', note: cancelledQty + '個を空きに戻しました', accent: 'berry' }
    ];

    elements.summaryGrid.innerHTML = cards.map(function (card) {
      return '<div class="summary-card" data-accent="' + card.accent + '">'
        + '<span class="summary-label">' + escapeHtml(card.label) + '</span>'
        + '<span class="summary-value">' + card.value + '<small>' + escapeHtml(card.unit) + '</small></span>'
        + '<span class="summary-note">' + escapeHtml(card.note) + '</span>'
        + '</div>';
    }).join('');
  }

  function renderSlotMatrix() {
    if (!saleDates.length || !slots.length) {
      elements.slotMatrix.innerHTML = '<p class="orders-filter-empty">販売日・時間枠が設定されていません。</p>';
      return;
    }

    function reservedOf(date, slot) {
      var data = state.slots[date + '_' + slot];
      return data ? Math.max(0, Number(data.reserved) || 0) : 0;
    }

    var head = '<tr><th scope="col">受取日</th>'
      + slots.map(function (slot) { return '<th scope="col">' + escapeHtml(slot) + '</th>'; }).join('')
      + '<th scope="col">日合計</th></tr>';

    var dayTotals = 0;
    var slotTotals = slots.map(function () { return 0; });

    var body = saleDates.map(function (date) {
      var dayTotal = 0;
      var cells = slots.map(function (slot, index) {
        var reserved = reservedOf(date, slot);
        var remaining = Math.max(0, capacity - reserved);
        dayTotal += reserved;
        slotTotals[index] += reserved;
        var cellClass = 'slot-cell' + (reserved >= capacity ? ' is-full' : (reserved === 0 ? ' is-empty' : ''));
        return '<td class="' + cellClass + '">'
          + '<span class="slot-count">' + reserved + '<small>/ ' + capacity + '</small></span>'
          + '<small>' + (remaining > 0 ? '残り' + remaining + '個' : '満席') + '</small>'
          + '</td>';
      }).join('');
      dayTotals += dayTotal;
      return '<tr><th scope="row">' + escapeHtml(formatDateShort(date)) + '</th>' + cells
        + '<td class="slot-cell' + (dayTotal === 0 ? ' is-empty' : '') + '"><span class="slot-count">' + dayTotal + '<small>個</small></span></td></tr>';
    }).join('');

    var foot = '<tr><th scope="row">全期間</th>'
      + slotTotals.map(function (total) {
        return '<td><span class="slot-count">' + total + '<small>個</small></span></td>';
      }).join('')
      + '<td><span class="slot-count">' + dayTotals + '<small>個</small></span></td></tr>';

    elements.slotMatrix.innerHTML = '<table class="slot-matrix-table">'
      + '<thead>' + head + '</thead>'
      + '<tbody>' + body + '</tbody>'
      + '<tfoot>' + foot + '</tfoot>'
      + '</table>';
  }

  function filteredOrders() {
    return state.reservations.filter(function (item) {
      var dateOk = state.dateFilter === 'all' || item.date === state.dateFilter;
      var statusOk = state.statusFilter === 'all' || item.status === state.statusFilter;
      return dateOk && statusOk;
    }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.slot !== b.slot) return a.slot < b.slot ? -1 : 1;
      return toTime(a.createdAt) - toTime(b.createdAt);
    });
  }

  function renderOrders() {
    var orders = filteredOrders();
    elements.orderCount.textContent = orders.length + '件';

    if (!state.reservations.length) {
      elements.orderList.innerHTML = '';
      elements.ordersEmpty.hidden = false;
      elements.ordersEmptyTitle.textContent = 'まだ予約がありません。';
      elements.ordersEmptyText.textContent = '予約画面を開いてテスト予約を送信すると、ここに予約が表示されます。';
      return;
    }

    elements.ordersEmpty.hidden = true;

    if (!orders.length) {
      elements.orderList.innerHTML = '<p class="orders-filter-empty">条件に合う予約がありません。日付や状態の絞り込みを変えてみてください。</p>';
      return;
    }

    var today = todayJstString();
    elements.orderList.innerHTML = orders.map(function (order) {
      var statusLabel = statusLabels[order.status] || '予約中';
      var overdue = order.status === 'reserved' && order.date < today;
      var name = order.name ? escapeHtml(order.name) : '未入力';
      var actions = '';
      if (order.status === 'reserved') {
        actions = '<button class="order-action" type="button" data-action="pickup" data-id="' + escapeHtml(order.id) + '">受取済みにする</button>'
          + '<button class="order-action order-action--cancel" type="button" data-action="cancel" data-id="' + escapeHtml(order.id) + '">キャンセル</button>';
      } else if (order.status === 'picked_up') {
        actions = '<button class="order-action order-action--undo" type="button" data-action="undo" data-id="' + escapeHtml(order.id) + '">予約中に戻す</button>';
      }

      return '<article class="order-item is-' + escapeHtml(order.status) + '">'
        + '<div class="order-main">'
        + '<div class="order-code"><span>予約番号</span><strong>' + escapeHtml(order.pickupCode || '—') + '</strong></div>'
        + '<div class="order-info">'
        + '<p class="order-when">' + escapeHtml(formatDateShort(order.date)) + ' ' + escapeHtml(order.slot)
        + '<span>× ' + order.quantity + '個</span>'
        + (overdue ? '<em class="order-overdue">受取日を過ぎています</em>' : '')
        + '</p>'
        + '<p class="order-meta">お名前：' + name
        + ' ／ メール：' + (order.email ? escapeHtml(order.email) : '未取得')
        + ' ／ 予約日時：' + escapeHtml(formatDateTime(order.createdAt)) + '</p>'
        + '</div>'
        + '<span class="order-status is-' + escapeHtml(order.status) + '">' + escapeHtml(statusLabel) + '</span>'
        + '</div>'
        + (actions ? '<div class="order-actions">' + actions + '</div>' : '')
        + '</article>';
    }).join('');
  }

  /* ---------- 操作 ---------- */

  function handleOrderClick(event) {
    var button = event.target.closest('button[data-action]');
    if (!button) return;
    var id = button.getAttribute('data-id');
    var action = button.getAttribute('data-action');
    if (!id || !action) return;

    var order = findOrder(id);
    if (!order) return;

    if (action === 'pickup') {
      updateReservationStatus(id, 'picked_up', '受取済みにしました。');
    } else if (action === 'undo') {
      updateReservationStatus(id, 'reserved', '予約中に戻しました。');
    } else if (action === 'cancel') {
      var label = order.pickupCode ? '予約番号 ' + order.pickupCode : 'この予約';
      if (!window.confirm(label + 'をキャンセルします。空き枠が戻ります。よろしいですか？')) return;
      cancelReservation(id);
    }
  }

  function findOrder(id) {
    return state.reservations.find(function (item) { return item.id === id; }) || null;
  }

  function setOrderBusy(id, busy) {
    Array.prototype.forEach.call(elements.orderList.querySelectorAll('[data-id]'), function (button) {
      if (button.getAttribute('data-id') === id) button.disabled = busy;
    });
  }

  function updateReservationStatus(id, nextStatus, successMessage) {
    if (state.demo) {
      var demoOrder = findOrder(id);
      if (!demoOrder) return;
      demoOrder.status = nextStatus;
      rebuildDemoSlots();
      renderAll();
      showToast('サンプル表示では状態だけを切り替えています。');
      return;
    }
    if (!state.user || !db) return;

    setOrderBusy(id, true);
    db.collection('reserveReservations').doc(id).update({ status: nextStatus }).then(function () {
      showToast(successMessage);
      if (!state.autoRefresh) loadOnce();
    }).catch(function (error) {
      showToast(actionErrorMessage(error), true);
      if (!state.autoRefresh) loadOnce();
    }).finally(function () {
      setOrderBusy(id, false);
    });
  }

  function cancelReservation(id) {
    if (state.demo) {
      var demoOrder = findOrder(id);
      if (!demoOrder || demoOrder.status !== 'reserved') return;
      demoOrder.status = 'cancelled';
      rebuildDemoSlots();
      renderAll();
      showToast('サンプル表示では状態だけを切り替えています。');
      return;
    }
    if (!state.user || !db) return;
    var order = findOrder(id);
    if (!order || order.status !== 'reserved') {
      showToast('この予約はすでに受取済みかキャンセル済みです。', true);
      return;
    }

    var reservationRef = db.collection('reserveReservations').doc(id);
    var slotRef = db.collection('reserveSlots').doc(order.slotId);
    var serverTimestamp = firebaseClient.serverTimestamp;

    setOrderBusy(id, true);
    db.runTransaction(function (transaction) {
      return transaction.get(reservationRef).then(function (reservationSnap) {
        if (!reservationSnap.exists) {
          var missingError = new Error('予約が見つかりませんでした。');
          missingError.code = 'status-changed';
          throw missingError;
        }
        var current = reservationSnap.data();
        if (current.status !== 'reserved') {
          var statusError = new Error('この予約はすでに受取済みかキャンセル済みです。');
          statusError.code = 'status-changed';
          throw statusError;
        }
        return transaction.get(slotRef).then(function (slotSnap) {
          if (!slotSnap.exists) {
            var slotError = new Error('時間枠の情報が見つかりませんでした。');
            slotError.code = 'slot-missing';
            throw slotError;
          }
          var slotData = slotSnap.data();
          var nextReserved = Math.max(0, (Number(slotData.reserved) || 0) - (Number(current.quantity) || 0));
          transaction.update(reservationRef, { status: 'cancelled' });
          transaction.update(slotRef, {
            reserved: nextReserved,
            updatedAt: serverTimestamp()
          });
          // 同じ日の予約し直しを許可するため、1日1件の記録も同じトランザクションで削除する
          if (current.uid && current.date) {
            transaction.delete(db.collection('reserveUserDays').doc(String(current.uid) + '_' + String(current.date)));
          }
        });
      });
    }).then(function () {
      showToast('予約をキャンセルし、空き枠を戻しました。');
      if (!state.autoRefresh) loadOnce();
    }).catch(function (error) {
      showToast(actionErrorMessage(error), true);
      if (!state.autoRefresh) loadOnce();
    }).finally(function () {
      setOrderBusy(id, false);
    });
  }

  function actionErrorMessage(error) {
    var code = error && error.code ? String(error.code) : '';
    if (code === 'status-changed' || code === 'slot-missing') {
      return error.message || '予約の状態が変わりました。画面を更新して確認してください。';
    }
    if (code.indexOf('permission-denied') !== -1) {
      return 'この操作は許可されませんでした。管理者の権限とFirestoreのルールを確認してください。';
    }
    if (code.indexOf('unavailable') !== -1 || code.indexOf('aborted') !== -1) {
      return '通信が不安定で操作できませんでした。もう一度お試しください。';
    }
    return error && error.message ? error.message : '操作できませんでした。もう一度お試しください。';
  }

  /* ---------- CSV・トースト ---------- */

  function downloadCsv() {
    if (state.demo) {
      showToast('サンプル表示ではCSVを出力できません。', true);
      return;
    }
    var orders = filteredOrders();
    if (!orders.length) {
      showToast('出力する予約がありません。', true);
      return;
    }

    var rows = [['予約番号', '受取日', '受取時間', '数量', 'お名前', 'メールアドレス', '状態', '予約日時']];
    orders.forEach(function (order) {
      rows.push([
        order.pickupCode,
        order.date,
        order.slot,
        order.quantity,
        order.name,
        order.email,
        statusLabels[order.status] || order.status,
        formatDateTime(order.createdAt)
      ]);
    });

    var csv = rows.map(function (row) {
      return row.map(csvCell).join(',');
    }).join('\r\n');

    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'crepe-reservations-' + filterFileLabel() + '-' + timestampForFile() + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    showToast(orders.length + '件の予約をCSVで保存しました。');
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    // 表計算ソフトで数式として解釈されないよう、先頭の記号を無害化する
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function filterFileLabel() {
    var parts = [];
    parts.push(state.dateFilter === 'all' ? 'all-dates' : state.dateFilter);
    parts.push(state.statusFilter === 'all' ? 'all-status' : state.statusFilter);
    return parts.join('_').replace(/[^a-zA-Z0-9_-]/g, '');
  }

  function timestampForFile() {
    var jst = new Date(Date.now() + 9 * 3600000);
    function pad(value) { return value < 10 ? '0' + value : String(value); }
    return jst.getUTCFullYear() + pad(jst.getUTCMonth() + 1) + pad(jst.getUTCDate())
      + '-' + pad(jst.getUTCHours()) + pad(jst.getUTCMinutes());
  }

  function showToast(message, isError) {
    elements.toast.textContent = message;
    elements.toast.classList.toggle('is-error', Boolean(isError));
    elements.toast.hidden = false;
    if (state.toastTimer) window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      elements.toast.hidden = true;
    }, isError ? 4800 : 2800);
  }

  /* ---------- サンプルデータ ---------- */

  function openDemo() {
    stopListeners();
    state.demo = true;
    state.user = null;
    state.loginMessage = '';
    state.dateFilter = 'all';
    state.statusFilter = 'all';
    state.autoRefresh = false;
    elements.statusFilter.value = 'all';
    elements.autoRefresh.checked = false;
    elements.autoRefresh.disabled = true;
    elements.csvButton.disabled = true;
    elements.loginView.hidden = true;
    elements.dashboardView.hidden = false;
    elements.logoutButton.hidden = true;
    elements.demoBanner.hidden = false;
    elements.dashboardError.hidden = true;
    state.reservations = buildDemoReservations();
    rebuildDemoSlots();
    updateDateFilterButtons();
    renderAll();
    elements.lastUpdated.textContent = 'サンプルデータ';
  }

  function closeDemo() {
    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      window.location.href = window.location.pathname;
      return;
    }
    state.demo = false;
    state.autoRefresh = true;
    elements.autoRefresh.checked = true;
    elements.autoRefresh.disabled = false;
    elements.csvButton.disabled = false;
    elements.demoBanner.hidden = true;
    if (state.user) {
      enterDashboard();
    } else {
      leaveDashboard();
    }
  }

  function buildDemoReservations() {
    var now = Date.now();
    var hour = 3600000;
    var sample = [
      { id: 'demo-01', date: '2027-01-18', slot: '13:00', quantity: 2, name: 'やつどき はなこ', email: 's230001@jutoku.ed.jp', uid: 'demo-uid-01', pickupCode: 'K7M2QX89', status: 'reserved', createdAt: new Date(now - 20 * hour) },
      { id: 'demo-02', date: '2027-01-18', slot: '13:00', quantity: 1, name: 'みどり', email: 's230002@jutoku.ed.jp', uid: 'demo-uid-02', pickupCode: 'H4P8RT23', status: 'picked_up', createdAt: new Date(now - 18 * hour) },
      { id: 'demo-03', date: '2027-01-18', slot: '13:05', quantity: 4, name: 'まお', email: 's230003@jutoku.ed.jp', uid: 'demo-uid-03', pickupCode: 'W9X3BN56', status: 'reserved', createdAt: new Date(now - 16 * hour) },
      { id: 'demo-04', date: '2027-01-19', slot: '13:10', quantity: 1, name: '職員 たろう', email: 't000001@jutoku.ed.jp', uid: 'demo-uid-04', pickupCode: 'C6V2JK74', status: 'picked_up', createdAt: new Date(now - 14 * hour) },
      { id: 'demo-05', date: '2027-01-19', slot: '13:10', quantity: 2, name: 'テスト たろう', email: 's230005@jutoku.ed.jp', uid: 'demo-uid-05', pickupCode: 'Z3F7LP92', status: 'cancelled', createdAt: new Date(now - 12 * hour) },
      { id: 'demo-06', date: '2027-01-19', slot: '13:20', quantity: 3, name: 'ゆうき', email: 's230006@jutoku.ed.jp', uid: 'demo-uid-06', pickupCode: 'A8D5MS47', status: 'reserved', createdAt: new Date(now - 10 * hour) },
      { id: 'demo-07', date: '2027-01-21', slot: '13:15', quantity: 1, name: 'さくら', email: 's230007@jutoku.ed.jp', uid: 'demo-uid-07', pickupCode: 'N2Q9WE83', status: 'reserved', createdAt: new Date(now - 8 * hour) },
      { id: 'demo-08', date: '2027-01-22', slot: '13:00', quantity: 2, name: 'あや', email: 's230008@jutoku.ed.jp', uid: 'demo-uid-08', pickupCode: 'T5B4GH76', status: 'picked_up', createdAt: new Date(now - 5 * hour) }
    ];
    return sample.map(function (item) {
      return normalizeReservation(item.id, item);
    }).filter(Boolean);
  }

  function rebuildDemoSlots() {
    var map = {};
    saleDates.forEach(function (date) {
      slots.forEach(function (slot) {
        map[date + '_' + slot] = { reserved: 0, capacity: capacity };
      });
    });
    state.reservations.forEach(function (item) {
      if (item.status === 'cancelled') return;
      if (!map[item.slotId]) map[item.slotId] = { reserved: 0, capacity: capacity };
      map[item.slotId].reserved += item.quantity;
    });
    state.slots = map;
  }

  /* ---------- 日付・時刻 ---------- */

  function parseDateParts(dateStr) {
    var parts = String(dateStr).split('-');
    return { y: Number(parts[0]), m: Number(parts[1]), d: Number(parts[2]) };
  }

  function weekdayOf(dateStr) {
    var parts = parseDateParts(dateStr);
    return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
  }

  function formatDateShort(dateStr) {
    var parts = parseDateParts(dateStr);
    return parts.m + '/' + parts.d + '(' + weekdays[weekdayOf(dateStr)] + ')';
  }

  function todayJstString() {
    var jst = new Date(Date.now() + 9 * 3600000);
    function pad(value) { return value < 10 ? '0' + value : String(value); }
    return jst.getUTCFullYear() + '-' + pad(jst.getUTCMonth() + 1) + '-' + pad(jst.getUTCDate());
  }

  function toDateObject(value) {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    if (value instanceof Date) return value;
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function toTime(value) {
    var date = toDateObject(value);
    return date ? date.getTime() : 0;
  }

  function formatDateTime(value) {
    var date = toDateObject(value);
    if (!date) return '—';
    var jst = new Date(date.getTime() + 9 * 3600000);
    function pad(number) { return number < 10 ? '0' + number : String(number); }
    return jst.getUTCFullYear() + '/' + pad(jst.getUTCMonth() + 1) + '/' + pad(jst.getUTCDate())
      + ' ' + pad(jst.getUTCHours()) + ':' + pad(jst.getUTCMinutes());
  }

  function formatClock(date) {
    var jst = new Date(date.getTime() + 9 * 3600000);
    function pad(number) { return number < 10 ? '0' + number : String(number); }
    return pad(jst.getUTCHours()) + ':' + pad(jst.getUTCMinutes()) + ':' + pad(jst.getUTCSeconds());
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
