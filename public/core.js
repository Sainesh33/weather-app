/*!
 * SKYCRED core — pure weather helpers shared by the app and the tests.
 * No DOM, no network: safe to load in the browser or in Node.
 */
(function (root, factory) {
  'use strict';

  var api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  root.SKYCREDCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Popular-city chips. `label` is what the chip (and the search box) shows;
   * `query` is the country-qualified text sent to /api/weather, so ambiguous
   * names resolve to the intended place (e.g. Delhi -> New Delhi, India
   * instead of Delhi, Ontario, Canada).
   */
  var POPULAR_CITIES = Object.freeze([
    Object.freeze({ label: 'Mumbai', query: 'Mumbai, India' }),
    Object.freeze({ label: 'Delhi', query: 'New Delhi, India' }),
    Object.freeze({ label: 'Bengaluru', query: 'Bengaluru, India' }),
    Object.freeze({ label: 'Hyderabad', query: 'Hyderabad, India' }),
    Object.freeze({ label: 'Chennai', query: 'Chennai, India' }),
    Object.freeze({ label: 'Kolkata', query: 'Kolkata, India' }),
    Object.freeze({ label: 'Pune', query: 'Pune, India' }),
    Object.freeze({ label: 'Ahmedabad', query: 'Ahmedabad, India' }),
    Object.freeze({ label: 'New York', query: 'New York, USA' }),
    Object.freeze({ label: 'London', query: 'London, UK' }),
  ]);

  /**
   * Weather mood rules, in priority order (first match wins).
   * `key` is used for styling, the rest is shown in the mood pill.
   */
  var MOODS = Object.freeze({
    scorching: Object.freeze({
      key: 'scorching',
      emoji: '\uD83D\uDD25',
      label: 'Scorching Mode',
      advice: 'Blazing hot \u2014 hydrate and stay indoors.',
    }),
    freeze: Object.freeze({
      key: 'freeze',
      emoji: '\uD83E\uDD76',
      label: 'Freeze Frame',
      advice: 'Bone-chilling cold \u2014 bundle up tight.',
    }),
    blissful: Object.freeze({
      key: 'blissful',
      emoji: '\uD83D\uDE0E',
      label: 'Blissful & Breezy',
      advice: 'Textbook perfect weather \u2014 go outside.',
    }),
    sticky: Object.freeze({
      key: 'sticky',
      emoji: '\uD83D\uDCA6',
      label: 'Sticky Situation',
      advice: 'Heavy, humid air \u2014 expect some sweat.',
    }),
    windy: Object.freeze({
      key: 'windy',
      emoji: '\uD83C\uDF2A\uFE0F',
      label: 'Wild & Windy',
      advice: 'Strong gusts \u2014 hold onto your hat.',
    }),
    warm: Object.freeze({
      key: 'warm',
      emoji: '\u2600\uFE0F',
      label: 'Warm & Sunny',
      advice: 'Pleasant warmth, light layers work.',
    }),
    cool: Object.freeze({
      key: 'cool',
      emoji: '\uD83E\uDDE5',
      label: 'Cool & Crisp',
      advice: 'A light jacket will serve you well.',
    }),
    mild: Object.freeze({
      key: 'mild',
      emoji: '\uD83D\uDE42',
      label: 'Mild Mood',
      advice: 'Nothing extreme \u2014 a balanced day ahead.',
    }),
  });

  /**
   * Pick the weather mood from the raw (unrounded) API values.
   * Rules are checked top to bottom; the first match wins.
   *
   * @param {number} tempC     Unrounded temperature in °C (current.temp_c)
   * @param {number} humidity  Relative humidity in % (current.humidity)
   * @param {number} windKph   Wind speed in kph (current.wind_kph)
   * @returns {{ key: string, emoji: string, label: string, advice: string }}
   */
  function getMood(tempC, humidity, windKph) {
    if (tempC >= 36) return MOODS.scorching;
    if (tempC <= 8) return MOODS.freeze;
    if (tempC >= 20 && tempC <= 28 && humidity < 60 && windKph < 15) return MOODS.blissful;
    if (humidity >= 80) return MOODS.sticky;
    if (windKph >= 30) return MOODS.windy;
    if (tempC > 28) return MOODS.warm;
    if (tempC < 20) return MOODS.cool;
    return MOODS.mild;
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  /**
   * Build the same-origin URL for the /api/weather serverless proxy.
   * The city is trimmed and percent-encoded (spaces become %20).
   * No API key is ever included in frontend URLs.
   */
  function buildWeatherUrl(city) {
    var query = encodeURIComponent(String(city == null ? '' : city).trim());
    return '/api/weather?q=' + query;
  }

  /** Round a Celsius value to a whole number and append °C. */
  function formatTemp(value) {
    if (!isFiniteNumber(value)) return '\u2014';
    return Math.round(value) + '\u00B0C';
  }

  /** "region, country" with blank or missing parts skipped. */
  function formatRegionCountry(region, country) {
    return [region, country]
      .filter(function (part) {
        return typeof part === 'string';
      })
      .map(function (part) {
        return part.trim();
      })
      .filter(Boolean)
      .join(', ');
  }

  /**
   * Normalise WeatherAPI's `location.localtime` to "YYYY-MM-DD HH:mm".
   * The API already returns local time in the city's own timezone.
   */
  function formatLocalTime(localtime) {
    if (typeof localtime !== 'string') return '\u2014';
    var trimmed = localtime.trim();
    var match = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
    if (match) return match[1] + ' ' + match[2];
    return trimmed || '\u2014';
  }

  /** WeatherAPI icons are protocol-relative ("//cdn...") — force HTTPS. */
  function normalizeIconUrl(icon) {
    if (typeof icon !== 'string') return '';
    var trimmed = icon.trim();
    if (!trimmed) return '';
    if (trimmed.indexOf('//') === 0) return 'https:' + trimmed;
    if (trimmed.indexOf('http://') === 0) return 'https://' + trimmed.slice('http://'.length);
    return trimmed;
  }

  /** Humidity as "NN%". */
  function formatHumidity(value) {
    if (!isFiniteNumber(value)) return '\u2014';
    return value + '%';
  }

  /** Wind speed in kph, deliberately unrounded. */
  function formatWind(value) {
    if (!isFiniteNumber(value)) return '\u2014';
    return value + ' kph';
  }

  /** UV index exactly as the API returned it. */
  function formatUv(value) {
    if (!isFiniteNumber(value)) return '\u2014';
    return String(value);
  }

  return Object.freeze({
    POPULAR_CITIES: POPULAR_CITIES,
    MOODS: MOODS,
    getMood: getMood,
    buildWeatherUrl: buildWeatherUrl,
    formatTemp: formatTemp,
    formatRegionCountry: formatRegionCountry,
    formatLocalTime: formatLocalTime,
    normalizeIconUrl: normalizeIconUrl,
    formatHumidity: formatHumidity,
    formatWind: formatWind,
    formatUv: formatUv,
  });
});
