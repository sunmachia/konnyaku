(function () {
  'use strict';

  var config = window.KONNYAKU_SURVEY_CONFIG || {};
  var surveyMeta = window.KONNYAKU_SURVEY || {};
  var questions = Array.isArray(surveyMeta.questions) ? surveyMeta.questions : [];
  var firebaseClient = window.KONNYAKU_FIREBASE || null;
  var hasFirebase = Boolean(firebaseClient && firebaseClient.isConfigured());
  var auth = null;
  var db = null;
  var questionById = {};

  if (hasFirebase) {
    try {
      auth = firebaseClient.auth();
      db = firebaseClient.db();
    } catch (error) {
      hasFirebase = false;
    }
  }

  var barQuestionIds = ['age', 'gender', 'taste', 'texture', 'aroma', 'konnyakuTaste', 'textureDifference'];
  var repeatId = 'eatAgain';
  var bulkDeleteFrom = parseDate(config.bulkDeleteFrom || '2027-03-01T00:00:00+09:00');

  var scoreMaps = {
    taste: { very_tasty: 5, tasty: 4, neutral: 3, not_very_tasty: 2, not_tasty: 1 },
    texture: { very_good: 5, good: 4, neutral: 3, not_very_good: 2, not_good: 1 },
    aroma: { not_at_all: 1, hardly: 2, slightly: 3, noticeable: 4, strongly: 5 },
    konnyakuTaste: { not_at_all: 1, hardly: 2, slightly: 3, noticeable: 4, strongly: 5 },
    eatAgain: { definitely: 5, yes: 4, maybe: 3, not_really: 2, no: 1 }
  };

  var periodLabels = {
    all: 'すべての回答',
    today: '今日の回答',
    7: '直近7日',
    30: '直近30日'
  };

  questions.forEach(function (question) {
    questionById[question.id] = question;
  });

  var elements = {
    loginView: document.getElementById('login-view'),
    dashboardView: document.getElementById('dashboard-view'),
    loginForm: document.getElementById('login-form'),
    loginButton: document.getElementById('login-button'),
    loginError: document.getElementById('login-error'),
    email: document.getElementById('admin-email'),
    password: document.getElementById('admin-password'),
    togglePassword: document.getElementById('toggle-password'),
    setupNote: document.getElementById('setup-note'),
    demoButton: document.getElementById('demo-button'),
    logoutButton: document.getElementById('logout-button'),
    demoBanner: document.getElementById('demo-banner'),
    demoExit: document.getElementById('demo-exit'),
    reportSummary: document.getElementById('report-summary'),
    reportBody: document.getElementById('report-body'),
    summaryGrid: document.getElementById('summary-grid'),
    reportGrid: document.getElementById('report-grid'),
    emptyState: document.getElementById('empty-state'),
    reportError: document.getElementById('report-error'),
    refreshButton: document.getElementById('refresh-button'),
    csvButton: document.getElementById('csv-button'),
    printButton: document.getElementById('print-button'),
    deleteAllButton: document.getElementById('delete-all-button'),
    autoRefresh: document.getElementById('auto-refresh'),
    lastUpdated: document.getElementById('last-updated'),
    rangeButtons: Array.prototype.slice.call(document.querySelectorAll('[data-range]')),
    toast: document.getElementById('admin-toast')
  };

  var loginIdleHtml = elements.loginButton.innerHTML;
  var state = {
    user: null,
    range: 'all',
    demo: false,
    raw: [],
    data: null,
    demoRaw: null,
    loading: false,
    autoRefresh: true,
    listener: null,
    listenerFailed: false,
    requestSeq: 0,
    signature: '',
    commentLimit: 20,
    responseLimit: 50,
    commentQuery: '',
    toastTimer: null,
    loginMessage: ''
  };

  init();

  function init() {
    if (!questions.length) {
      showLoginError('設問データを読み込めませんでした。questions.js を確認してください。');
    }

    if (!hasFirebase) {
      elements.setupNote.hidden = false;
      elements.demoButton.hidden = false;
      elements.loginButton.disabled = true;
    }

    bindEvents();
    updateBulkDeleteVisibility();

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
    [elements.email, elements.password].forEach(function (input) {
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
      loadReport({ force: true });
    });
    elements.csvButton.addEventListener('click', downloadCsv);
    elements.printButton.addEventListener('click', function () { window.print(); });
    elements.deleteAllButton.addEventListener('click', deleteAllResponses);
    elements.autoRefresh.addEventListener('change', function () {
      state.autoRefresh = elements.autoRefresh.checked;
      if (state.autoRefresh) {
        startAutoRefresh();
      } else {
        stopAutoRefresh();
      }
    });

    elements.rangeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var range = button.getAttribute('data-range');
        if (!range || range === state.range) return;
        setRange(range);
        renderCurrentRange();
      });
    });

    elements.reportGrid.addEventListener('click', handleReportClick);

    elements.reportGrid.addEventListener('input', function (event) {
      if (event.target.id !== 'comment-search') return;
      state.commentQuery = event.target.value.trim();
      state.commentLimit = 20;
      renderCommentsList();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden || state.demo || !state.user || state.autoRefresh) return;
      if (elements.dashboardView.hidden) return;
      loadReport({ silent: true });
    });
  }

  function handleLogin(event) {
    event.preventDefault();
    var email = elements.email.value.trim();
    var password = elements.password.value;

    if (!hasFirebase) {
      showLoginError('Firebaseの設定がまだ入っていません。管理者に連絡してください。');
      return;
    }
    if (!email) {
      showLoginError('メールアドレスを入力してください。');
      elements.email.focus();
      return;
    }
    if (!password) {
      showLoginError('パスワードを入力してください。');
      elements.password.focus();
      return;
    }

    setLoginBusy(true);
    showLoginError('');
    auth.signInWithEmailAndPassword(email, password).then(function () {
      elements.password.value = '';
      showToast('ログインしました。');
    }).catch(function (error) {
      showLoginError(authErrorMessage(error));
      elements.password.focus();
      elements.password.select();
    }).finally(function () {
      setLoginBusy(false);
    });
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

  function enterDashboard() {
    state.demo = false;
    elements.demoBanner.hidden = true;
    elements.autoRefresh.disabled = false;
    elements.csvButton.disabled = false;
    updateBulkDeleteVisibility();
    showDashboard();
    if (state.autoRefresh) {
      startAutoRefresh();
    } else {
      loadReport({ force: true });
    }
  }

  function leaveDashboard() {
    stopAutoRefresh();
    setLoading(false);
    state.user = null;
    state.raw = [];
    state.data = null;
    state.signature = '';
    state.commentQuery = '';
    state.commentLimit = 20;
    state.responseLimit = 50;
    state.requestSeq += 1;
    elements.reportGrid.innerHTML = '';
    elements.summaryGrid.innerHTML = '';
    elements.emptyState.hidden = true;
    elements.demoBanner.hidden = true;
    elements.reportSummary.textContent = '回答を読み込んでいます…';
    elements.lastUpdated.textContent = '最終更新 —';
    state.autoRefresh = true;
    elements.autoRefresh.checked = true;
    elements.autoRefresh.disabled = false;
    elements.csvButton.disabled = false;
    hideReportError();
    showLogin();
    elements.email.value = '';
    elements.password.value = '';
    elements.password.type = 'password';
    elements.togglePassword.textContent = '表示';
    elements.togglePassword.setAttribute('aria-pressed', 'false');
    var message = state.loginMessage;
    state.loginMessage = '';
    showLoginError(message || '');
  }

  function logout(message) {
    if (state.demo && hasFirebase) {
      window.location.href = window.location.pathname;
      return;
    }
    state.loginMessage = message || '';
    stopAutoRefresh();
    if (auth && state.user) {
      auth.signOut().catch(function () {
        leaveDashboard();
      });
      return;
    }
    leaveDashboard();
  }

  function openDemo() {
    stopAutoRefresh();
    state.demo = true;
    state.user = null;
    state.range = 'all';
    state.commentQuery = '';
    state.commentLimit = 20;
    state.responseLimit = 50;
    setRange('all');
    state.raw = (state.demoRaw || (state.demoRaw = buildDemoRaw())).map(normalizeRaw);
    state.data = buildReport(state.raw, 'all');
    elements.demoBanner.hidden = false;
    elements.autoRefresh.disabled = true;
    elements.csvButton.disabled = true;
    elements.deleteAllButton.hidden = true;
    elements.loginError.textContent = '';
    showDashboard();
    renderReport(state.data, true);
    updateLastUpdated();
  }

  function closeDemo() {
    if (hasFirebase) {
      window.location.href = window.location.pathname;
      return;
    }
    state.demo = false;
    state.raw = [];
    state.data = null;
    state.demoRaw = null;
    if (state.user) {
      enterDashboard();
    } else {
      leaveDashboard();
    }
    showToast('サンプル表示を終了しました。');
  }

  function loadReport(options) {
    options = options || {};
    if (state.demo) {
      state.data = buildReport(state.raw, state.range);
      renderReport(state.data, true);
      updateLastUpdated();
      return;
    }
    if (!state.user || !db) {
      showLogin();
      return;
    }

    var seq = ++state.requestSeq;
    setLoading(true);
    hideReportError();

    fetchResponses().then(function (raw) {
      if (seq !== state.requestSeq) return;
      state.raw = raw;
      state.data = buildReport(raw, state.range);
      showDashboard();
      renderReport(state.data, Boolean(options.force));
      updateLastUpdated();
      hideReportError();
      if (state.autoRefresh && (state.listenerFailed || !state.listener) && !state.demo) {
        startAutoRefresh();
      }
    }).catch(function (error) {
      if (seq !== state.requestSeq) return;
      handleReportError(error);
    }).finally(function () {
      if (seq === state.requestSeq) setLoading(false);
    });
  }

  function fetchResponses() {
    return db.collection('responses').orderBy('createdAt', 'desc').get().then(function (snapshot) {
      return snapshot.docs.map(toRawResponse).filter(Boolean);
    });
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    if (!state.autoRefresh || state.demo || !state.user || !db) return;

    setLoading(true);
    hideReportError();
    state.listenerFailed = false;
    state.listener = db.collection('responses').orderBy('createdAt', 'desc').onSnapshot(function (snapshot) {
      if (!state.user) return;
      state.listenerFailed = false;
      state.raw = snapshot.docs.map(toRawResponse).filter(Boolean);
      state.data = buildReport(state.raw, state.range);
      showDashboard();
      renderReport(state.data, true);
      updateLastUpdated();
      hideReportError();
      setLoading(false);
    }, function (error) {
      state.listenerFailed = true;
      state.listener = null;
      setLoading(false);
      handleReportError(error);
    });
  }

  function stopAutoRefresh() {
    if (state.listener) {
      state.listener();
      state.listener = null;
    }
    state.listenerFailed = false;
  }

  function handleReportError(error) {
    var code = error && error.code ? String(error.code) : '';
    if (code.indexOf('permission-denied') !== -1) {
      explainPermissionDenied();
      return;
    }
    var message = code.indexOf('unavailable') !== -1
      ? '通信できませんでした。通信環境を確認して、もう一度お試しください。'
      : (error && error.message ? error.message : '回答を読み込めませんでした。');
    showReportError(message);
    if (state.loading) setLoading(false);
  }

  // 回答の読み取りが拒否されたとき、原因を切り分けて画面に出す。
  // admins/{UID} は本人のUIDなら読めるので、未登録かルール側かを判定できる。
  function explainPermissionDenied() {
    setLoading(false);
    var uid = state.user && state.user.uid ? String(state.user.uid) : '';
    var projectId = (config.firebase && config.firebase.projectId) ? String(config.firebase.projectId) : '';
    var context = '（ログイン中のUID: ' + (uid || '不明')
      + (projectId ? ' / 接続先プロジェクト: ' + projectId : '') + '）';

    if (!uid || !db) {
      showReportError('このアカウントには回答を表示する権限がありません。管理者の許可リストを確認してください。' + context);
      return;
    }

    db.collection('admins').doc(uid).get().then(function (snapshot) {
      if (snapshot.exists) {
        showReportError(
          'ログインはできましたが、回答を読み取れませんでした。'
          + 'Firestore Console の「ルール」タブで、firestore-rules.txt の内容が'
          + '「公開済み」になっているか確認してください。'
          + '別プロジェクトのルールを編集していないかも確認してください。'
          + context
        );
        return;
      }
      showReportError(
        'このアカウントは管理者の許可リストに未登録です。'
        + 'Firebase Console → Firestore → admins で、ドキュメントIDが「' + uid + '」のドキュメントを作成してください。'
        + '作成後に「更新」を押すと再読み込みします。'
        + context
      );
    }).catch(function () {
      showReportError(
        'このアカウントには回答を表示する権限がありません。'
        + 'Firestoreのルールと admins の設定を確認してください。'
        + context
      );
    });
  }

  function setRange(range) {
    state.range = range;
    elements.rangeButtons.forEach(function (button) {
      var active = button.getAttribute('data-range') === range;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderCurrentRange() {
    if (state.demo || state.data) {
      state.data = buildReport(state.raw, state.range);
      renderReport(state.data, true);
      return;
    }
    loadReport({ force: true });
  }

  function handleReportClick(event) {
    var deleteButton = event.target.closest('[data-delete-response]');
    if (deleteButton) {
      deleteResponse(deleteButton.getAttribute('data-delete-response'));
      return;
    }

    var responsesMore = event.target.closest('[data-responses-more]');
    if (responsesMore) {
      state.responseLimit += 50;
      renderReport(state.data, true);
      return;
    }

    var commentsMore = event.target.closest('[data-comments-more]');
    if (commentsMore) {
      state.commentLimit += 20;
      renderCommentsList();
    }
  }

  function deleteResponse(id) {
    if (!id) return;
    if (state.demo) {
      showToast('サンプル表示では削除できません。', true);
      return;
    }

    var item = state.raw.find(function (response) { return response.id === id; });
    var label = item ? formatCommentDate(item.receivedAt) + 'の回答' : 'この回答';
    if (!window.confirm(label + 'を削除します。元に戻せません。よろしいですか？')) return;

    db.collection('responses').doc(id).delete().then(function () {
      state.raw = state.raw.filter(function (response) { return response.id !== id; });
      state.data = buildReport(state.raw, state.range);
      renderReport(state.data, true);
      updateLastUpdated();
      showToast('回答を1件削除しました。');
    }).catch(function (error) {
      handleReportError(error);
      showToast('回答を削除できませんでした。', true);
    });
  }

  function deleteAllResponses() {
    if (state.demo) {
      showToast('サンプル表示では削除できません。', true);
      return;
    }
    if (!isBulkDeleteEnabled()) {
      showToast('全件削除は2027年3月1日から利用できます。', true);
      return;
    }
    if (!window.confirm('すべての回答を削除します。元に戻せません。CSVを保存しましたか？')) return;
    if (!window.confirm('本当にすべての回答を削除します。よろしいですか？')) return;

    elements.deleteAllButton.disabled = true;
    showToast('回答を削除しています…');
    db.collection('responses').get().then(function (snapshot) {
      var docs = snapshot.docs;
      var chunks = [];
      for (var index = 0; index < docs.length; index += 400) {
        chunks.push(docs.slice(index, index + 400));
      }
      return chunks.reduce(function (promise, chunk) {
        return promise.then(function () {
          var batch = db.batch();
          chunk.forEach(function (doc) { batch.delete(doc.ref); });
          return batch.commit();
        });
      }, Promise.resolve()).then(function () {
        return docs.length;
      });
    }).then(function (count) {
      if (!state.autoRefresh) {
        state.raw = [];
        state.data = buildReport([], state.range);
        renderReport(state.data, true);
        updateLastUpdated();
      }
      showToast(count + '件の回答を削除しました。');
    }).catch(function (error) {
      handleReportError(error);
      showToast('回答を削除できませんでした。', true);
    }).finally(function () {
      elements.deleteAllButton.disabled = false;
    });
  }

  function isBulkDeleteEnabled() {
    return !isNaN(bulkDeleteFrom.getTime()) && new Date() >= bulkDeleteFrom;
  }

  function updateBulkDeleteVisibility() {
    elements.deleteAllButton.hidden = !isBulkDeleteEnabled();
  }

  function renderReport(data, force) {
    if (!data) return;
    var signature = [
      data.period && data.period.range,
      data.total,
      data.today,
      data.allTotal,
      data.lastResponseAt,
      data.comments ? data.comments.length : 0,
      data.dailyTotal,
      data.averages ? data.averages.taste : '',
      data.repeatPositiveRate,
      data.questions ? JSON.stringify(data.questions) : '',
      data.averages ? JSON.stringify(data.averages) : ''
    ].join('|');

    if (!force && signature === state.signature) {
      updateLastUpdated();
      return;
    }
    state.signature = signature;

    var periodLabel = data.period && data.period.label ? data.period.label : (periodLabels[state.range] || periodLabels.all);
    elements.reportSummary.textContent = periodLabel + ' ・ 全' + formatNumber(data.total) + '件の回答'
      + (data.today ? '（今日 ' + formatNumber(data.today) + '件）' : '');
    elements.summaryGrid.innerHTML = summaryCards(data);
    hideReportError();

    if (!data.allTotal) {
      elements.reportGrid.innerHTML = '';
      elements.reportGrid.hidden = true;
      elements.emptyState.hidden = false;
      updateLastUpdated();
      return;
    }

    elements.emptyState.hidden = true;
    elements.reportGrid.hidden = false;

    var activeSearch = document.activeElement && document.activeElement.id === 'comment-search';
    var selectionStart = activeSearch ? document.activeElement.selectionStart : 0;
    var selectionEnd = activeSearch ? document.activeElement.selectionEnd : 0;

    var cards = [];
    cards.push(renderRepeatCard(data));
    cards.push(renderTrendCard(data));
    barQuestionIds.forEach(function (id) {
      if (questionById[id]) cards.push(renderQuestionCard(questionById[id], data));
    });
    cards.push(renderCommentsCard(data));
    cards.push(renderResponsesCard(data));
    elements.reportGrid.innerHTML = cards.join('');
    renderCommentsList();

    if (activeSearch) {
      var search = document.getElementById('comment-search');
      if (search) {
        search.focus({ preventScroll: true });
        try { search.setSelectionRange(selectionStart, selectionEnd); } catch (error) { /* noop */ }
      }
    }
  }

  function summaryCards(data) {
    var averages = data.averages || {};
    var repeat = data.repeatPositiveRate;
    return [
      summaryCard('回答数', formatNumber(data.total), '件', (data.period && data.period.label) || '集計期間', 'sky'),
      summaryCard('今日の回答', formatNumber(data.today), '件', '今日 0:00〜現在', 'leaf'),
      summaryCard('味の平均', averages.taste == null ? '—' : Number(averages.taste).toFixed(1), '/ 5', 'とてもおいしい = 5', 'berry'),
      summaryCard('また食べたい', repeat == null ? '—' : Math.round(repeat) + '%', '', '「ぜひ」「食べたい」の割合', 'sun')
    ].join('');
  }

  function summaryCard(label, value, unit, note, accent) {
    return '<article class="summary-card" data-accent="' + accent + '">'
      + '<span class="summary-label">' + escapeHtml(label) + '</span>'
      + '<strong class="summary-value">' + escapeHtml(value) + (unit ? '<small>' + escapeHtml(unit) + '</small>' : '') + '</strong>'
      + '<span class="summary-note">' + escapeHtml(note) + '</span>'
      + '</article>';
  }

  function renderQuestionCard(question, data) {
    var counts = (data.questions && data.questions[question.id]) || {};
    var total = questionTotal(question, data);
    var rows = question.options.map(function (option) {
      var count = Number(counts[option.value] || 0);
      var percent = total ? Math.round((count / total) * 100) : 0;
      return '<div class="bar-row">'
        + '<span class="bar-label"><span class="bar-dot" style="--dot:' + option.color + '"></span>' + escapeHtml(option.label) + '</span>'
        + '<span class="bar-track"><span class="bar-fill" style="--w:' + percent + '%;--bar:' + option.color + '"></span></span>'
        + '<span class="bar-value"><strong>' + formatNumber(count) + '</strong><small>' + percent + '%</small></span>'
        + '</div>';
    }).join('');

    var tableRows = question.options.map(function (option) {
      var count = Number(counts[option.value] || 0);
      var percent = total ? Math.round((count / total) * 100) : 0;
      return '<tr><td>' + escapeHtml(option.label) + '</td><td>' + formatNumber(count) + '件</td><td>' + percent + '%</td></tr>';
    }).join('');

    return '<article class="chart-card" data-question="' + escapeHtml(question.id) + '">'
      + '<header class="chart-head"><div><p class="chart-kicker">' + escapeHtml(question.eyebrow) + '</p>'
      + '<h3>' + escapeHtml(question.title) + '</h3></div>'
      + '<span class="chart-total">' + formatNumber(total) + '件</span></header>'
      + '<div class="bar-chart">' + rows + '</div>'
      + (total ? '' : '<p class="comments-empty">この期間の回答はありません。</p>')
      + '<details class="data-table"><summary>数値を表で見る</summary>'
      + '<table><thead><tr><th>選択肢</th><th>件数</th><th>割合</th></tr></thead><tbody>' + tableRows + '</tbody></table>'
      + '</details>'
      + '</article>';
  }

  function renderRepeatCard(data) {
    var question = questionById[repeatId];
    if (!question) return '';
    var counts = (data.questions && data.questions[repeatId]) || {};
    var total = questionTotal(question, data);
    var cursor = 0;
    var segments = [];
    var legend = [];

    question.options.forEach(function (option, index) {
      var count = Number(counts[option.value] || 0);
      var percent = total ? (count / total) * 100 : 0;
      var start = cursor;
      cursor += percent;
      if (total) {
        segments.push(option.color + ' ' + start.toFixed(2) + '% ' + (index === question.options.length - 1 ? '100' : cursor.toFixed(2)) + '%');
      }
      legend.push('<div class="legend-row">'
        + '<span class="legend-dot" style="--dot:' + option.color + '"></span>'
        + '<span>' + escapeHtml(option.label) + '</span>'
        + '<span class="legend-value"><strong>' + formatNumber(count) + '</strong>件 · ' + Math.round(percent) + '%</span>'
        + '</div>');
    });

    var positive = total
      ? Math.round(((Number(counts.definitely || 0) + Number(counts.yes || 0)) / total) * 100)
      : 0;

    return '<article class="chart-card" data-question="' + escapeHtml(repeatId) + '">'
      + '<header class="chart-head"><div><p class="chart-kicker">' + escapeHtml(question.eyebrow) + '</p>'
      + '<h3>' + escapeHtml(question.title) + '</h3></div>'
      + '<span class="chart-total">' + formatNumber(total) + '件</span></header>'
      + '<div class="donut-layout">'
      + '<div class="donut" style="--donut:' + (total ? 'conic-gradient(' + segments.join(',') + ')' : '#e5eef1') + '">'
      + '<div class="donut-center"><strong>' + formatNumber(total) + '</strong><span>回答</span></div></div>'
      + '<div><div class="donut-legend">' + legend.join('') + '</div>'
      + '<p class="insight">' + (total ? '「ぜひ食べたい」「食べたい」が <strong>' + positive + '%</strong> です。' : 'この期間の回答はありません。') + '</p></div>'
      + '</div></article>';
  }

  function renderTrendCard(data) {
    var daily = Array.isArray(data.daily) ? data.daily : [];
    var dailyTotal = data.dailyTotal == null ? data.total : data.dailyTotal;
    var max = daily.reduce(function (current, item) {
      return Math.max(current, Number(item.count) || 0);
    }, 0);
    var rows = daily.map(function (item, index) {
      var count = Number(item.count) || 0;
      var height = max ? Math.max(3, Math.round((count / max) * 100)) : 3;
      var major = index === 0 || index === daily.length - 1 || index % 3 === 0;
      var dateLabel = formatShortDate(item.date);
      return '<div class="trend-item' + (count ? '' : ' is-empty') + (major ? ' is-major' : '') + '" title="' + escapeHtml(dateLabel) + '：' + count + '件">'
        + '<span class="trend-bar" style="--h:' + height + '%"></span>'
        + '<span class="trend-label">' + escapeHtml(dateLabel) + '</span>'
        + '</div>';
    }).join('');

    return '<article class="chart-card">'
      + '<header class="chart-head"><div><p class="chart-kicker">DAILY</p><h3>日別の回答数</h3></div>'
      + '<span class="chart-total">' + formatNumber(dailyTotal) + '件</span></header>'
      + '<div class="trend-chart" role="img" aria-label="直近14日間の日別回答数">' + rows + '</div>'
      + '</article>';
  }

  function renderCommentsCard(data) {
    var comments = Array.isArray(data.comments) ? data.comments : [];
    return '<article class="chart-card chart-card--wide comments-card" id="comments-card">'
      + '<header class="chart-head"><div><p class="chart-kicker">VOICE</p><h3>自由記述</h3></div>'
      + '<span class="chart-total" id="comments-count">' + formatNumber(comments.length) + '件</span></header>'
      + '<div class="comments-toolbar">'
      + '<input class="comment-search" id="comment-search" type="search" placeholder="コメントを検索" value="' + escapeHtml(state.commentQuery) + '" aria-label="コメントを検索">'
      + '<span class="comments-count" id="comments-count-note">' + formatNumber(comments.length) + '件のコメント</span>'
      + '</div>'
      + '<div class="comment-list" id="comment-list"></div>'
      + '</article>';
  }

  function renderResponsesCard(data) {
    var responses = filterRaw(state.raw, state.range);
    var visible = responses.slice(0, state.responseLimit);
    var rows = visible.map(function (item) {
      var age = answerLabel(questionById.age, item.answers.age) || '未回答';
      var taste = answerLabel(questionById.taste, item.answers.taste) || '未回答';
      var comment = item.comment ? shorten(item.comment, 70) : 'コメントなし';
      return '<div class="response-item">'
        + '<time datetime="' + escapeHtml(item.receivedAt) + '">' + escapeHtml(formatCommentDate(item.receivedAt)) + '</time>'
        + '<div class="response-body">'
        + '<p class="response-meta">' + escapeHtml(age) + ' ・ ' + escapeHtml(taste) + '</p>'
        + '<p class="response-comment">' + escapeHtml(comment) + '</p>'
        + '</div>'
        + (state.demo ? '' : '<button class="response-delete" type="button" data-delete-response="' + escapeHtml(item.id) + '">削除</button>')
        + '</div>';
    }).join('');

    return '<article class="chart-card chart-card--wide responses-card" id="responses-card">'
      + '<header class="chart-head"><div><p class="chart-kicker">RESPONSES</p><h3>回答一覧</h3></div>'
      + '<span class="chart-total">' + formatNumber(responses.length) + '件</span></header>'
      + '<p class="responses-note">試験回答や誤送信を1件ずつ削除できます。' + (state.demo ? 'サンプル表示では削除できません。' : '') + '</p>'
      + '<div class="response-list">' + (rows || '<p class="comments-empty">この期間の回答はありません。</p>') + '</div>'
      + (responses.length > state.responseLimit
        ? '<button class="comments-more" type="button" data-responses-more>もっと見る（残り' + formatNumber(responses.length - state.responseLimit) + '件）</button>'
        : '')
      + '</article>';
  }

  function renderCommentsList() {
    var list = document.getElementById('comment-list');
    if (!list || !state.data) return;
    var allComments = Array.isArray(state.data.comments) ? state.data.comments : [];
    var query = state.commentQuery.toLowerCase();
    var filtered = query
      ? allComments.filter(function (item) { return String(item.comment || '').toLowerCase().indexOf(query) !== -1; })
      : allComments;
    var visible = filtered.slice(0, state.commentLimit);

    if (!filtered.length) {
      list.innerHTML = '<p class="comments-empty">' + (query ? '該当するコメントがありません。' : 'まだ自由記述の回答はありません。') + '</p>';
    } else {
      list.innerHTML = visible.map(function (item) {
        return '<article class="comment-item">'
          + '<time datetime="' + escapeHtml(item.at || '') + '">' + escapeHtml(formatCommentDate(item.at)) + '</time>'
          + '<p>' + escapeHtml(item.comment || '') + '</p>'
          + '</article>';
      }).join('');
    }

    Array.prototype.slice.call(document.querySelectorAll('[data-comments-more]')).forEach(function (button) {
      button.remove();
    });
    if (filtered.length > state.commentLimit) {
      list.insertAdjacentHTML('afterend', '<button class="comments-more" type="button" data-comments-more>もっと見る（残り' + formatNumber(filtered.length - state.commentLimit) + '件）</button>');
    }

    var count = document.getElementById('comments-count');
    if (count) count.textContent = formatNumber(filtered.length) + '件';
    var note = document.getElementById('comments-count-note');
    if (note) {
      note.textContent = query
        ? formatNumber(allComments.length) + '件中 ' + formatNumber(filtered.length) + '件'
        : formatNumber(allComments.length) + '件のコメント';
    }
  }

  function questionTotal(question, data) {
    if (data.questionTotals && data.questionTotals[question.id] != null) {
      return Number(data.questionTotals[question.id]) || 0;
    }
    var counts = (data.questions && data.questions[question.id]) || {};
    return question.options.reduce(function (sum, option) {
      return sum + (Number(counts[option.value]) || 0);
    }, 0);
  }

  function showLogin() {
    elements.loginView.hidden = false;
    elements.dashboardView.hidden = true;
    elements.logoutButton.hidden = true;
    document.title = '管理ログイン｜アンケート管理';
  }

  function showDashboard() {
    elements.loginView.hidden = true;
    elements.dashboardView.hidden = false;
    elements.logoutButton.hidden = false;
    elements.demoBanner.hidden = !state.demo;
    document.title = '回答レポート｜アンケート管理';
  }

  function setLoginBusy(busy) {
    elements.loginButton.disabled = busy || !hasFirebase;
    elements.loginButton.innerHTML = busy ? '確認中…' : loginIdleHtml;
    elements.email.disabled = busy;
    elements.password.disabled = busy;
  }

  function togglePassword() {
    var show = elements.password.type === 'password';
    elements.password.type = show ? 'text' : 'password';
    elements.togglePassword.textContent = show ? '隠す' : '表示';
    elements.togglePassword.setAttribute('aria-pressed', String(show));
  }

  function showLoginError(message) {
    elements.loginError.textContent = message || '';
  }

  function showReportError(message) {
    elements.reportError.textContent = message;
    elements.reportError.hidden = false;
  }

  function hideReportError() {
    elements.reportError.textContent = '';
    elements.reportError.hidden = true;
  }

  function setLoading(loading) {
    state.loading = loading;
    elements.reportBody.classList.toggle('is-busy', loading);
    elements.reportBody.setAttribute('aria-busy', String(loading));
    elements.refreshButton.disabled = loading;
    elements.rangeButtons.forEach(function (button) { button.disabled = loading; });
  }

  function updateLastUpdated() {
    var now = new Date();
    elements.lastUpdated.textContent = '最終更新 ' + new Intl.DateTimeFormat('ja-JP', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(now);
  }

  function downloadCsv() {
    if (state.demo) {
      showToast('サンプル表示ではCSVを利用できません。', true);
      return;
    }
    if (!state.user) {
      showToast('ログインしてからCSVをダウンロードしてください。', true);
      return;
    }

    var responses = filterRaw(state.raw, state.range);
    if (!responses.length) {
      showToast('CSVに出力する回答がありません。', true);
      return;
    }

    var csv = buildCsv(responses);
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var url = window.URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'konnyaku-survey-' + todayKey() + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { window.URL.revokeObjectURL(url); }, 1500);
    showToast('CSVをダウンロードしました。');
  }

  function buildCsv(responses) {
    var header = ['受信日時', '回答ID']
      .concat(questions.map(function (question) { return question.navLabel || question.title; }))
      .concat(['ひとこと', 'アンケート版', 'ページURL']);
    var lines = [header.map(csvCell).join(',')];

    responses.forEach(function (response) {
      var row = [formatCsvDate(response.receivedAt), response.id];
      questions.forEach(function (question) {
        row.push(answerLabel(question, response.answers[question.id]));
      });
      row.push(response.comment, response.surveyVersion, response.pageUrl);
      lines.push(row.map(csvCell).join(','));
    });

    return lines.join('\r\n');
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    if (/^[=+\-@\t\r]/.test(text)) {
      text = "'" + text;
    }
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function answerLabel(question, value) {
    if (!question) return value || '';
    var label = value;
    question.options.forEach(function (option) {
      if (option.value === value) label = option.label;
    });
    return label || '';
  }

  function showToast(message, isError) {
    elements.toast.textContent = message;
    elements.toast.classList.toggle('is-error', Boolean(isError));
    elements.toast.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      elements.toast.hidden = true;
    }, 4200);
  }

  function toRawResponse(doc) {
    var data = doc.data() || {};
    var date = toDate(data.createdAt);
    if (!date) return null;
    return {
      id: doc.id,
      responseId: doc.id,
      date: date,
      dateKey: dateKeyJst(date),
      receivedAt: date.toISOString(),
      answers: data.answers || {},
      comment: String(data.comment || ''),
      surveyVersion: String(data.surveyVersion || ''),
      pageUrl: String(data.pageUrl || '')
    };
  }

  function normalizeRaw(item, index) {
    var date = toDate(item.date) || toDate(item.receivedAt);
    if (!date) date = new Date();
    return {
      id: item.id || item.responseId || ('demo-' + index),
      responseId: item.responseId || item.id || ('demo-' + index),
      date: date,
      dateKey: item.dateKey || dateKeyJst(date),
      receivedAt: item.receivedAt || date.toISOString(),
      answers: item.answers || {},
      comment: String(item.comment || ''),
      surveyVersion: String(item.surveyVersion || ''),
      pageUrl: String(item.pageUrl || '')
    };
  }

  function toDate(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    if (typeof value.toDate === 'function') {
      var converted = value.toDate();
      return converted instanceof Date && !isNaN(converted.getTime()) ? converted : null;
    }
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function buildReport(raw, range) {
    var all = raw.map(normalizeRaw);
    var filtered = filterRaw(all, range);
    var today = todayKey();
    var counts = {};
    var questionTotals = {};
    var comments = [];
    var dailyMap = {};

    questions.forEach(function (question) {
      counts[question.id] = {};
      question.options.forEach(function (option) { counts[question.id][option.value] = 0; });
      questionTotals[question.id] = 0;
    });

    filtered.forEach(function (item) {
      questions.forEach(function (question) {
        var value = item.answers[question.id];
        if (value && counts[question.id][value] != null) {
          counts[question.id][value] += 1;
          questionTotals[question.id] += 1;
        }
      });
      if (item.comment) comments.push({ at: item.receivedAt, comment: item.comment });
    });

    all.forEach(function (item) {
      dailyMap[item.dateKey] = (dailyMap[item.dateKey] || 0) + 1;
    });

    var averages = {};
    Object.keys(scoreMaps).forEach(function (id) {
      averages[id] = averageScore(id, counts[id], questionTotals[id]);
    });

    var repeatTotal = questionTotals[repeatId] || 0;
    var positive = repeatTotal
      ? ((counts[repeatId].definitely + counts[repeatId].yes) / repeatTotal) * 100
      : null;

    comments.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });

    var daily = [];
    for (var offset = 13; offset >= 0; offset -= 1) {
      var day = dateKeyJst(new Date(Date.now() - offset * 86400000));
      daily.push({ date: day, count: dailyMap[day] || 0 });
    }
    var dailyTotal = daily.reduce(function (sum, item) { return sum + item.count; }, 0);

    var sorted = filtered.slice().sort(function (a, b) { return a.date - b.date; });

    return {
      generatedAt: new Date().toISOString(),
      period: { range: range, label: periodLabels[range] || periodLabels.all, from: rangeStartKey(range) },
      total: filtered.length,
      allTotal: all.length,
      today: all.filter(function (item) { return item.dateKey === today; }).length,
      commentCount: comments.length,
      firstResponseAt: sorted.length ? sorted[0].receivedAt : null,
      lastResponseAt: sorted.length ? sorted[sorted.length - 1].receivedAt : null,
      averages: averages,
      repeatPositiveRate: positive,
      questionTotals: questionTotals,
      questions: counts,
      daily: daily,
      dailyTotal: dailyTotal,
      comments: comments.slice(0, 500)
    };
  }

  function filterRaw(raw, range) {
    var fromKey = rangeStartKey(range);
    if (!fromKey) return raw.slice();
    return raw.filter(function (item) {
      return normalizeRaw(item).dateKey >= fromKey;
    });
  }

  function buildDemoRaw() {
    var random = seededRandom(20261124);
    var sampleComments = [
      'もちもちしていて、いつものクレープより食べごたえがありました。',
      'こんにゃくの香りはほとんど気にならなかったです。',
      'いちごの甘酸っぱさとクリームのバランスがよかったです。',
      'もう少しこんにゃくの存在感があってもおもしろいと思いました。',
      '子どもと一緒に食べました。また買いたいです。',
      '食感がやわらかくて食べやすかったです。',
      '香りが少し気になったので、レモンなどがあるとよさそうです。',
      '見た目がかわいくて、写真を撮ってしまいました。',
      '値段が決まったら教えてほしいです。',
      'ヤツドキクレープさんの他のメニューも気になります。',
      '思ったより普通のクレープで、こんにゃくを感じにくかったです。',
      '家族にも好評でした。また食べたいです。'
    ];
    var weights = {
      age: [2, 26, 24, 20, 14, 9, 5],
      gender: [52, 44, 2, 2],
      taste: [30, 34, 21, 10, 5],
      texture: [24, 35, 25, 11, 5],
      aroma: [22, 31, 28, 14, 5],
      konnyakuTaste: [24, 30, 27, 14, 5],
      textureDifference: [26, 31, 18, 25],
      eatAgain: [38, 31, 18, 9, 4]
    };
    var raw = [];

    for (var index = 0; index < 56; index += 1) {
      var daysAgo = index < 5 ? 0 : Math.floor(random() * 20);
      var receivedAt = new Date(Date.now() - daysAgo * 86400000 - Math.floor(random() * 7) * 3600000 - Math.floor(random() * 50) * 60000);
      var answers = {};
      questions.forEach(function (question) {
        answers[question.id] = weightedPick(question.options, weights[question.id] || [], random);
      });
      var comment = '';
      if (random() < 0.34) {
        comment = sampleComments[Math.floor(random() * sampleComments.length)];
      }
      raw.push({ receivedAt: receivedAt.toISOString(), answers: answers, comment: comment });
    }

    return raw;
  }

  function weightedPick(options, weights, random) {
    var total = weights.reduce(function (sum, value) { return sum + value; }, 0);
    if (!total) return options[0].value;
    var target = random() * total;
    var cursor = 0;
    for (var index = 0; index < options.length; index += 1) {
      cursor += weights[index] || 0;
      if (target <= cursor) return options[index].value;
    }
    return options[options.length - 1].value;
  }

  function seededRandom(seed) {
    var value = seed >>> 0;
    return function () {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function averageScore(id, counts, total) {
    var map = scoreMaps[id];
    if (!map || !total) return null;
    var score = 0;
    Object.keys(map).forEach(function (key) {
      score += (Number(counts[key]) || 0) * map[key];
    });
    return score / total;
  }

  function rangeStartKey(range) {
    if (range === 'today') return todayKey();
    if (range === '7') return dateKeyJst(new Date(Date.now() - 6 * 86400000));
    if (range === '30') return dateKeyJst(new Date(Date.now() - 29 * 86400000));
    return null;
  }

  function todayKey() {
    return dateKeyJst(new Date());
  }

  function dateKeyJst(date) {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    var values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + '-' + values.month + '-' + values.day;
  }

  function formatCsvDate(value) {
    var date = toDate(value);
    if (!date) return '';
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);
    var values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + '/' + values.month + '/' + values.day + ' ' + values.hour + ':' + values.minute + ':' + values.second;
  }

  function formatShortDate(value) {
    if (!value) return '';
    var parts = String(value).split('-');
    return Number(parts[1]) + '/' + Number(parts[2]);
  }

  function formatCommentDate(value) {
    var date = toDate(value);
    if (!date) return '';
    return new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }

  function shorten(value, max) {
    var text = String(value || '');
    return text.length > max ? text.slice(0, max) + '…' : text;
  }

  function parseDate(value) {
    var date = new Date(value);
    return isNaN(date.getTime()) ? new Date(NaN) : date;
  }

  function formatNumber(value) {
    var number = Number(value) || 0;
    return new Intl.NumberFormat('ja-JP').format(number);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
