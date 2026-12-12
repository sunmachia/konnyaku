(function () {
  'use strict';

  var config = window.KONNYAKU_SURVEY_CONFIG || {};
  var meta = window.KONNYAKU_SURVEY || {};
  var questions = Array.isArray(meta.questions) ? meta.questions : [];
  var form = document.getElementById('survey-form');
  if (!form || !questions.length) return;

  var firebaseClient = window.KONNYAKU_FIREBASE || null;
  var useFirestore = Boolean(firebaseClient && firebaseClient.isConfigured());
  var repeatLockMs = Math.max(0, Number(config.repeatLockHours) || 0) * 60 * 60 * 1000;
  var repeatStorageKey = 'konnyaku-survey-last-success';

  var profileQuestions = questions.filter(function (question) {
    return question.group === 'profile';
  });
  var productQuestions = questions.filter(function (question) {
    return question.group !== 'profile';
  });
  var requiredQuestions = questions.filter(function (question) {
    return question.required !== false;
  });

  var elements = {
    profileList: document.getElementById('profile-list'),
    questionList: document.getElementById('question-list'),
    progress: document.querySelector('.survey-progress'),
    progressCount: document.getElementById('progress-count'),
    progressTrack: document.getElementById('progress-track'),
    progressFill: document.getElementById('progress-fill'),
    progressCaption: document.getElementById('progress-caption'),
    comment: document.getElementById('comment'),
    commentCount: document.getElementById('comment-count'),
    previewNote: document.getElementById('preview-note'),
    submitButton: document.getElementById('submit-button'),
    sendStatus: document.getElementById('send-status'),
    confirmView: document.getElementById('confirm-view'),
    confirmList: document.getElementById('confirm-list'),
    confirmSend: document.getElementById('confirm-send'),
    confirmBack: document.getElementById('confirm-back'),
    confirmStatus: document.getElementById('confirm-status'),
    successView: document.getElementById('success-view'),
    restartButton: document.getElementById('restart-button'),
    repeatNote: document.getElementById('repeat-note'),
    submitFrame: document.getElementById('survey-target')
  };

  var total = requiredQuestions.length;
  var requestId = createRequestId();
  var sending = false;
  var originalTitle = document.title;
  var idleSendHtml = elements.confirmSend.innerHTML;

  elements.progressCount.textContent = '0 / ' + total;
  elements.progressTrack.setAttribute('aria-valuemax', String(total));

  renderProfile();
  renderQuestions();
  bindEvents();
  updateProgress();

  if (!useFirestore && !getEndpoint()) {
    elements.previewNote.hidden = false;
  }

  updateRepeatNote();

  function getEndpoint() {
    return String(config.gasEndpoint || '').trim();
  }

  function renderProfile() {
    if (!profileQuestions.length) return;

    var fields = profileQuestions.map(function (question) {
      var options = question.options.map(function (option) {
        var inputId = 'answer-' + question.id + '-' + option.value;
        return '<div class="answer-option">'
          + '<input type="radio" id="' + inputId + '" name="' + escapeHtml(question.id) + '" value="' + escapeHtml(option.value) + '"' + (question.required === false ? '' : ' required') + '>'
          + '<label for="' + inputId + '">'
          + '<span class="choice-indicator" aria-hidden="true"></span>'
          + '<span class="choice-label">' + escapeHtml(option.label) + '</span>'
          + '</label>'
          + '</div>';
      }).join('');

      return '<fieldset class="profile-field" id="question-' + escapeHtml(question.id) + '" data-question="' + escapeHtml(question.id) + '" data-accent="' + escapeHtml(question.accent) + '">'
        + '<legend class="profile-legend"><span class="profile-title">' + escapeHtml(question.title) + '</span>' + requiredTag(question) + '</legend>'
        + '<p class="profile-hint">' + escapeHtml(question.hint) + '</p>'
        + '<div class="profile-options answer-options">' + options + '</div>'
        + '<p class="question-error" hidden>この質問を選んでください。</p>'
        + '</fieldset>';
    }).join('');

    elements.profileList.innerHTML = '<section class="profile-card" aria-labelledby="profile-title">'
      + '<div class="profile-card-head">'
      + '<span class="question-eyebrow">ABOUT YOU</span>'
      + '<h2 id="profile-title">あなたについて</h2>'
      + '<p>年齢は必須です。性別は任意で、回答しなくても送信できます。</p>'
      + '</div>'
      + fields
      + '</section>';
  }

  function renderQuestions() {
    var html = productQuestions.map(function (question, index) {
      var options = question.options.map(function (option) {
        var inputId = 'answer-' + question.id + '-' + option.value;
        var mutedStyle = option.muted
          ? ' data-muted="true" style="--choice-color:' + escapeHtml(option.color) + ';--choice-tint:' + escapeHtml(option.tint) + '"'
          : '';
        return '<div class="answer-option"' + mutedStyle + '>'
          + '<input type="radio" id="' + inputId + '" name="' + escapeHtml(question.id) + '" value="' + escapeHtml(option.value) + '" required>'
          + '<label for="' + inputId + '">'
          + '<span class="choice-indicator" aria-hidden="true"></span>'
          + '<span class="choice-label">' + escapeHtml(option.label) + '</span>'
          + '</label>'
          + '</div>';
      }).join('');

      return '<fieldset class="question-card" id="question-' + escapeHtml(question.id) + '" data-question="' + escapeHtml(question.id) + '" data-accent="' + escapeHtml(question.accent) + '" data-index="' + index + '">'
        + '<legend><span class="question-heading">'
        + '<span class="question-number" aria-hidden="true">' + escapeHtml(question.no) + '</span>'
        + '<span class="question-copy">'
        + '<span class="question-eyebrow">' + escapeHtml(question.eyebrow) + '</span>'
        + '<span class="question-title">' + escapeHtml(question.title) + '</span>'
        + '<span class="question-hint">' + escapeHtml(question.hint) + '</span>'
        + '</span>'
        + requiredTag(question)
        + '</span></legend>'
        + '<div class="answer-options" style="--option-count:' + question.options.length + '">' + options + '</div>'
        + '<p class="question-error" hidden>この質問を選んでください。</p>'
        + '</fieldset>';
    }).join('');

    elements.questionList.innerHTML = html;
  }

  function requiredTag(question) {
    return question.required === false
      ? '<span class="required-tag required-tag--optional">任意</span>'
      : '<span class="required-tag">必須</span>';
  }

  function bindEvents() {
    form.addEventListener('change', function (event) {
      if (!event.target.matches('input[type="radio"]')) return;
      var card = event.target.closest('[data-question]');
      if (card) {
        card.classList.remove('is-missing');
        var error = card.querySelector('.question-error');
        if (error) error.hidden = true;
      }
      elements.sendStatus.textContent = '';
      updateProgress();
    });

    elements.comment.addEventListener('input', function () {
      elements.commentCount.textContent = String(elements.comment.value.length);
      elements.sendStatus.textContent = '';
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var repeatRemaining = getRepeatRemainingMs();
      if (repeatRemaining) {
        updateRepeatNote();
        elements.sendStatus.textContent = 'このブラウザからの回答は送信済みです。'
          + formatRemaining(repeatRemaining) + '後にもう一度お試しください。';
        return;
      }
      if (!validateAnswers()) return;
      showConfirm();
    });

    elements.confirmList.addEventListener('click', function (event) {
      var button = event.target.closest('[data-edit]');
      if (!button) return;
      editAnswer(button.getAttribute('data-edit'));
    });

    elements.confirmBack.addEventListener('click', function () {
      showForm();
      scrollToTarget(document.getElementById('form-start'));
      var first = form.querySelector('input[type="radio"]');
      if (first) window.setTimeout(function () { first.focus({ preventScroll: true }); }, 320);
    });

    elements.confirmSend.addEventListener('click', sendAnswers);

    elements.restartButton.addEventListener('click', function () {
      resetSurvey();
    });

    document.addEventListener('click', function (event) {
      var link = event.target.closest('a[href="#form-start"]');
      if (!link) return;
      if (!elements.successView.hidden) {
        event.preventDefault();
        resetSurvey();
        return;
      }
      if (!elements.confirmView.hidden) {
        event.preventDefault();
        showForm();
        scrollToTarget(document.getElementById('form-start'));
      }
    });

    var header = document.querySelector('.survey-header');
    if (header) {
      var updateHeader = function () {
        header.classList.toggle('is-scrolled', window.scrollY > 8);
      };
      updateHeader();
      window.addEventListener('scroll', updateHeader, { passive: true });
    }
  }

  function validateAnswers() {
    var missing = [];
    requiredQuestions.forEach(function (question) {
      var card = document.querySelector('[data-question="' + question.id + '"]');
      var checked = form.querySelector('input[name="' + question.id + '"]:checked');
      if (!card) return;
      var error = card.querySelector('.question-error');
      if (!checked) {
        card.classList.add('is-missing');
        if (error) error.hidden = false;
        missing.push(card);
      } else {
        card.classList.remove('is-missing');
        if (error) error.hidden = true;
      }
    });

    if (missing.length) {
      elements.sendStatus.textContent = 'まだ' + missing.length + '問選んでいない必須の質問があります。回答してから確認へ進んでください。';
      scrollToTarget(missing[0]);
      var firstInput = missing[0].querySelector('input[type="radio"]');
      if (firstInput) window.setTimeout(function () { firstInput.focus({ preventScroll: true }); }, 340);
      return false;
    }

    elements.sendStatus.textContent = '';
    return true;
  }

  function collectAnswers() {
    var answers = {};
    questions.forEach(function (question) {
      var checked = form.querySelector('input[name="' + question.id + '"]:checked');
      answers[question.id] = checked ? checked.value : '';
    });
    return answers;
  }

  function updateProgress() {
    var answers = collectAnswers();
    var answered = requiredQuestions.filter(function (question) {
      return Boolean(answers[question.id]);
    }).length;
    var percent = total ? Math.round((answered / total) * 100) : 0;

    elements.progressCount.textContent = answered + ' / ' + total;
    elements.progressFill.style.width = percent + '%';
    elements.progressTrack.setAttribute('aria-valuenow', String(answered));
    elements.progress.classList.toggle('is-complete', answered === total);

    if (!answered) {
      elements.progressCaption.textContent = '必須の質問は' + total + '問です。性別は任意です。';
    } else if (answered < total) {
      elements.progressCaption.textContent = 'あと' + (total - answered) + '問です。性別は任意です。';
    } else {
      elements.progressCaption.textContent = '必須の質問はすべて回答しました。確認へ進めます。';
    }
  }

  function showConfirm() {
    renderConfirm();
    form.hidden = true;
    elements.successView.hidden = true;
    elements.confirmView.hidden = false;
    elements.confirmStatus.textContent = '';
    elements.confirmSend.disabled = false;
    elements.confirmBack.disabled = false;
    elements.progressCaption.textContent = '回答内容を確認してください。';
    document.title = '回答の確認｜クレープの感想アンケート';
    elements.confirmView.focus({ preventScroll: true });
    scrollToTarget(elements.confirmView);
    window.setTimeout(function () { elements.confirmView.focus({ preventScroll: true }); }, 320);
  }

  function renderConfirm() {
    var answers = collectAnswers();
    var html = questions.map(function (question) {
      var option = question.options.find(function (item) {
        return item.value === answers[question.id];
      });
      var answer = option ? option.label : (question.required === false ? '未回答（任意）' : '未回答');
      return '<div class="confirm-item">'
        + '<div class="confirm-item-main">'
        + '<span class="confirm-no" aria-hidden="true">' + escapeHtml(question.no) + '</span>'
        + '<div><p class="confirm-question">' + escapeHtml(question.title) + '</p>'
        + '<p class="confirm-answer' + (option ? '' : ' is-empty') + '">' + escapeHtml(answer) + '</p></div>'
        + '</div>'
        + '<button class="confirm-edit" type="button" data-edit="' + escapeHtml(question.id) + '" aria-label="' + escapeHtml(question.title) + 'の回答を変更">変更</button>'
        + '</div>';
    }).join('');

    var comment = elements.comment.value.trim();
    html += '<div class="confirm-item">'
      + '<div class="confirm-item-main">'
      + '<span class="confirm-no" aria-hidden="true">＋</span>'
      + '<div><p class="confirm-question">気づいたことや感想（任意）</p>'
      + '<p class="confirm-answer' + (comment ? '' : ' is-empty') + '">' + (comment ? escapeHtml(comment).replace(/\n/g, '<br>') : 'コメントなし') + '</p></div>'
      + '</div>'
      + '<button class="confirm-edit" type="button" data-edit="comment" aria-label="自由記述を変更">変更</button>'
      + '</div>';

    elements.confirmList.innerHTML = html;
  }

  function showForm() {
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    form.hidden = false;
    elements.confirmStatus.textContent = '';
    elements.sendStatus.textContent = '';
    updateProgress();
    document.title = originalTitle;
  }

  function editAnswer(id) {
    showForm();
    var target = id === 'comment' ? document.getElementById('comment-card') : document.getElementById('question-' + id);
    if (!target) return;
    target.classList.add('is-editing');
    window.setTimeout(function () { target.classList.remove('is-editing'); }, 1000);
    scrollToTarget(target);
    var focusTarget = id === 'comment'
      ? elements.comment
      : target.querySelector('input:checked') || target.querySelector('input');
    if (focusTarget) window.setTimeout(function () { focusTarget.focus({ preventScroll: true }); }, 340);
  }

  function sendAnswers() {
    if (sending) return;
    if (!useFirestore && !getEndpoint()) {
      elements.confirmStatus.textContent = '送信先が未設定です。管理者に連絡してください。';
      return;
    }

    var repeatRemaining = getRepeatRemainingMs();
    if (repeatRemaining) {
      updateRepeatNote();
      elements.confirmStatus.textContent = 'このブラウザからの回答は送信済みです。'
        + formatRemaining(repeatRemaining) + '後にもう一度お試しください。';
      return;
    }

    var answers = collectAnswers();
    var missing = requiredQuestions.filter(function (question) { return !answers[question.id]; });
    if (missing.length) {
      elements.confirmStatus.textContent = '未回答の必須質問があります。回答を修正してください。';
      return;
    }

    var payload = {};
    questions.forEach(function (question) {
      payload[question.id] = answers[question.id];
    });
    payload.comment = elements.comment.value.trim().slice(0, 300);
    payload.surveyVersion = String(config.surveyVersion || '2026-12-12').slice(0, 32);
    payload.pageUrl = String(window.location.href).slice(0, 500);
    payload.requestId = requestId;
    payload.website = '';

    setSending(true);
    elements.confirmStatus.textContent = '送信しています…';

    var send = useFirestore ? saveToFirestore(payload) : postToGas(payload);
    send.then(function () {
      rememberSuccess();
      showSuccess();
    }).catch(function (error) {
      elements.confirmStatus.textContent = error && error.message
        ? error.message
        : '送信できませんでした。通信環境を確認して、もう一度お試しください。';
    }).finally(function () {
      setSending(false);
    });
  }

  function setSending(isSending) {
    sending = isSending;
    elements.confirmSend.disabled = isSending;
    elements.confirmBack.disabled = isSending;
    elements.confirmView.setAttribute('aria-busy', String(isSending));
    elements.confirmSend.innerHTML = isSending
      ? '送信中…'
      : idleSendHtml;
  }

  function saveToFirestore(payload) {
    return new Promise(function (resolve, reject) {
      var db;
      try {
        db = firebaseClient.db();
      } catch (error) {
        reject(new Error('送信の準備ができていません。ページを再読み込みしてください。'));
        return;
      }

      // 画面に見えない項目が埋まっていたら、成功したように見せて保存しない
      if (String(payload.website || '') !== '') {
        resolve();
        return;
      }

      var answers = {};
      questions.forEach(function (question) {
        answers[question.id] = payload[question.id] || '';
      });

      var data = {
        answers: answers,
        comment: payload.comment,
        surveyVersion: payload.surveyVersion,
        pageUrl: payload.pageUrl,
        requestId: payload.requestId,
        createdAt: firebaseClient.serverTimestamp()
      };

      var finished = false;
      var timer = window.setTimeout(function () {
        if (finished) return;
        finished = true;
        reject(new Error('送信に時間がかかっています。通信環境を確認して、もう一度お試しください。'));
      }, 20000);

      // ドキュメントIDにrequestIdを使うことで、再送しても同じ回答が増えない
      db.collection('responses').doc(payload.requestId).set(data).then(function () {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        resolve();
      }).catch(function (error) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        reject(new Error(firestoreErrorMessage(error)));
      });
    });
  }

  function firestoreErrorMessage(error) {
    var code = error && error.code ? String(error.code) : '';
    if (code === 'permission-denied') {
      return '送信が許可されませんでした。時間をおいて、もう一度お試しください。';
    }
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      return '通信が不安定で送信できませんでした。通信環境を確認して、もう一度お試しください。';
    }
    if (code === 'resource-exhausted') {
      return '現在、回答を受け付けられません。時間をおいて、もう一度お試しください。';
    }
    return '送信できませんでした。通信環境を確認して、もう一度お試しください。';
  }

  function rememberSuccess() {
    if (!repeatLockMs) return;
    try {
      window.localStorage.setItem(repeatStorageKey, String(Date.now()));
    } catch (error) {
      // ブラウザの保存が使えなくても送信自体は完了している
    }
  }

  function getRepeatRemainingMs() {
    if (!repeatLockMs) return 0;
    try {
      var last = Number(window.localStorage.getItem(repeatStorageKey)) || 0;
      if (!last) return 0;
      var remaining = last + repeatLockMs - Date.now();
      return remaining > 0 ? remaining : 0;
    } catch (error) {
      return 0;
    }
  }

  function updateRepeatNote() {
    if (!elements.repeatNote) return;
    var remaining = getRepeatRemainingMs();
    if (!remaining) {
      elements.repeatNote.hidden = true;
      elements.repeatNote.textContent = '';
      elements.restartButton.disabled = false;
      elements.restartButton.textContent = 'もう一度回答する';
      elements.submitButton.disabled = false;
      return;
    }

    elements.repeatNote.hidden = false;
    elements.submitButton.disabled = true;
    elements.repeatNote.textContent = 'このブラウザからは、前回の回答から'
      + Math.ceil(repeatLockMs / 3600000) + '時間、再回答できません。'
      + formatRemaining(remaining) + '後にもう一度お試しください。';
    elements.restartButton.disabled = true;
    elements.restartButton.textContent = formatRemaining(remaining) + '後に再回答できます';
  }

  function formatRemaining(ms) {
    var minutes = Math.max(1, Math.ceil(ms / 60000));
    if (minutes < 60) return minutes + '分';
    var hours = Math.floor(minutes / 60);
    var rest = minutes % 60;
    if (hours < 24) return rest ? hours + '時間' + rest + '分' : hours + '時間';
    var days = Math.floor(hours / 24);
    var restHours = hours % 24;
    return restHours ? days + '日' + restHours + '時間' : days + '日';
  }

  function postToGas(payload) {
    return new Promise(function (resolve, reject) {
      var frame = elements.submitFrame;
      if (!frame) {
        reject(new Error('送信先の準備ができていません。ページを再読み込みしてください。'));
        return;
      }

      var transport = document.createElement('form');
      transport.method = 'POST';
      transport.action = getEndpoint();
      transport.target = frame.getAttribute('name') || 'survey-target';
      transport.acceptCharset = 'UTF-8';
      transport.style.display = 'none';

      Object.keys(payload).forEach(function (key) {
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = payload[key];
        transport.appendChild(input);
      });

      var finished = false;
      var timer = window.setTimeout(function () {
        finish(new Error('送信に時間がかかっています。通信環境を確認して、もう一度お試しください。'));
      }, 30000);

      function onMessage(event) {
        var data = event.data;
        if (!data || data.type !== 'konnyaku-survey') return;
        if (data.requestId && data.requestId !== payload.requestId) return;
        if (data.status === 'ok') {
          finish(null);
        } else {
          finish(new Error(data.message || '送信できませんでした。もう一度お試しください。'));
        }
      }

      function finish(error) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        if (transport.parentNode) transport.parentNode.removeChild(transport);
        if (error) reject(error);
        else resolve();
      }

      window.addEventListener('message', onMessage);
      document.body.appendChild(transport);
      try {
        transport.submit();
      } catch (error) {
        finish(error);
        return;
      }
      window.setTimeout(function () {
        if (transport.parentNode) transport.parentNode.removeChild(transport);
      }, 1500);
    });
  }

  function showSuccess() {
    form.hidden = true;
    elements.confirmView.hidden = true;
    elements.successView.hidden = false;
    elements.progressCount.textContent = '完了';
    elements.progressFill.style.width = '100%';
    elements.progress.classList.add('is-complete');
    elements.progressCaption.textContent = '回答を送信しました。ありがとうございました。';
    elements.progressTrack.setAttribute('aria-valuenow', String(total));
    document.title = 'ありがとうございました｜クレープの感想アンケート';
    requestId = createRequestId();
    updateRepeatNote();
    elements.successView.focus({ preventScroll: true });
    scrollToTarget(elements.successView);
    window.setTimeout(function () { elements.successView.focus({ preventScroll: true }); }, 320);
  }

  function resetSurvey() {
    form.reset();
    elements.commentCount.textContent = '0';
    elements.sendStatus.textContent = '';
    elements.confirmStatus.textContent = '';
    elements.confirmView.hidden = true;
    elements.successView.hidden = true;
    form.hidden = false;
    form.querySelectorAll('[data-question]').forEach(function (card) {
      card.classList.remove('is-missing', 'is-editing');
      var error = card.querySelector('.question-error');
      if (error) error.hidden = true;
    });
    requestId = createRequestId();
    updateRepeatNote();
    updateProgress();
    document.title = originalTitle;
    scrollToTarget(document.getElementById('form-start'));
    var first = form.querySelector('input[type="radio"]');
    if (first) window.setTimeout(function () { first.focus({ preventScroll: true }); }, 320);
  }

  function scrollToTarget(target) {
    if (!target) return;
    target.scrollIntoView({ behavior: motionBehavior(), block: 'start' });
  }

  function motionBehavior() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function createRequestId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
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
