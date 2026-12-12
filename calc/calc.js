(function () {
  'use strict';

  var SERVING_BATTER_G = 90;
  var LIQUID_RATIO = 0.05;
  var POWDER_G = 8;
  var WATER_G = 120;
  var LIQUID_TOTAL_G = POWDER_G + WATER_G;
  var LIQUID_PER_SERVING = SERVING_BATTER_G * LIQUID_RATIO;
  var POWDER_PER_SERVING = LIQUID_PER_SERVING * POWDER_G / LIQUID_TOTAL_G;
  var WATER_PER_SERVING = LIQUID_PER_SERVING * WATER_G / LIQUID_TOTAL_G;
  var MIN_SERVINGS = 1;
  var MAX_SERVINGS = 99;

  function $(id) {
    return document.getElementById(id);
  }

  var els = {
    servings: $('servings'),
    minus: $('minus'),
    plus: $('plus'),
    presets: Array.prototype.slice.call(document.querySelectorAll('[data-servings]')),
    scaleInputs: Array.prototype.slice.call(document.querySelectorAll('input[name="scale"]')),
    powderExact: $('powder-exact'),
    waterExact: $('water-exact'),
    liquidExact: $('liquid-exact'),
    powderPractical: $('powder-practical'),
    waterPractical: $('water-practical'),
    liquidPractical: $('liquid-practical'),
    servingsPractical: $('servings-practical'),
    practicalScale: $('practical-scale'),
    practicalNote: $('practical-note'),
    warning: $('warning'),
    warningText: $('warning-text'),
    recommendButton: $('recommend-button'),
    srSummary: $('sr-summary')
  };

  var servings = 6;
  var scale = 1;

  function clampServings(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) return MIN_SERVINGS;
    return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n));
  }

  function formatNumber(value, decimals) {
    return value.toLocaleString('ja-JP', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatCompact(value) {
    var rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function roundTo(value, increment) {
    return Math.round((value + Number.EPSILON) / increment) * increment;
  }

  function getScale() {
    var checked = els.scaleInputs.filter(function (input) {
      return input.checked;
    })[0];
    return checked ? Number(checked.value) : 1;
  }

  function calculate() {
    var exactPowder = servings * POWDER_PER_SERVING;
    var exactWater = servings * WATER_PER_SERVING;
    var exactLiquid = servings * LIQUID_PER_SERVING;
    var increment = scale;
    var practicalPowder = Math.max(increment, roundTo(exactPowder, increment));
    var practicalWater = practicalPowder * (WATER_G / POWDER_G);
    var practicalLiquid = practicalPowder * (LIQUID_TOTAL_G / POWDER_G);
    var practicalServings = practicalLiquid / LIQUID_PER_SERVING;

    return {
      exactPowder: exactPowder,
      exactWater: exactWater,
      exactLiquid: exactLiquid,
      practicalPowder: practicalPowder,
      practicalWater: practicalWater,
      practicalLiquid: practicalLiquid,
      practicalServings: practicalServings
    };
  }

  function render() {
    var data = calculate();
    var practicalScaleLabel = scale === 1 ? '1gはかり' : '0.1gはかり';

    els.powderExact.textContent = formatNumber(data.exactPowder, 2);
    els.waterExact.textContent = formatNumber(data.exactWater, 2);
    els.liquidExact.textContent = formatNumber(data.exactLiquid, 1);
    els.powderPractical.textContent = formatCompact(data.practicalPowder);
    els.waterPractical.textContent = formatCompact(data.practicalWater);
    els.liquidPractical.textContent = formatCompact(data.practicalLiquid);
    els.servingsPractical.textContent = formatCompact(data.practicalServings);
    els.practicalScale.textContent = practicalScaleLabel;

    els.presets.forEach(function (button) {
      var isCurrent = Number(button.dataset.servings) === servings;
      button.classList.toggle('is-active', isCurrent);
      button.setAttribute('aria-pressed', String(isCurrent));
    });

    els.minus.disabled = servings <= MIN_SERVINGS;
    els.plus.disabled = servings >= MAX_SERVINGS;

    var tolerance = Math.max(0.1, servings * 0.05);
    var difference = data.practicalServings - servings;
    var note;

    if (scale === 1 && data.exactPowder < 1) {
      note = '1gはかりで作れる最小量です。';
    } else if (difference < -tolerance) {
      note = 'はかりに合わせると、目標より少なめ（約' + formatCompact(data.practicalServings) + '人分）になります。';
      if (scale === 1) {
        note += ' 0.1gはかりを使うと近くなります。';
      }
    } else if (difference > tolerance) {
      note = 'はかりに合わせると、目標より多め（約' + formatCompact(data.practicalServings) + '人分）になります。';
    } else {
      note = '目標の人数分に近い量です。';
    }
    els.practicalNote.textContent = note;

    if (scale === 1 && data.exactPowder < 1) {
      var recommended = Math.ceil((1 / POWDER_PER_SERVING) - 1e-9);
      els.warning.hidden = false;
      els.warningText.textContent = servings + '人分のこんにゃく粉は' + formatNumber(data.exactPowder, 2) + 'gです。1gはかりでは測れないため、' + recommended + '人分以上にするか、0.1gはかりを使ってください。';
      els.recommendButton.textContent = recommended + '人分に変更';
      els.recommendButton.dataset.recommended = String(recommended);
    } else {
      els.warning.hidden = true;
    }

    els.srSummary.textContent = servings + '人分のこんにゃく液は' + formatNumber(data.exactLiquid, 1) + 'gで、こんにゃく粉は' + formatNumber(data.exactPowder, 2) + 'g、お湯は' + formatNumber(data.exactWater, 2) + 'gです。' + practicalScaleLabel + 'の場合、こんにゃく粉' + formatCompact(data.practicalPowder) + 'g、お湯' + formatCompact(data.practicalWater) + 'gで、約' + formatCompact(data.practicalServings) + '人分のこんにゃく液ができます。';
  }

  function setServings(value, updateInput) {
    servings = clampServings(value);
    if (updateInput !== false) {
      els.servings.value = String(servings);
    }
    render();
  }

  els.minus.addEventListener('click', function () {
    setServings(servings - 1);
  });

  els.plus.addEventListener('click', function () {
    setServings(servings + 1);
  });

  els.servings.addEventListener('input', function () {
    var value = Number(els.servings.value);
    if (isFinite(value) && value >= MIN_SERVINGS && value <= MAX_SERVINGS) {
      servings = Math.round(value);
      render();
    }
  });

  els.servings.addEventListener('blur', function () {
    setServings(els.servings.value);
  });

  els.servings.addEventListener('change', function () {
    setServings(els.servings.value);
  });

  els.presets.forEach(function (button) {
    button.addEventListener('click', function () {
      setServings(button.dataset.servings);
    });
  });

  els.recommendButton.addEventListener('click', function () {
    setServings(els.recommendButton.dataset.recommended);
  });

  els.scaleInputs.forEach(function (input) {
    input.addEventListener('change', function () {
      scale = getScale();
      render();
    });
  });

  scale = getScale();
  setServings(servings);
})();
