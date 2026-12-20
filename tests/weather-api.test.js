'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const handler = require('../api/weather.js');

const UPSTREAM_SAMPLE = {
  location: {
    name: 'New Delhi',
    region: 'Delhi',
    country: 'India',
    localtime: '2026-12-20 21:55',
  },
  current: {
    temp_c: 21.5,
    feelslike_c: 21.2,
    humidity: 62,
    wind_kph: 9.4,
    uv: 4.0,
    condition: {
      text: 'Clear',
      icon: '//cdn.weatherapi.com/weather/64x64/night/113.png',
    },
  },
};

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(chunk) {
      this.body = chunk == null ? '' : String(chunk);
    },
  };
}

async function invoke(req) {
  const res = createMockResponse();
  await handler(req, res);
  return {
    statusCode: res.statusCode,
    headers: res.headers,
    body: res.body,
    json: res.body ? JSON.parse(res.body) : null,
  };
}

function withFetchStub(stub, run) {
  const originalFetch = global.fetch;
  global.fetch = stub;
  return Promise.resolve()
    .then(run)
    .finally(() => {
      global.fetch = originalFetch;
    });
}

function withKey(key, run) {
  const hadKey = Object.prototype.hasOwnProperty.call(process.env, 'WEATHERAPI_KEY');
  const previousKey = process.env.WEATHERAPI_KEY;
  if (key === undefined) delete process.env.WEATHERAPI_KEY;
  else process.env.WEATHERAPI_KEY = key;

  return Promise.resolve()
    .then(run)
    .finally(() => {
      if (hadKey) process.env.WEATHERAPI_KEY = previousKey;
      else delete process.env.WEATHERAPI_KEY;
    });
}

function jsonResponse(payload, status) {
  return new Response(JSON.stringify(payload), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('proxies current weather server-side and returns WeatherAPI JSON unchanged', async () => {
  let capturedUrl = null;
  let capturedOptions = null;

  await withKey('test-secret-key', () =>
    withFetchStub(
      async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return jsonResponse(UPSTREAM_SAMPLE, 200);
      },
      async () => {
        const res = await invoke({
          method: 'GET',
          url: '/api/weather?q=New%20Delhi%2C%20India',
        });

        assert.equal(res.statusCode, 200);
        assert.equal(res.body, JSON.stringify(UPSTREAM_SAMPLE));
        assert.deepEqual(res.json, UPSTREAM_SAMPLE);
        assert.equal(res.headers['content-type'], 'application/json; charset=utf-8');
        assert.equal(res.headers['cache-control'], 'no-store');
        assert.ok(!res.body.includes('test-secret-key'), 'response must never contain the key');
      }
    )
  );

  const upstream = new URL(capturedUrl);
  assert.equal(upstream.origin + upstream.pathname, 'https://api.weatherapi.com/v1/current.json');
  assert.deepEqual([...upstream.searchParams.keys()], ['key', 'q']);
  assert.equal(upstream.searchParams.get('key'), 'test-secret-key');
  assert.equal(upstream.searchParams.get('q'), 'New Delhi, India');
  assert.equal(capturedOptions.headers.Accept, 'application/json');
});

test('trims q and URL-encodes the city and the key for the upstream call', async () => {
  let capturedUrl = null;

  await withKey('k&y=1', () =>
    withFetchStub(
      async (url) => {
        capturedUrl = url;
        return jsonResponse(UPSTREAM_SAMPLE, 200);
      },
      async () => {
        const res = await invoke({
          method: 'GET',
          url: '/api/weather?q=%20%20S%C3%A3o%20Paulo%20%20',
        });
        assert.equal(res.statusCode, 200);
      }
    )
  );

  const upstream = new URL(capturedUrl);
  assert.equal(upstream.searchParams.get('key'), 'k&y=1');
  assert.equal(upstream.searchParams.get('q'), 'São Paulo');
  assert.deepEqual([...upstream.searchParams.keys()], ['key', 'q']);
});

test('passes WeatherAPI error status and message through unchanged', async () => {
  const upstreamError = { error: { code: 1006, message: 'No matching location found.' } };

  await withKey('test-secret-key', () =>
    withFetchStub(
      async () => jsonResponse(upstreamError, 400),
      async () => {
        const res = await invoke({ method: 'GET', url: '/api/weather?q=NotARealCityXYZ' });

        assert.equal(res.statusCode, 400);
        assert.deepEqual(res.json, upstreamError);
        assert.equal(res.json.error.message, 'No matching location found.');
        assert.equal(res.headers['content-type'], 'application/json; charset=utf-8');
        assert.ok(!res.body.includes('test-secret-key'));
      }
    )
  );
});

test('rejects requests without q before calling WeatherAPI', async () => {
  await withKey('test-secret-key', () =>
    withFetchStub(
      async () => {
        throw new Error('fetch should not be called');
      },
      async () => {
        const requests = [
          { method: 'GET', url: '/api/weather' },
          { method: 'GET', url: '/api/weather?q=' },
          { method: 'GET', url: '/api/weather?q=%20%20%20' },
          { method: 'GET' },
        ];

        for (const req of requests) {
          const res = await invoke(req);
          assert.equal(res.statusCode, 400, JSON.stringify(req));
          assert.deepEqual(res.json, {
            error: { code: 400, message: 'Missing city query parameter: q.' },
          });
          assert.equal(res.headers['content-type'], 'application/json; charset=utf-8');
          assert.equal(res.headers['cache-control'], 'no-store');
        }
      }
    )
  );
});

test('rejects overlong city names and non-GET methods', async () => {
  await withKey('test-secret-key', () =>
    withFetchStub(
      async () => {
        throw new Error('fetch should not be called');
      },
      async () => {
        const long = await invoke({ method: 'GET', url: '/api/weather?q=' + 'a'.repeat(101) });
        assert.equal(long.statusCode, 400);
        assert.deepEqual(long.json, { error: { code: 400, message: 'City name is too long.' } });

        for (const method of ['POST', 'PUT', 'DELETE']) {
          const res = await invoke({ method, url: '/api/weather?q=Mumbai' });
          assert.equal(res.statusCode, 405, method);
          assert.equal(res.headers.allow, 'GET');
          assert.deepEqual(res.json, {
            error: { code: 405, message: 'Method not allowed. Use GET.' },
          });
        }
      }
    )
  );
});

test('returns a 500 JSON error when WEATHERAPI_KEY is missing', async () => {
  await withKey(undefined, () =>
    withFetchStub(
      async () => {
        throw new Error('fetch should not be called');
      },
      async () => {
        const res = await invoke({ method: 'GET', url: '/api/weather?q=Mumbai' });
        assert.equal(res.statusCode, 500);
        assert.deepEqual(res.json, {
          error: { code: 500, message: 'Weather service is not configured.' },
        });
        assert.equal(res.headers['cache-control'], 'no-store');
      }
    )
  );
});

test('returns a 502 JSON error when WeatherAPI cannot be reached or read', async () => {
  const expected = {
    error: { code: 502, message: 'Could not reach the weather service.' },
  };

  // fetch rejects (DNS, TCP, timeout, ...)
  await withKey('test-secret-key', () =>
    withFetchStub(
      async () => {
        throw new TypeError('fetch failed');
      },
      async () => {
        const res = await invoke({ method: 'GET', url: '/api/weather?q=Mumbai' });
        assert.equal(res.statusCode, 502);
        assert.deepEqual(res.json, expected);
        assert.ok(!res.body.includes('test-secret-key'));
      }
    )
  );

  // fetch resolves but the body cannot be read
  await withKey('test-secret-key', () =>
    withFetchStub(
      async () => ({
        status: 200,
        text: async () => {
          throw new Error('stream interrupted');
        },
      }),
      async () => {
        const res = await invoke({ method: 'GET', url: '/api/weather?q=Mumbai' });
        assert.equal(res.statusCode, 502);
        assert.deepEqual(res.json, expected);
      }
    )
  );
});
