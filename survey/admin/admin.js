(function () {
  'use strict';

  var config = window.KONNYAKU_SURVEY_CONFIG || {};
  var surveyMeta = window.KONNYAKU_SURVEY || {};
  var questions = Array.isArray(surveyMeta.questions) ? surveyMeta.questions : [];
  var endpoint = String(config.gasEndpoint || '').trim();
  var refreshSeconds = Math.max(10, Number(config.adminAutoRefreshSeconds) || 30);
  var storageKey = 'konnyaku-survey-admin-key';
  var questionById = {};
  var barQuestionIds = ['age', 'gender', 'taste', 'texture', 'aroma', 'konnyakuTaste', 'textureDifference'];
  var repeatId = 'eatAgain';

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
    autoRefresh: document.getElementById('auto-refresh'),
    lastUpdated: document.getElementById('last-updated'),
    rangeButtons: Array.prototype.slice.call(document.querySelectorAll('[data-range]')),
    toast: document.getElementById('admin-toast')
  };

  var loginIdleHtml = elements.loginButton.innerHTML;
  var state = {
    key: '',
    range: 'all',
    demo: false,
    data: null,
    demoRaw: null,
    loading: false,
    autoRefresh: true,
    timer: null,
    requestSeq: 0,
    signature: '',
    commentLimit: 20,
    commentQuery: '',
    toastTimer: null
  };

  init();

  function init() {
    if (!questions.length) {
      showLoginError('設問データを読み込めませんでした。questions.js を確認してください。');
    }

    if (!endpoint) {
      elements.setupNote.hidden = false;
      elements.demoButton.hidden = false;
      elements.loginButton.disabled = true;
    }

    bindEvents();

    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      openDemo();
      return;
    }

    if (!endpoint) return;

    var stored = readStoredKey();
    if (stored) {
      state.key = stored;
      setLoginBusy(true);
      fetchReport(stored, state.range).then(function (data) {
        state.data = data;
        showDashboard();
        renderReport(data, true);
        startAutoRefresh();
      }).catch(function (error) {
        handleInitialError(error);
      }).finally(function () {
        setLoginBusy(false);
      });
    }
  }

  function bindEvents() {
    elements.loginForm.addEventListener('submit', handleLogin);
    elements.password.addEventListener('input', function () {
      if (elements.loginError.textContent) showLoginError('');
    });
    elements.togglePassword.addEventListener('click', togglePassword);
    elements.demoButton.addEventListener('click', openDemo);
    elements.demoExit.addEventListener('click', function () {
      logout();
      showToast('サンプル表示を終了しました。');
    });
    elements.logoutButton.addEventListener('click', function () {
      logout();
      showToast('ログアウトしました。');
    });
    elements.refreshButton.addEventListener('click', function () {
      loadReport({ force: true });
    });
    elements.csvButton.addEventListener('click', downloadCsv);
    elements.printButton.addEventListener('click', function () { window.print(); });
    elements.autoRefresh.addEventListener('change', function () {
      state.autoRefresh = elements.autoRefresh.checked;
      if (state.autoRefresh) {
        startAutoRefresh();
        if (!state.demo) loadReport({ silent: true });
      } else {
        stopAutoRefresh();
      }
    });

    elements.rangeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var range = button.getAttribute('data-range');
        if (!range || range === state.range) return;
        setRange(range);
        loadReport({ force: true });
      });
    });

    elements.reportGrid.addEventListener('click', function (event) {
      var more = event.target.closest('[data-comments-more]');
      if (!more) return;
      state.commentLimit += 20;
      renderCommentsList();
    });

    elements.reportGrid.addEventListener('input', function (event) {
      if (event.target.id !== 'comment-search') return;
      state.commentQuery = event.target.value.trim();
      state.commentLimit = 20;
      renderCommentsList();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden || state.demo || !state.key || !state.autoRefresh) return;
      if (elements.dashboardView.hidden) return;
      loadReport({ silent: true });
    });
  }

  function handleLogin(event) {
    event.preventDefault();
    var password = elements.password.value.trim();

    if (!endpoint) {
      showLoginError('送信先が未設定です。survey/config.js の gasEndpoint を設定してください。');
      return;
    }
    if (!password) {
      showLoginError('パスワードを入力してください。');
      elements.password.focus();
      return;
    }

    setLoginBusy(true);
    showLoginError('');
    fetchReport(password, state.range).then(function (data) {
      state.key = password;
      state.demo = false;
      state.data = data;
      writeStoredKey(password);
      elements.password.value = '';
      showDashboard();
      renderReport(data, true);
      startAutoRefresh();
      showToast('ログインしました。');
    }).catch(function (error) {
      if (error.code === 'unauthorized') {
        showLoginError('パスワードが違います。もう一度お試しください。');
        elements.password.focus();
        elements.password.select();
      } else {
        showLoginError(error.message || '管理APIに接続できませんでした。');
      }
    }).finally(function () {
      setLoginBusy(false);
    });
  }

  function handleInitialError(error) {
    if (error.code === 'unauthorized') {
      clearStoredKey();
      state.key = '';
      showLoginError('ログインの有効期限が切れました。もう一度ログインしてください。');
    } else {
      showLoginError(error.message || '管理APIに接続できませんでした。');
    }
  }

  function fetchReport(key, range) {
    var url = apiUrl('results', key, range);
    return fetch(url, { cache: 'no-store', redirect: 'follow' }).then(function (response) {
      if (!response.ok) {
        throw makeApiError('http', '管理APIからデータを取得できませんでした（HTTP ' + response.status + '）。');
      }
      return response.json();
    }).then(function (payload) {
      if (!payload || payload.ok !== true) {
        throw makeApiError(
          payload && payload.error ? payload.error : 'unknown',
          payload && payload.message ? payload.message : '集計データを取得できませんでした。'
        );
      }
      return payload.data;
    }).catch(function (error) {
      if (error && error.code) throw error;
      throw makeApiError('network', '管理APIに接続できませんでした。通信環境とGASのデプロイ設定を確認してください。');
    });
  }

  function apiUrl(action, key, range) {
    var separator = endpoint.indexOf('?') === -1 ? '?' : '&';
    return endpoint + separator
      + 'action=' + encodeURIComponent(action)
      + '&range=' + encodeURIComponent(range || state.range)
      + '&key=' + encodeURIComponent(key || state.key)
      + '&_=' + Date.now();
  }

  function makeApiError(code, message) {
    var error = new Error(message);
    error.code = code;
    return error;
  }

  function loadReport(options) {
    options = options || {};
    if (state.demo) {
      state.data = buildDemoReport(state.range);
      renderReport(state.data, true);
      updateLastUpdated();
      return;
    }
    if (!state.key) {
      showLogin();
      return;
    }

    var seq = ++state.requestSeq;
    setLoading(true);
    hideReportError();

    fetchReport(state.key, state.range).then(function (data) {
      if (seq !== state.requestSeq) return;
      state.data = data;
      showDashboard();
      renderReport(data, Boolean(options.force));
      updateLastUpdated();
      startAutoRefresh();
    }).catch(function (error) {
      if (seq !== state.requestSeq) return;
      if (error.code === 'unauthorized') {
        logout('ログインの有効期限が切れました。もう一度ログインしてください。');
        return;
      }
      showReportError(error.message || '集計データを更新できませんでした。');
      if (!options.silent) showToast(error.message || '更新できませんでした。', true);
    }).finally(function () {
      if (seq === state.requestSeq) setLoading(false);
    });
  }

  function renderReport(data, force) {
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

  function setRange(range) {
    state.range = range;
    elements.rangeButtons.forEach(function (button) {
      var active = button.getAttribute('data-range') === range;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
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

  function logout(message) {
    stopAutoRefresh();
    state.requestSeq += 1;
    clearStoredKey();
    state.key = '';
    state.demo = false;
    state.data = null;
    state.signature = '';
    state.commentQuery = '';
    state.commentLimit = 20;
    state.autoRefresh = true;
    elements.autoRefresh.checked = true;
    elements.autoRefresh.disabled = false;
    elements.csvButton.disabled = false;
    elements.reportGrid.innerHTML = '';
    elements.summaryGrid.innerHTML = '';
    elements.emptyState.hidden = true;
    elements.demoBanner.hidden = true;
    elements.reportSummary.textContent = '回答を読み込んでいます…';
    elements.lastUpdated.textContent = '最終更新 —';
    hideReportError();
    showLogin();
    elements.password.value = '';
    elements.password.type = 'password';
    elements.togglePassword.textContent = '表示';
    elements.togglePassword.setAttribute('aria-pressed', 'false');
    if (message) showLoginError(message);
    else showLoginError('');
  }

  function openDemo() {
    state.demo = true;
    state.key = '';
    state.range = 'all';
    state.commentQuery = '';
    state.commentLimit = 20;
    setRange('all');
    state.data = buildDemoReport('all');
    elements.demoBanner.hidden = false;
    elements.autoRefresh.disabled = true;
    elements.csvButton.disabled = true;
    elements.loginError.textContent = '';
    showDashboard();
    renderReport(state.data, true);
    updateLastUpdated();
    stopAutoRefresh();
  }

  function setLoginBusy(busy) {
    elements.loginButton.disabled = busy || !endpoint;
    elements.loginButton.innerHTML = busy ? '確認中…' : loginIdleHtml;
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

  function startAutoRefresh() {
    stopAutoRefresh();
    if (!state.autoRefresh || state.demo) return;
    state.timer = window.setInterval(function () {
      if (document.hidden || elements.dashboardView.hidden) return;
      if (isEditing()) return;
      loadReport({ silent: true });
    }, refreshSeconds * 1000);
  }

  function stopAutoRefresh() {
    if (state.timer) {
      window.clearInterval(state.timer);
      state.timer = null;
    }
  }

  function isEditing() {
    var active = document.activeElement;
    return !!active && active.id === 'comment-search';
  }

  function downloadCsv() {
    if (state.demo) {
      showToast('サンプル表示ではCSVを利用できません。', true);
      return;
    }
    if (!state.key) {
      showToast('ログインしてからCSVをダウンロードしてください。', true);
      return;
    }

    elements.csvButton.disabled = true;
    fetch(apiUrl('csv'), { cache: 'no-store', redirect: 'follow' }).then(function (response) {
      if (!response.ok) throw new Error('CSVを取得できませんでした（HTTP ' + response.status + '）。');
      return response.text();
    }).then(function (text) {
      if (text.trim().charAt(0) === '{') {
        var payload = JSON.parse(text);
        throw new Error(payload && payload.message ? payload.message : 'CSVを取得できませんでした。');
      }
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      var url = window.URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'konnyaku-survey-' + todayKey() + '.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { window.URL.revokeObjectURL(url); }, 1500);
      showToast('CSVをダウンロードしました。');
    }).catch(function (error) {
      showToast(error.message || 'CSVをダウンロードできませんでした。', true);
    }).finally(function () {
      elements.csvButton.disabled = state.demo;
    });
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

  function readStoredKey() {
    try {
      return window.sessionStorage.getItem(storageKey) || '';
    } catch (error) {
      return '';
    }
  }

  function writeStoredKey(key) {
    try {
      window.sessionStorage.setItem(storageKey, key);
    } catch (error) { /* noop */ }
  }

  function clearStoredKey() {
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch (error) { /* noop */ }
  }

  function buildDemoReport(range) {
    var raw = state.demoRaw || (state.demoRaw = buildDemoRaw());
    var fromKey = rangeStartKey(range);
    var today = todayKey();
    var filtered = raw.filter(function (item) {
      return !fromKey || dateKeyJst(new Date(item.receivedAt)) >= fromKey;
    });
    var counts = {};
    var questionTotals = {};
    var comments = [];
    var dailyMap = {};

    questions.forEach(function (question) {
      counts[question.id] = {};
      question.options.forEach(function (option) { counts[question.id][option.value] = 0; });
    });

    filtered.forEach(function (item) {
      questions.forEach(function (question) {
        var value = item.answers[question.id];
        if (value && counts[question.id][value] != null) counts[question.id][value] += 1;
      });
      if (item.comment) comments.push({ at: item.receivedAt, comment: item.comment });
    });

    raw.forEach(function (item) {
      var day = dateKeyJst(new Date(item.receivedAt));
      dailyMap[day] = (dailyMap[day] || 0) + 1;
    });

    questions.forEach(function (question) {
      questionTotals[question.id] = question.options.reduce(function (sum, option) {
        return sum + counts[question.id][option.value];
      }, 0);
    });

    comments.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });

    var averages = {};
    Object.keys(scoreMaps).forEach(function (id) {
      averages[id] = averageScore(id, counts[id], questionTotals[id]);
    });

    var repeatTotal = questionTotals[repeatId] || 0;
    var positive = repeatTotal
      ? ((counts[repeatId].definitely + counts[repeatId].yes) / repeatTotal) * 100
      : null;

    var daily = [];
    for (var offset = 13; offset >= 0; offset -= 1) {
      var day = dateKeyJst(new Date(Date.now() - offset * 86400000));
      daily.push({ date: day, count: dailyMap[day] || 0 });
    }
    var dailyTotal = daily.reduce(function (sum, item) { return sum + item.count; }, 0);

    var sorted = filtered.slice().sort(function (a, b) { return new Date(a.receivedAt) - new Date(b.receivedAt); });

    return {
      generatedAt: new Date().toISOString(),
      period: { range: range, label: periodLabels[range] || periodLabels.all, from: fromKey },
      total: filtered.length,
      allTotal: raw.length,
      today: raw.filter(function (item) { return dateKeyJst(new Date(item.receivedAt)) === today; }).length,
      commentCount: comments.length,
      firstResponseAt: sorted.length ? sorted[0].receivedAt : null,
      lastResponseAt: sorted.length ? sorted[sorted.length - 1].receivedAt : null,
      averages: averages,
      repeatPositiveRate: positive,
      questionTotals: questionTotals,
      questions: counts,
      daily: daily,
      dailyTotal: dailyTotal,
      comments: comments
    };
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

  function formatShortDate(value) {
    if (!value) return '';
    var parts = String(value).split('-');
    return Number(parts[1]) + '/' + Number(parts[2]);
  }

  function formatCommentDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ja-JP', {
      timeZone: 'Asia/Tokyo',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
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
