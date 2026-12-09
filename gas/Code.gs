/**
 * こんにゃくクレープ アンケート API
 *
 * 回答の保存（POST）と、管理画面用の集計・CSV（GET）を担当します。
 *
 * 使い方:
 * 1. 回答を保存したいGoogleスプレッドシートを開く
 * 2. 「拡張機能」→「Apps Script」を開く
 * 3. このファイルの内容を Code.gs に貼り付けて保存
 * 4. エディタで setup を1回実行し、権限を承認
 * 5. エディタで setAdminPassword('8文字以上のパスワード') を1回実行
 * 6. 「デプロイ」→「新しいデプロイ」→「ウェブアプリ」
 *    - 実行ユーザー: 自分
 *    - アクセスできるユーザー: 全員
 * 7. 発行されたURLを survey/config.js の gasEndpoint に貼り付ける
 */

var SHEET_NAME = 'responses';
var TIMEZONE = 'Asia/Tokyo';
var SCRIPT_VERSION = '2026-12-09';
var PASSWORD_MIN_LENGTH = 8;
var PASSWORD_HASH_PROP = 'ADMIN_PASSWORD_HASH';
var PASSWORD_SALT_PROP = 'ADMIN_PASSWORD_SALT';
var MAX_COMMENT_LENGTH = 300;
var MAX_REPORT_COMMENTS = 500;

/**
 * 設問定義。survey/questions.js と value を一致させてください。
 * 並び順がスプレッドシートの列順になります。
 */
var QUESTIONS = [
  {
    id: 'age',
    label: '年齢',
    options: [
      ['under_10', '10代未満'],
      ['10s', '10代'],
      ['20s', '20代'],
      ['30s', '30代'],
      ['40s', '40代'],
      ['50s', '50代'],
      ['60s_over', '60代以上']
    ]
  },
  {
    id: 'gender',
    label: '性別',
    optional: true,
    options: [
      ['female', '女性'],
      ['male', '男性'],
      ['other', 'その他'],
      ['no_answer', '回答しない']
    ]
  },
  {
    id: 'taste',
    label: '味',
    options: [
      ['very_tasty', 'とてもおいしい'],
      ['tasty', 'おいしい'],
      ['neutral', 'ふつう'],
      ['not_very_tasty', '少し好みに合わなかった'],
      ['not_tasty', '好みに合わなかった']
    ]
  },
  {
    id: 'texture',
    label: '食感',
    options: [
      ['very_good', 'とても良い'],
      ['good', '良い'],
      ['neutral', 'ふつう'],
      ['not_very_good', 'あまり良くない'],
      ['not_good', '良くない']
    ]
  },
  {
    id: 'aroma',
    label: 'こんにゃくの香り',
    options: [
      ['not_at_all', 'まったく感じない'],
      ['hardly', 'あまり感じない'],
      ['slightly', '少し感じる'],
      ['noticeable', '感じる'],
      ['strongly', '強く感じる']
    ]
  },
  {
    id: 'konnyakuTaste',
    label: 'こんにゃくの味',
    options: [
      ['not_at_all', 'まったく感じない'],
      ['hardly', 'あまり感じない'],
      ['slightly', '少し感じる'],
      ['noticeable', '感じる'],
      ['strongly', '強く感じる']
    ]
  },
  {
    id: 'textureDifference',
    label: '食感の違い',
    options: [
      ['clear', 'はっきり感じた'],
      ['slight', '少し感じた'],
      ['none', '感じなかった'],
      ['hard_to_compare', '普段のクレープと比べにくい']
    ]
  },
  {
    id: 'eatAgain',
    label: 'また食べたいか',
    options: [
      ['definitely', 'ぜひ食べたい'],
      ['yes', '食べたい'],
      ['maybe', 'どちらともいえない'],
      ['not_really', 'あまり食べたくない'],
      ['no', '食べたくない']
    ]
  }
];

var HEADERS = ['受信日時', '回答ID']
  .concat(QUESTIONS.map(function (question) { return question.label; }))
  .concat(['ひとこと', 'アンケート版', 'ページURL']);

var ANSWER_START_COLUMN = 3;
var COMMENT_COLUMN = ANSWER_START_COLUMN + QUESTIONS.length;
var VERSION_COLUMN = COMMENT_COLUMN + 1;
var PAGE_URL_COLUMN = VERSION_COLUMN + 1;

var RANGE_LABELS = {
  all: 'すべての回答',
  today: '今日の回答',
  '7': '直近7日',
  '30': '直近30日'
};

var SCORE_MAPS = {
  taste: { very_tasty: 5, tasty: 4, neutral: 3, not_very_tasty: 2, not_tasty: 1 },
  texture: { very_good: 5, good: 4, neutral: 3, not_very_good: 2, not_good: 1 },
  aroma: { not_at_all: 1, hardly: 2, slightly: 3, noticeable: 4, strongly: 5 },
  konnyakuTaste: { not_at_all: 1, hardly: 2, slightly: 3, noticeable: 4, strongly: 5 },
  eatAgain: { definitely: 5, yes: 4, maybe: 3, not_really: 2, no: 1 }
};


/* ------------------------------------------------------------------ *
 * 初期設定
 * ------------------------------------------------------------------ */

/**
 * 最初に1回だけ実行してください。
 * シートと見出し行を作成します。
 */
function setup() {
  var sheet = getSheet_();
  formatSheet_(sheet);

  var message = '準備ができました。\n\n'
    + '次に、エディタで setAdminPassword(\'8文字以上のパスワード\') を実行してください。\n'
    + 'その後「デプロイ」→「新しいデプロイ」→「ウェブアプリ」で公開します。';

  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (error) {
    console.log(message);
  }
}


/**
 * 管理画面のパスワードを設定します。エディタから1回だけ実行してください。
 * パスワードそのものは保存せず、ソルト付きSHA-256ハッシュだけを保存します。
 */
function setAdminPassword(password) {
  var value = String(password == null ? '' : password).trim();
  if (value.length < PASSWORD_MIN_LENGTH) {
    throw new Error('パスワードは' + PASSWORD_MIN_LENGTH + '文字以上にしてください。');
  }

  var salt = Utilities.getUuid().replace(/-/g, '');
  var hash = hashPassword_(value, salt);
  var properties = PropertiesService.getScriptProperties();
  properties.setProperty(PASSWORD_SALT_PROP, salt);
  properties.setProperty(PASSWORD_HASH_PROP, hash);

  console.log('管理者パスワードを設定しました。デプロイ済みの場合は、管理画面のログインで確認してください。');
}


/**
 * 管理画面のパスワード設定を削除します。
 */
function clearAdminPassword() {
  var properties = PropertiesService.getScriptProperties();
  properties.deleteProperty(PASSWORD_HASH_PROP);
  properties.deleteProperty(PASSWORD_SALT_PROP);
  console.log('管理者パスワード設定を削除しました。');
}


/**
 * 管理画面のパスワードが設定済みか確認します。
 */
function checkAdminPassword() {
  var properties = PropertiesService.getScriptProperties();
  var configured = Boolean(properties.getProperty(PASSWORD_HASH_PROP) && properties.getProperty(PASSWORD_SALT_PROP));
  console.log(configured ? '管理者パスワードは設定済みです。' : '管理者パスワードは未設定です。setAdminPassword を実行してください。');
  return configured;
}


/* ------------------------------------------------------------------ *
 * GET: 管理画面API・CSV・動作確認ページ
 * ------------------------------------------------------------------ */

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || '').trim();

  if (action === 'results') {
    return jsonOutput_(handleResults_(params));
  }
  if (action === 'csv') {
    return handleCsv_(params);
  }
  if (action === 'ping') {
    return jsonOutput_({
      ok: true,
      service: 'konnyaku-survey',
      version: SCRIPT_VERSION,
      passwordConfigured: isPasswordConfigured_(),
      time: new Date().toISOString()
    });
  }

  return infoPage_();
}


function handleResults_(params) {
  try {
    verifyAdminKey_(params.key);
    var range = normalizeRange_(params.range);
    return { ok: true, data: buildReport_(range) };
  } catch (error) {
    return errorPayload_(error);
  }
}


function handleCsv_(params) {
  try {
    verifyAdminKey_(params.key);
    var range = normalizeRange_(params.range);
    var responses = filterResponses_(readResponses_(), range);
    return csvOutput_(buildCsv_(responses));
  } catch (error) {
    return jsonOutput_(errorPayload_(error));
  }
}


/* ------------------------------------------------------------------ *
 * POST: 回答の保存
 * ------------------------------------------------------------------ */

function doPost(e) {
  var params = (e && e.parameter) || {};
  var requestId = String(params.requestId || '').slice(0, 80);

  try {
    // ボット対策: 画面に見えない項目が埋まっていたら、成功したように見せて保存しない
    if (String(params.website || '') !== '') {
      return postMessageResponse_('ok', requestId);
    }

    // 同じリクエストの再送は二重保存しない
    if (requestId && isDuplicate_(requestId)) {
      return postMessageResponse_('ok', requestId);
    }

    var data = validate_(params);
    appendResponse_(data);

    if (requestId) {
      try {
        CacheService.getScriptCache().put('req:' + requestId, '1', 21600);
      } catch (cacheError) {
        console.warn('CacheService error: ' + cacheError);
      }
    }

    return postMessageResponse_('ok', requestId);
  } catch (error) {
    console.error(error);
    return postMessageResponse_('error', requestId, '送信を完了できませんでした。時間をおいて、もう一度お試しください。');
  }
}


/**
 * 動作確認用。テスト行が1行追加されます。
 * 確認後、シートからテスト行を削除してください。
 */
function testDoPost() {
  var params = {
    requestId: 'test-' + Utilities.getUuid(),
    comment: 'テスト送信です。',
    surveyVersion: 'test',
    pageUrl: 'https://example.com/survey/'
  };
  QUESTIONS.forEach(function (question) {
    params[question.id] = question.options[0][0];
  });

  var result = doPost({ parameter: params });
  console.log(result.getContent());
}


function validate_(params) {
  var comment = normalizeComment_(params.comment);
  var surveyVersion = String(params.surveyVersion || '').trim().slice(0, 32);
  var pageUrl = String(params.pageUrl || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 500);
  var answers = {};

  QUESTIONS.forEach(function (question) {
    var value = String(params[question.id] || '').trim();
    var allowed = question.options.map(function (option) { return option[0]; });
    if (question.optional && !value) {
      answers[question.id] = '';
      return;
    }
    if (allowed.indexOf(value) === -1) {
      throw new Error('Invalid answer: ' + question.id + '=' + value);
    }
    answers[question.id] = value;
  });

  if (surveyVersion && !/^[a-zA-Z0-9._-]+$/.test(surveyVersion)) {
    surveyVersion = '';
  }

  return {
    answers: answers,
    comment: comment,
    surveyVersion: surveyVersion,
    pageUrl: pageUrl
  };
}


function appendResponse_(data) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var sheet = getSheet_();
    var row = [new Date(), Utilities.getUuid()];
    QUESTIONS.forEach(function (question) {
      row.push(data.answers[question.id]);
    });
    row.push(data.comment, data.surveyVersion, data.pageUrl);
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}


/* ------------------------------------------------------------------ *
 * 管理レポート
 * ------------------------------------------------------------------ */

function buildReport_(range) {
  var allResponses = readResponses_();
  var responses = filterResponses_(allResponses, range);
  var todayKey = dateKey_(new Date());
  var counts = {};
  var questionTotals = {};
  var averages = {};
  var dailyMap = {};
  var comments = [];
  var repeatTotal;
  var repeatPositiveRate = null;

  QUESTIONS.forEach(function (question) {
    counts[question.id] = {};
    question.options.forEach(function (option) {
      counts[question.id][option[0]] = 0;
    });
    questionTotals[question.id] = 0;
  });

  responses.forEach(function (response) {
    QUESTIONS.forEach(function (question) {
      var value = response.answers[question.id];
      if (value && counts[question.id][value] != null) {
        counts[question.id][value] += 1;
        questionTotals[question.id] += 1;
      }
    });

    if (response.comment) {
      comments.push({ at: response.atIso, comment: response.comment });
    }
  });

  // 日別推移は期間フィルターに関係なく、直近14日間の全体回答を表示する
  allResponses.forEach(function (response) {
    dailyMap[response.dateKey] = (dailyMap[response.dateKey] || 0) + 1;
  });

  Object.keys(SCORE_MAPS).forEach(function (id) {
    averages[id] = averageScore_(id, counts[id], questionTotals[id]);
  });

  repeatTotal = questionTotals.eatAgain || 0;
  if (repeatTotal) {
    repeatPositiveRate = ((counts.eatAgain.definitely + counts.eatAgain.yes) / repeatTotal) * 100;
  }

  comments.sort(function (a, b) {
    return new Date(b.at).getTime() - new Date(a.at).getTime();
  });

  var daily = [];
  for (var offset = 13; offset >= 0; offset -= 1) {
    var day = dateKey_(new Date(Date.now() - offset * 86400000));
    daily.push({ date: day, count: dailyMap[day] || 0 });
  }

  var sorted = responses.slice().sort(function (a, b) {
    return a.date.getTime() - b.date.getTime();
  });

  var period = {
    range: range,
    label: RANGE_LABELS[range],
    from: rangeStartKey_(range)
  };

  return {
    generatedAt: new Date().toISOString(),
    scriptVersion: SCRIPT_VERSION,
    period: period,
    total: responses.length,
    allTotal: allResponses.length,
    today: allResponses.filter(function (response) {
      return response.dateKey === todayKey;
    }).length,
    commentCount: comments.length,
    firstResponseAt: sorted.length ? sorted[0].atIso : null,
    lastResponseAt: sorted.length ? sorted[sorted.length - 1].atIso : null,
    averages: averages,
    repeatPositiveRate: repeatPositiveRate,
    questionTotals: questionTotals,
    questions: counts,
    daily: daily,
    dailyTotal: daily.reduce(function (sum, item) { return sum + item.count; }, 0),
    comments: comments.slice(0, MAX_REPORT_COMMENTS)
  };
}


function readResponses_() {
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  var responses = [];

  values.forEach(function (row) {
    var date = row[0] instanceof Date ? row[0] : new Date(row[0]);
    if (!row[0] || isNaN(date.getTime())) return;

    var answers = {};
    QUESTIONS.forEach(function (question, index) {
      answers[question.id] = String(row[ANSWER_START_COLUMN - 1 + index] || '').trim();
    });

    responses.push({
      date: date,
      dateKey: dateKey_(date),
      atIso: date.toISOString(),
      responseId: String(row[1] || '').trim(),
      answers: answers,
      comment: String(row[COMMENT_COLUMN - 1] || '').trim(),
      surveyVersion: String(row[VERSION_COLUMN - 1] || '').trim(),
      pageUrl: String(row[PAGE_URL_COLUMN - 1] || '').trim()
    });
  });

  return responses;
}


function filterResponses_(responses, range) {
  var fromKey = rangeStartKey_(range);
  if (!fromKey) return responses;
  return responses.filter(function (response) {
    return response.dateKey >= fromKey;
  });
}


function buildCsv_(responses) {
  var header = HEADERS.slice();
  var lines = [header.map(csvCell_).join(',')];

  responses.forEach(function (response) {
    var row = [
      Utilities.formatDate(response.date, TIMEZONE, 'yyyy/MM/dd HH:mm:ss'),
      response.responseId
    ];
    QUESTIONS.forEach(function (question) {
      row.push(answerLabel_(question, response.answers[question.id]));
    });
    row.push(response.comment, response.surveyVersion, response.pageUrl);
    lines.push(row.map(csvCell_).join(','));
  });

  return lines.join('\r\n');
}


function answerLabel_(question, value) {
  var label = value;
  question.options.forEach(function (option) {
    if (option[0] === value) label = option[1];
  });
  return label;
}


function averageScore_(id, counts, total) {
  var map = SCORE_MAPS[id];
  if (!map || !total) return null;
  var score = 0;
  Object.keys(map).forEach(function (key) {
    score += (Number(counts[key]) || 0) * map[key];
  });
  return score / total;
}


function normalizeRange_(range) {
  var value = String(range || 'all');
  return Object.prototype.hasOwnProperty.call(RANGE_LABELS, value) ? value : 'all';
}


function rangeStartKey_(range) {
  if (range === 'today') return dateKey_(new Date());
  if (range === '7') return dateKey_(new Date(Date.now() - 6 * 86400000));
  if (range === '30') return dateKey_(new Date(Date.now() - 29 * 86400000));
  return null;
}


function dateKey_(date) {
  return Utilities.formatDate(date, TIMEZONE, 'yyyy-MM-dd');
}


/* ------------------------------------------------------------------ *
 * 認証
 * ------------------------------------------------------------------ */

function verifyAdminKey_(key) {
  var properties = PropertiesService.getScriptProperties();
  var storedHash = properties.getProperty(PASSWORD_HASH_PROP);
  var salt = properties.getProperty(PASSWORD_SALT_PROP);

  if (!storedHash || !salt) {
    throw apiError_('not_configured', '管理者パスワードが未設定です。GASのエディタで setAdminPassword を実行してください。');
  }
  if (!key) {
    throw apiError_('unauthorized', 'パスワードを入力してください。');
  }
  if (!constantTimeEquals_(hashPassword_(String(key), salt), storedHash)) {
    throw apiError_('unauthorized', 'パスワードが違います。');
  }
}


function hashPassword_(password, salt) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + password,
    Utilities.Charset.UTF_8
  );
  return digest.map(function (byte) {
    var value = (byte < 0 ? byte + 256 : byte).toString(16);
    return value.length === 1 ? '0' + value : value;
  }).join('');
}


function constantTimeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var difference = 0;
  for (var index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}


function isPasswordConfigured_() {
  var properties = PropertiesService.getScriptProperties();
  return Boolean(properties.getProperty(PASSWORD_HASH_PROP) && properties.getProperty(PASSWORD_SALT_PROP));
}


/* ------------------------------------------------------------------ *
 * シート
 * ------------------------------------------------------------------ */

function getSheet_() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error('このスクリプトはスプレッドシートに紐づけてください。');
  }

  var sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    formatSheet_(sheet);
  } else {
    var current = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0].map(String);
    if (current.join('|') !== HEADERS.join('|')) {
      throw new Error(
        '既存の「' + SHEET_NAME + '」シートの見出しが新しい形式と一致しません。'
        + '旧シートを別名に変更するか、新しいスプレッドシートで setup を実行してください。'
      );
    }
  }

  return sheet;
}


function formatSheet_(sheet) {
  sheet.getRange(1, 1, 1, HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#22343e')
    .setFontColor('#FFFFFF')
    .setVerticalAlignment('middle');

  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 38);

  sheet.getRange('A:A').setNumberFormat('yyyy/mm/dd hh:mm:ss');
  sheet.getRange('A:A').setHorizontalAlignment('left');
  sheet.getRange(ANSWER_START_COLUMN, 1, sheet.getMaxRows(), QUESTIONS.length)
    .setHorizontalAlignment('center');
  sheet.getRange(COMMENT_COLUMN, 1, sheet.getMaxRows(), 1)
    .setWrap(true)
    .setVerticalAlignment('top');
  sheet.getRange(PAGE_URL_COLUMN, 1, sheet.getMaxRows(), 1)
    .setWrap(true)
    .setVerticalAlignment('top');

  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidth(2, 290);
  for (var column = ANSWER_START_COLUMN; column < COMMENT_COLUMN; column += 1) {
    sheet.setColumnWidth(column, 120);
  }
  sheet.setColumnWidth(COMMENT_COLUMN, 340);
  sheet.setColumnWidth(VERSION_COLUMN, 110);
  sheet.setColumnWidth(PAGE_URL_COLUMN, 260);

  if (sheet.getLastRow() > 1 && !sheet.getFilter()) {
    sheet.getRange(1, 1, sheet.getLastRow(), HEADERS.length).createFilter();
  }
}


/* ------------------------------------------------------------------ *
 * レスポンス
 * ------------------------------------------------------------------ */

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}


function csvOutput_(csv) {
  return ContentService
    .createTextOutput('\uFEFF' + csv)
    .setMimeType(ContentService.MimeType.CSV);
}


function errorPayload_(error) {
  var code = error && error.apiCode ? error.apiCode : 'server_error';
  var message = code === 'server_error'
    ? 'サーバーでエラーが発生しました。時間をおいて、もう一度お試しください。'
    : (error.message || 'エラーが発生しました。');

  if (code === 'server_error') console.error(error);
  return { ok: false, error: code, message: message };
}


function apiError_(code, message) {
  var error = new Error(message);
  error.apiCode = code;
  return error;
}


function postMessageResponse_(status, requestId, message) {
  var payload = {
    type: 'konnyaku-survey',
    status: status,
    requestId: requestId || '',
    message: message || ''
  };

  var html = '<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta name="robots" content="noindex">'
    + '<title>送信完了</title></head><body>'
    + '<p>送信が完了しました。この画面は閉じて構いません。</p>'
    + '<script>parent.postMessage(' + safeJson_(payload) + ', "*");</script>'
    + '</body></html>';

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


function infoPage_() {
  var passwordState = isPasswordConfigured_()
    ? '管理者パスワードは設定済みです。'
    : '管理者パスワードは未設定です。エディタで setAdminPassword を実行してください。';

  var html = '<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta name="robots" content="noindex">'
    + '<title>こんにゃくクレープ アンケートAPI</title>'
    + '<style>body{font-family:sans-serif;background:#f5fbfd;color:#22343e;padding:32px;line-height:1.8}'
    + 'h1{font-size:20px}code{background:#eaf7fb;padding:2px 6px;border-radius:4px;word-break:break-all}'
    + '.note{color:#5d7480;font-size:13px}</style></head><body>'
    + '<h1>こんにゃくクレープ アンケートAPI</h1>'
    + '<p>このURLは、アンケートの回答送信と管理画面の集計に使用しています。</p>'
    + '<p>回答はGoogleスプレッドシートの <code>' + SHEET_NAME + '</code> シートに保存されます。</p>'
    + '<p class="note">' + passwordState + '</p>'
    + '</body></html>';

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


/* ------------------------------------------------------------------ *
 * ユーティリティ
 * ------------------------------------------------------------------ */

function isDuplicate_(requestId) {
  try {
    return CacheService.getScriptCache().get('req:' + requestId) !== null;
  } catch (error) {
    console.warn('CacheService error: ' + error);
    return false;
  }
}


function normalizeComment_(value) {
  return String(value || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, MAX_COMMENT_LENGTH);
}


function csvCell_(value) {
  var text = String(value == null ? '' : value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }
  return '"' + text.replace(/"/g, '""') + '"';
}


function safeJson_(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
