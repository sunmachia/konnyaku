(function () {
  'use strict';

  var config = window.KONNYAKU_SURVEY_CONFIG || {};
  var meta = window.KONNYAKU_SURVEY || {};
  var questions = Array.isArray(meta.questions) ? meta.questions : [];
  var form = document.getElementById('survey-form');
  if (!form || !questions.length) return;

  var elements = {
    questionList: document.getElementById('question-list'),
    sideSteps: document.getElementById('side-steps'),
    sideCard: document.getElementById('side-card'),
    progressRing: document.getElementById('progress-ring'),
    progressCount: document.getElementById('progress-count'),
    progressTotal: document.getElementById('progress-total'),
    progressCaption: document.getElementById('progress-caption'),
    mobileTrack: document.getElementById('mobile-progress-track'),
    mobileFill: document.getElementById('mobile-progress-fill'),
    mobileCount: document.getElementById('mobile-progress-count'),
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
    submitFrame: document.getElementById('survey-target')
  };

  var total = questions.length;
  var requestId = createRequestId();
  var sending = false;
  var originalTitle = document.title;
  var idleSendHtml = elements.confirmSend.innerHTML;

  elements.progressTotal.textContent = String(total);
  elements.mobileTrack.setAttribute('aria-valuemax', String(total));
  elements.mobileCount.textContent = '0 / ' + total;

  renderQuestions();
  renderSideSteps();
  bindEvents();
  updateProgress();

  if (!getEndpoint()) {
    elements.previewNote.hidden = false;
  }

  function getEndpoint() {
    return String(config.gasEndpoint || '').trim();
  }

  function renderQuestions() {
    var html = questions.map(function (question, index) {
      var options = question.options.map(function (option) {
        var inputId = 'answer-' + question.id + '-' + option.value;
        return '<div class="answer-option">'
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
        + '<span class="required-tag">必須</span>'
        + '</span></legend>'
        + '<div class="answer-options" style="--option-count:' + question.options.length + '">' + options + '</div>'
        + '<p class="question-error" hidden>この質問を選んでください。</p>'
        + '</fieldset>';
    }).join('');

    elements.questionList.innerHTML = html;
  }

  function renderSideSteps() {
    elements.sideSteps.innerHTML = questions.map(function (question) {
      return '<li><button class="side-step" type="button" data-target="question-' + escapeHtml(question.id) + '">'
        + '<span class="side-step-number" aria-hidden="true">' + escapeHtml(question.no) + '</span>'
        + '<span>' + escapeHtml(question.navLabel || question.title) + '</span>'
        + '</button></li>';
    }).join('');
  }

  function bindEvents() {
    form.addEventListener('change', function (event) {
      if (!event.target.matches('input[type="radio"]')) return;
      var card = event.target.closest('.question-card');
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

    elements.sideSteps.addEventListener('click', function (event) {
      var button = event.target.closest('[data-target]');
      if (!button) return;
      if (!elements.successView.hidden) return;
      if (!elements.confirmView.hidden) showForm();
      var target = document.getElementById(button.getAttribute('data-target'));
      scrollToTarget(target);
      var input = target ? target.querySelector('input:checked') || target.querySelector('input') : null;
      if (input) window.setTimeout(function () { input.focus({ preventScroll: true }); }, 340);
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
    questions.forEach(function (question) {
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
      elements.sendStatus.textContent = 'まだ' + missing.length + '問選んでいない質問があります。回答してから確認へ進んでください。';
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
    var answered = questions.filter(function (question) {
      return Boolean(answers[question.id]);
    }).length;
    var percent = total ? Math.round((answered / total) * 100) : 0;

    elements.progressCount.textContent = String(answered);
    elements.progressRing.style.setProperty('--progress', String(percent));
    elements.mobileFill.style.width = percent + '%';
    elements.mobileTrack.setAttribute('aria-valuenow', String(answered));
    elements.mobileCount.textContent = answered + ' / ' + total;
    elements.sideCard.classList.toggle('is-complete', answered === total);

    if (!answered) {
      elements.progressCaption.textContent = total + 'つの質問に答えてください。';
    } else if (answered < total) {
      elements.progressCaption.textContent = 'あと' + (total - answered) + '問です。';
    } else {
      elements.progressCaption.textContent = 'すべて回答しました。確認へ進めます。';
    }

    elements.sideSteps.querySelectorAll('.side-step').forEach(function (step, index) {
      step.classList.toggle('is-answered', Boolean(answers[questions[index].id]));
    });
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
      return '<div class="confirm-item">'
        + '<div class="confirm-item-main">'
        + '<span class="confirm-no" aria-hidden="true">' + escapeHtml(question.no) + '</span>'
        + '<div><p class="confirm-question">' + escapeHtml(question.title) + '</p>'
        + '<p class="confirm-answer">' + escapeHtml(option ? option.label : '未回答') + '</p></div>'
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
    if (!getEndpoint()) {
      elements.confirmStatus.textContent = '送信先が未設定です。管理者に連絡してください。';
      return;
    }

    var answers = collectAnswers();
    var missing = questions.filter(function (question) { return !answers[question.id]; });
    if (missing.length) {
      elements.confirmStatus.textContent = '未回答の質問があります。回答を修正してください。';
      return;
    }

    var payload = {};
    questions.forEach(function (question) {
      payload[question.id] = answers[question.id];
    });
    payload.comment = elements.comment.value.trim();
    payload.surveyVersion = String(config.surveyVersion || '2026-11-24');
    payload.pageUrl = window.location.href;
    payload.requestId = requestId;
    payload.website = '';

    setSending(true);
    elements.confirmStatus.textContent = '送信しています…';

    postToGas(payload).then(function () {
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
    elements.progressCount.textContent = String(total);
    elements.progressRing.style.setProperty('--progress', '100');
    elements.progressCaption.textContent = '回答を送信しました。ありがとうございました。';
    elements.mobileFill.style.width = '100%';
    elements.mobileCount.textContent = '送信完了';
    elements.mobileTrack.setAttribute('aria-valuenow', String(total));
    document.title = 'ありがとうございました｜クレープの感想アンケート';
    requestId = createRequestId();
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
    form.querySelectorAll('.question-card').forEach(function (card) {
      card.classList.remove('is-missing', 'is-editing');
      var error = card.querySelector('.question-error');
      if (error) error.hidden = true;
    });
    requestId = createRequestId();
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
