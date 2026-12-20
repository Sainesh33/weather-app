'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../public/core.js');

test('mood rules — priority order and boundaries', () => {
  const cases = [
    // Rule 1: temp >= 36 wins over everything else
    { args: [36, 95, 50], mood: 'scorching' },
    { args: [36, 20, 5], mood: 'scorching' },
    { args: [44.5, 10, 0], mood: 'scorching' },
    // Just below 36 with mild humidity/wind → Warm & Sunny
    { args: [35.99, 50, 10], mood: 'warm' },

    // Rule 2: temp <= 8 wins over humidity/wind rules
    { args: [8, 95, 50], mood: 'freeze' },
    { args: [-4.2, 30, 5], mood: 'freeze' },
    { args: [8.01, 85, 10], mood: 'sticky' },

    // Rule 3: 20–28°C (inclusive) AND humidity < 60 AND wind < 15
    { args: [20, 59.9, 14.9], mood: 'blissful' },
    { args: [24, 40, 5], mood: 'blissful' },
    { args: [28, 59, 14.99], mood: 'blissful' },
    // Fails one condition at a time → falls through to Mild
    { args: [20, 60, 10], mood: 'mild' },
    { args: [24, 59, 15], mood: 'mild' },
    { args: [19.9, 40, 5], mood: 'cool' },
    { args: [28.1, 40, 5], mood: 'warm' },

    // Rule 4: humidity >= 80 (after blissful, before wind/warm/cool)
    { args: [24, 80, 5], mood: 'sticky' },
    { args: [24, 80, 30], mood: 'sticky' }, // beats windy
    { args: [32, 80, 10], mood: 'sticky' }, // beats warm
    { args: [15, 85, 10], mood: 'sticky' }, // beats cool
    { args: [8.5, 80, 10], mood: 'sticky' },

    // Rule 5: wind >= 30 (after sticky, before warm/cool)
    { args: [25, 50, 30], mood: 'windy' },
    { args: [25, 79.9, 30], mood: 'windy' },
    { args: [32, 50, 30], mood: 'windy' }, // beats warm
    { args: [15, 50, 30], mood: 'windy' }, // beats cool
    { args: [5, 50, 30], mood: 'freeze' }, // freeze still wins

    // Rule 6: temp > 28
    { args: [28.01, 50, 10], mood: 'warm' },
    { args: [33, 70, 20], mood: 'warm' },

    // Rule 7: temp < 20
    { args: [19.99, 59, 14.9], mood: 'cool' },
    { args: [9, 40, 5], mood: 'cool' },

    // Rule 8: everything else
    { args: [25, 60, 10], mood: 'mild' },
    { args: [25, 59, 15], mood: 'mild' },
    { args: [20, 70, 20], mood: 'mild' },
    { args: [28, 79, 29], mood: 'mild' },
  ];

  for (const { args, mood } of cases) {
    assert.equal(core.getMood(...args).key, mood, `getMood(${args.join(', ')})`);
  }
});

test('mood copy matches the specification exactly', () => {
  assert.deepEqual({ ...core.MOODS.scorching }, {
    key: 'scorching',
    emoji: '🔥',
    label: 'Scorching Mode',
    advice: 'Blazing hot — hydrate and stay indoors.',
  });
  assert.deepEqual({ ...core.MOODS.freeze }, {
    key: 'freeze',
    emoji: '🥶',
    label: 'Freeze Frame',
    advice: 'Bone-chilling cold — bundle up tight.',
  });
  assert.deepEqual({ ...core.MOODS.blissful }, {
    key: 'blissful',
    emoji: '😎',
    label: 'Blissful & Breezy',
    advice: 'Textbook perfect weather — go outside.',
  });
  assert.deepEqual({ ...core.MOODS.sticky }, {
    key: 'sticky',
    emoji: '💦',
    label: 'Sticky Situation',
    advice: 'Heavy, humid air — expect some sweat.',
  });
  assert.deepEqual({ ...core.MOODS.windy }, {
    key: 'windy',
    emoji: '🌪️',
    label: 'Wild & Windy',
    advice: 'Strong gusts — hold onto your hat.',
  });
  assert.deepEqual({ ...core.MOODS.warm }, {
    key: 'warm',
    emoji: '☀️',
    label: 'Warm & Sunny',
    advice: 'Pleasant warmth, light layers work.',
  });
  assert.deepEqual({ ...core.MOODS.cool }, {
    key: 'cool',
    emoji: '🧥',
    label: 'Cool & Crisp',
    advice: 'A light jacket will serve you well.',
  });
  assert.deepEqual({ ...core.MOODS.mild }, {
    key: 'mild',
    emoji: '🙂',
    label: 'Mild Mood',
    advice: 'Nothing extreme — a balanced day ahead.',
  });
});

test('getMood returns the shared frozen mood objects', () => {
  assert.equal(core.getMood(40, 50, 10), core.MOODS.scorching);
  assert.ok(Object.isFrozen(core.MOODS.mild));
});

test('popular city chips keep short labels and send country-qualified queries', () => {
  assert.deepEqual(
    core.POPULAR_CITIES.map((entry) => ({ ...entry })),
    [
      { label: 'Mumbai', query: 'Mumbai, India' },
      { label: 'Delhi', query: 'New Delhi, India' },
      { label: 'Bengaluru', query: 'Bengaluru, India' },
      { label: 'Hyderabad', query: 'Hyderabad, India' },
      { label: 'Chennai', query: 'Chennai, India' },
      { label: 'Kolkata', query: 'Kolkata, India' },
      { label: 'Pune', query: 'Pune, India' },
      { label: 'Ahmedabad', query: 'Ahmedabad, India' },
      { label: 'New York', query: 'New York, USA' },
      { label: 'London', query: 'London, UK' },
    ]
  );
  assert.ok(Object.isFrozen(core.POPULAR_CITIES));
});

test('all eight Indian chips are qualified with ", India"', () => {
  const indianLabels = [
    'Mumbai',
    'Delhi',
    'Bengaluru',
    'Hyderabad',
    'Chennai',
    'Kolkata',
    'Pune',
    'Ahmedabad',
  ];
  const indianChips = core.POPULAR_CITIES.filter((entry) => indianLabels.includes(entry.label));

  assert.equal(indianChips.length, 8);
  for (const entry of indianChips) {
    assert.match(entry.query, /, India$/, `${entry.label} chip should be country-qualified`);
  }
  assert.equal(core.POPULAR_CITIES.find((entry) => entry.label === 'Delhi').query, 'New Delhi, India');
  assert.equal(core.POPULAR_CITIES.find((entry) => entry.label === 'New York').query, 'New York, USA');
  assert.equal(core.POPULAR_CITIES.find((entry) => entry.label === 'London').query, 'London, UK');
});

test('buildWeatherUrl targets the same-origin /api/weather proxy with only q', () => {
  assert.equal(core.buildWeatherUrl('Mumbai, India'), '/api/weather?q=Mumbai%2C%20India');
  assert.equal(core.buildWeatherUrl('New Delhi, India'), '/api/weather?q=New%20Delhi%2C%20India');
  assert.equal(core.buildWeatherUrl('New York, USA'), '/api/weather?q=New%20York%2C%20USA');
  assert.equal(core.buildWeatherUrl('London, UK'), '/api/weather?q=London%2C%20UK');
  assert.equal(core.buildWeatherUrl('  Mumbai  '), '/api/weather?q=Mumbai');
  assert.equal(core.buildWeatherUrl('São Paulo'), '/api/weather?q=S%C3%A3o%20Paulo');

  const url = new URL(core.buildWeatherUrl('London, UK'), 'https://skycred-weather.example');
  assert.equal(url.pathname, '/api/weather');
  assert.deepEqual([...url.searchParams.keys()], ['q']);
  assert.ok(!core.buildWeatherUrl('London, UK').includes('weatherapi.com'));

  for (const { query } of core.POPULAR_CITIES) {
    const built = new URL(core.buildWeatherUrl(query), 'https://skycred-weather.example');
    assert.equal(built.searchParams.get('q'), query);
    assert.deepEqual([...built.searchParams.keys()], ['q']);
  }
});

test('formatTemp rounds to a whole degree Celsius', () => {
  assert.equal(core.formatTemp(30.9), '31°C');
  assert.equal(core.formatTemp(30.4), '30°C');
  assert.equal(core.formatTemp(0), '0°C');
  assert.equal(core.formatTemp(-0.4), '0°C');
  assert.equal(core.formatTemp(-3.6), '-4°C');
  assert.equal(core.formatTemp(undefined), '—');
});

test('formatRegionCountry joins non-blank parts with a comma', () => {
  assert.equal(core.formatRegionCountry('Maharashtra', 'India'), 'Maharashtra, India');
  assert.equal(core.formatRegionCountry('', 'United Kingdom'), 'United Kingdom');
  assert.equal(core.formatRegionCountry('  ', 'India'), 'India');
  assert.equal(core.formatRegionCountry('England', 'United Kingdom'), 'England, United Kingdom');
  assert.equal(core.formatRegionCountry(undefined, 'Japan'), 'Japan');
  assert.equal(core.formatRegionCountry('', ''), '');
  assert.equal(core.formatRegionCountry(undefined, undefined), '');
});

test('formatLocalTime yields YYYY-MM-DD HH:mm', () => {
  assert.equal(core.formatLocalTime('2026-12-20 15:44'), '2026-12-20 15:44');
  assert.equal(core.formatLocalTime('2026-12-20T15:44'), '2026-12-20 15:44');
  assert.equal(core.formatLocalTime('2026-12-20 15:44:10'), '2026-12-20 15:44');
  assert.equal(core.formatLocalTime(''), '—');
  assert.equal(core.formatLocalTime(null), '—');
});

test('normalizeIconUrl forces HTTPS for protocol-relative API icons', () => {
  assert.equal(
    core.normalizeIconUrl('//cdn.weatherapi.com/weather/64x64/day/116.png'),
    'https://cdn.weatherapi.com/weather/64x64/day/116.png'
  );
  assert.equal(
    core.normalizeIconUrl('http://cdn.weatherapi.com/weather/64x64/day/116.png'),
    'https://cdn.weatherapi.com/weather/64x64/day/116.png'
  );
  assert.equal(
    core.normalizeIconUrl('https://cdn.weatherapi.com/weather/64x64/day/116.png'),
    'https://cdn.weatherapi.com/weather/64x64/day/116.png'
  );
  assert.equal(core.normalizeIconUrl(''), '');
  assert.equal(core.normalizeIconUrl(undefined), '');
});

test('stat formatters keep raw values (no rounding)', () => {
  assert.equal(core.formatHumidity(62), '62%');
  assert.equal(core.formatHumidity(0), '0%');
  assert.equal(core.formatHumidity(undefined), '—');

  assert.equal(core.formatWind(12.3), '12.3 kph');
  assert.equal(core.formatWind(10), '10 kph');
  assert.equal(core.formatWind(0.4), '0.4 kph');
  assert.equal(core.formatWind(undefined), '—');

  assert.equal(core.formatUv(5.6), '5.6');
  assert.equal(core.formatUv(0), '0');
  assert.equal(core.formatUv(11), '11');
  assert.equal(core.formatUv(undefined), '—');
});
