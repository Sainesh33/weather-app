'use strict';

/**
 * GET /api/weather?q=<city>
 *
 * Serverless proxy for WeatherAPI.com's current.json endpoint. The API key is
 * read from the WEATHERAPI_KEY environment variable and never reaches the
 * browser. WeatherAPI's HTTP status and JSON body are passed through unchanged,
 * so the card and JSON tabs keep working with the same response shape
 * (including `{ error: { code, message } }` payloads such as
 * "No matching location found.").
 */

const WEATHERAPI_URL = 'https://api.weatherapi.com/v1/current.json';
const UPSTREAM_TIMEOUT_MS = 9000;
const MAX_CITY_LENGTH = 100;

function sendJson(res, statusCode, payload, extraHeaders) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (extraHeaders) {
    Object.keys(extraHeaders).forEach(function (name) {
      res.setHeader(name, extraHeaders[name]);
    });
  }

  res.end(JSON.stringify(payload));
}

function errorBody(code, message) {
  return { error: { code: code, message: message } };
}

function getCity(req) {
  const rawUrl = typeof req.url === 'string' && req.url ? req.url : '/';
  try {
    const url = new URL(rawUrl, 'http://localhost');
    return (url.searchParams.get('q') || '').trim();
  } catch (error) {
    return '';
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, errorBody(405, 'Method not allowed. Use GET.'), { Allow: 'GET' });
    return;
  }

  const apiKey = String(process.env.WEATHERAPI_KEY || '').trim();
  if (!apiKey) {
    sendJson(res, 500, errorBody(500, 'Weather service is not configured.'));
    return;
  }

  const city = getCity(req);
  if (!city) {
    sendJson(res, 400, errorBody(400, 'Missing city query parameter: q.'));
    return;
  }
  if (city.length > MAX_CITY_LENGTH) {
    sendJson(res, 400, errorBody(400, 'City name is too long.'));
    return;
  }

  const upstreamUrl =
    WEATHERAPI_URL + '?key=' + encodeURIComponent(apiKey) + '&q=' + encodeURIComponent(city);

  let upstream;
  let bodyText;

  try {
    const options = { headers: { Accept: 'application/json' } };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      options.signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
    }
    upstream = await fetch(upstreamUrl, options);
    bodyText = await upstream.text();
  } catch (error) {
    sendJson(res, 502, errorBody(502, 'Could not reach the weather service.'));
    return;
  }

  // Pass WeatherAPI's JSON body and HTTP status straight through.
  res.statusCode = upstream.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(bodyText);
};
