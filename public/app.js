/*!
 * SKYCRED app — DOM wiring, state handling and the weather fetch.
 * Relies on window.SKYCREDCore (core.js). Requests go to the same-origin
 * /api/weather serverless proxy, so no API key ever reaches the browser.
 */
(function () {
  'use strict';

  var core = window.SKYCREDCore;
  var getMood = core.getMood;
  var formatTemp = core.formatTemp;
  var formatRegionCountry = core.formatRegionCountry;
  var formatLocalTime = core.formatLocalTime;
  var normalizeIconUrl = core.normalizeIconUrl;
  var formatHumidity = core.formatHumidity;
  var formatWind = core.formatWind;
  var formatUv = core.formatUv;
  var buildWeatherUrl = core.buildWeatherUrl;
  var POPULAR_CITIES = core.POPULAR_CITIES;

  var DEFAULT_CHIP = POPULAR_CITIES[0]; // Mumbai
  var COPY_RESET_MS = 1200;
  var NETWORK_ERROR_MESSAGE = 'Network error \u2014 could not reach the weather service.';

  function $(id) {
    return document.getElementById(id);
  }

  /* ------------------------------------------------------------------ */
  /* Element references                                                  */
  /* ------------------------------------------------------------------ */

  var searchForm = $('searchForm');
  var cityInput = $('cityInput');
  var chipsContainer = $('chips');
  var statusEl = $('status');

  var weatherCard = $('weatherCard');
  var cardCity = $('cardCity');
  var cardRegion = $('cardRegion');
  var cardLocalTime = $('cardLocalTime');
  var cardTemp = $('cardTemp');
  var cardIcon = $('cardIcon');
  var cardCondition = $('cardCondition');
  var cardFeels = $('cardFeels');
  var moodPill = $('moodPill');
  var moodEmoji = $('moodEmoji');
  var moodLabel = $('moodLabel');
  var moodAdvice = $('moodAdvice');
  var statHumidity = $('statHumidity');
  var statWind = $('statWind');
  var statUv = $('statUv');

  var jsonSection = $('jsonSection');
  var jsonFormatted = $('jsonFormatted');
  var jsonRaw = $('jsonRaw');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = {
    formatted: $('panel-formatted'),
    raw: $('panel-raw'),
  };
  var copyButtons = Array.prototype.slice.call(document.querySelectorAll('.copy-btn'));

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */

  var chipButtons = new Map();
  var copyTimers = new WeakMap();
  var latestRequestId = 0;
  var activeController = null;
  var activeChipLabel = null;

  /* ------------------------------------------------------------------ */
  /* Chips                                                               */
  /* ------------------------------------------------------------------ */

  function renderChips() {
    var fragment = document.createDocumentFragment();

    POPULAR_CITIES.forEach(function (entry) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.textContent = entry.label; // Label stays short ("Delhi").
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', function () {
        cityInput.value = entry.label;
        setActiveChip(entry.label);
        fetchWeather(entry.query); // Country-qualified ("New Delhi, India").
      });
      chipButtons.set(entry.label, button);
      fragment.appendChild(button);
    });

    chipsContainer.appendChild(fragment);
  }

  function setActiveChip(label) {
    activeChipLabel = label || null;

    chipButtons.forEach(function (button, name) {
      var isActive = name === activeChipLabel;
      button.classList.toggle('active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
  }

  function findChip(label) {
    for (var i = 0; i < POPULAR_CITIES.length; i += 1) {
      if (POPULAR_CITIES[i].label === label) return POPULAR_CITIES[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Status area (loading / error)                                       */
  /* ------------------------------------------------------------------ */

  function showLoading(city) {
    statusEl.hidden = false;
    statusEl.dataset.state = 'loading';
    statusEl.replaceChildren();

    var spinner = document.createElement('span');
    spinner.className = 'spinner';
    spinner.setAttribute('aria-hidden', 'true');

    var text = document.createElement('span');
    text.textContent = 'Fetching weather for ' + city + '\u2026';

    statusEl.append(spinner, text);
  }

  function showError(message) {
    statusEl.hidden = false;
    statusEl.dataset.state = 'error';
    statusEl.replaceChildren();

    var text = document.createElement('span');
    text.textContent = message;
    statusEl.append(text);
  }

  function clearStatus() {
    statusEl.hidden = true;
    delete statusEl.dataset.state;
    statusEl.replaceChildren();
  }

  /* ------------------------------------------------------------------ */
  /* JSON tabs                                                           */
  /* ------------------------------------------------------------------ */

  function activateTab(name, options) {
    if (!panels[name]) return;
    var shouldFocus = Boolean(options && options.focus);

    tabs.forEach(function (tab) {
      var selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && shouldFocus) tab.focus();
    });

    Object.keys(panels).forEach(function (key) {
      panels[key].hidden = key !== name;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Clipboard                                                           */
  /* ------------------------------------------------------------------ */

  function copyText(text) {
    if (
      window.isSecureContext &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '0';
    helper.style.left = '-9999px';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    helper.setSelectionRange(0, helper.value.length);

    var copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    helper.remove();
    return copied;
  }

  function handleCopy(button) {
    var source = button.dataset.copy === 'raw' ? jsonRaw : jsonFormatted;

    copyText(source.textContent || '').then(function (copied) {
      if (!copied) return;

      var existingTimer = copyTimers.get(button);
      if (existingTimer) clearTimeout(existingTimer);

      button.textContent = 'Copied!';
      button.classList.add('is-copied');

      var timer = setTimeout(function () {
        button.textContent = 'Copy';
        button.classList.remove('is-copied');
        copyTimers.delete(button);
      }, COPY_RESET_MS);
      copyTimers.set(button, timer);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function renderWeather(data) {
    var location = data.location && typeof data.location === 'object' ? data.location : {};
    var current = data.current && typeof data.current === 'object' ? data.current : {};
    var condition = current.condition && typeof current.condition === 'object' ? current.condition : {};

    cardCity.textContent = location.name || '\u2014';

    var regionCountry = formatRegionCountry(location.region, location.country);
    cardRegion.textContent = regionCountry;
    cardRegion.hidden = regionCountry === '';

    cardLocalTime.textContent = formatLocalTime(location.localtime);
    cardTemp.textContent = formatTemp(current.temp_c);
    cardCondition.textContent = condition.text || '\u2014';
    cardFeels.textContent = 'Feels like ' + formatTemp(current.feelslike_c);

    var iconUrl = normalizeIconUrl(condition.icon);
    if (iconUrl) {
      if (cardIcon.getAttribute('src') !== iconUrl) {
        cardIcon.style.visibility = 'visible';
        cardIcon.src = iconUrl;
      }
      cardIcon.alt = condition.text ? condition.text + ' icon' : 'Weather condition icon';
      cardIcon.hidden = false;
    } else {
      cardIcon.hidden = true;
      cardIcon.removeAttribute('src');
      cardIcon.alt = '';
    }

    var mood = getMood(current.temp_c, current.humidity, current.wind_kph);
    moodPill.dataset.mood = mood.key;
    moodEmoji.textContent = mood.emoji;
    moodLabel.textContent = mood.label;
    moodAdvice.textContent = mood.advice;

    statHumidity.textContent = formatHumidity(current.humidity);
    statWind.textContent = formatWind(current.wind_kph);
    statUv.textContent = formatUv(current.uv);

    jsonFormatted.textContent = JSON.stringify(data, null, 2);
    jsonRaw.textContent = JSON.stringify(data);

    activateTab('formatted');
    weatherCard.hidden = false;
    jsonSection.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* Fetching                                                            */
  /* ------------------------------------------------------------------ */

  function fetchWeather(rawCity) {
    var city = String(rawCity == null ? '' : rawCity).trim();
    if (!city) return Promise.resolve();

    var requestId = ++latestRequestId;
    if (activeController) activeController.abort();
    var controller = new AbortController();
    activeController = controller;

    // Every new fetch first hides the card and JSON.
    weatherCard.hidden = true;
    jsonSection.hidden = true;

    showLoading(city);

    // Same-origin serverless proxy: it adds WEATHERAPI_KEY server-side.
    return fetch(buildWeatherUrl(city), { method: 'GET', signal: controller.signal })
      .then(function (response) {
        if (requestId !== latestRequestId) return null;
        return response
          .json()
          .then(
            function (data) {
              return { response: response, data: data, parsed: true };
            },
            function () {
              return { response: response, data: null, parsed: false };
            }
          );
      })
      .then(function (result) {
        if (!result || requestId !== latestRequestId) return;

        var response = result.response;
        var data = result.data;

        if (!result.parsed || data === null || typeof data !== 'object') {
          if (!response.ok) {
            showError('Weather service returned an error (HTTP ' + response.status + ').');
          } else {
            showError('Unexpected response from the weather service.');
          }
          return;
        }

        if (!response.ok || data.error) {
          var apiMessage =
            data.error && typeof data.error.message === 'string' ? data.error.message.trim() : '';
          showError(
            apiMessage || 'Weather service returned an error (HTTP ' + response.status + ').'
          );
          return;
        }

        clearStatus();
        renderWeather(data);
      })
      .catch(function (error) {
        if (!error || error.name === 'AbortError') return;
        if (requestId !== latestRequestId) return;
        showError(NETWORK_ERROR_MESSAGE);
      });
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  searchForm.addEventListener('submit', function (event) {
    event.preventDefault();

    var query = cityInput.value.trim();
    if (!query) return; // Empty search does nothing — no error shown.

    // Pressing Enter on an untouched chip selection keeps that chip's
    // country-qualified query instead of sending the bare label.
    var activeEntry = activeChipLabel ? findChip(activeChipLabel) : null;
    if (activeEntry && activeEntry.label === query) {
      fetchWeather(activeEntry.query);
      return;
    }

    setActiveChip(null); // A typed search clears any active chip.
    fetchWeather(query);
  });

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      activateTab(tab.dataset.tab);
    });

    tab.addEventListener('keydown', function (event) {
      var nextIndex = null;

      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;

      if (nextIndex === null) return;

      event.preventDefault();
      activateTab(tabs[nextIndex].dataset.tab, { focus: true });
    });
  });

  copyButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      handleCopy(button);
    });
  });

  cardIcon.addEventListener('error', function () {
    cardIcon.style.visibility = 'hidden';
  });

  cardIcon.addEventListener('load', function () {
    cardIcon.style.visibility = 'visible';
  });

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  renderChips();
  setActiveChip(DEFAULT_CHIP.label);
  fetchWeather(DEFAULT_CHIP.query); // Mumbai, India
})();
