'use strict';

const DEFAULT_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

function extractDomain(urlStr) {
  const m = String(urlStr || '').match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function extractOrigin(urlStr) {
  const m = String(urlStr || '').match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1] : '';
}

function isChallengeResponse(status, headers, body) {
  const cfMit = headers && typeof headers.get === 'function' ? headers.get('cf-mitigated') : '';
  if (cfMit) return true;
  if (status === 403 || status === 503) {
    if (/Just a moment|cf-challenge|challenge-platform|__cf_chl_|ddos-guard/i.test(body || '')) {
      return true;
    }
  }
  if (/challenges\.cloudflare\.com\/turnstile|cf-turnstile|captcha-gate__panel/i.test(body || '')) {
    return true;
  }
  return false;
}

function detectQualityFromText(text, fallback) {
  const m = String(text || '').match(/(2160p|4k|1080p|720p|480p|360p)/i);
  if (m) {
    const q = m[1].toLowerCase();
    return q === '4k' ? '2160p' : q;
  }
  return fallback || 'HD';
}

function withTimeout(promise, timeoutMs) {
  const ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 8000;
  let timer = null;
  const timeoutPromise = new Promise(function (resolve) {
    timer = setTimeout(function () {
      resolve(null);
    }, ms);
  });

  return Promise.race([
    Promise.resolve(promise)
      .then(function (val) {
        if (timer) clearTimeout(timer);
        return val;
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        return null;
      }),
    timeoutPromise,
  ]);
}

async function fetchText(url, headers, timeoutMs) {
  const reqHeaders = Object.assign(
    {
      'User-Agent': DEFAULT_UA,
      'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    headers || {}
  );

  const opts = {
    method: 'GET',
    headers: reqHeaders,
    redirect: 'follow',
  };

  let timer = null;
  if (typeof AbortController !== 'undefined' && timeoutMs > 0) {
    const ctrl = new AbortController();
    opts.signal = ctrl.signal;
    timer = setTimeout(function () {
      ctrl.abort();
    }, timeoutMs);
  }

  try {
    const res = await fetch(url, opts);
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      url: res.url || url,
      headers: res.headers,
      text,
    };
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Równoległe wykonywanie zadań z twardym limitem współbieżności (bez zewnętrznych bibliotek).
 */
async function runWithConcurrency(items, concurrency, workerFn) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency || 4, items.length));
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      try {
        results[current] = await workerFn(items[current], current);
      } catch (e) {
        results[current] = null;
      }
    }
  }

  const workers = [];
  for (let i = 0; i < limit; i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

function randomAlnum(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

module.exports = {
  DEFAULT_UA,
  extractDomain,
  extractOrigin,
  isChallengeResponse,
  detectQualityFromText,
  withTimeout,
  fetchText,
  runWithConcurrency,
  randomAlnum,
};
