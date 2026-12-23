'use strict';

/**
 * Etap 2 — Jednorazowy skrypt diagnostyczny (czysty fetch(), bez headless browsera i bez ciasteczek z zewnątrz).
 * Uruchomienie: node scripts/probe_sources.js
 */

const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const BASE_HEADERS = {
  'User-Agent': USER_AGENT,
  'Accept-Language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const TIMEOUT_MS = 10000;

async function safeFetch(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: Object.assign({}, BASE_HEADERS, options.headers || {}),
      redirect: options.redirect || 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    return { ok: true, res, text };
  } catch (err) {
    const code = (err && err.cause && err.cause.code) || err.name || 'FETCH_ERROR';
    return { ok: false, error: `${code}: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

function detectProtection(res, html) {
  const flags = [];
  const cfMitigated = res.headers.get('cf-mitigated');
  const server = (res.headers.get('server') || '').toLowerCase();

  if (cfMitigated) flags.push(`cf-mitigated:${cfMitigated}`);
  if (/Just a moment\.\.\.|Checking your browser|Enable JavaScript and cookies to continue/i.test(html)) {
    flags.push('Just a moment / JS challenge');
  }
  if (/challenges\.cloudflare\.com\/turnstile|cf-turnstile/i.test(html)) {
    flags.push('Cloudflare Turnstile');
  }
  if (/__cf_chl_|cf-challenge|cdn-cgi\/challenge-platform/i.test(html)) {
    flags.push('CF challenge-platform');
  }
  if (/g-recaptcha|recaptcha\/api\.js|h-captcha|hcaptcha\.com/i.test(html)) {
    flags.push('CAPTCHA (reCAPTCHA/hCaptcha)');
  }
  if (server.includes('ddos-guard')) {
    flags.push('DDoS-Guard');
  }

  return {
    blocked: flags.length > 0 && (res.status === 403 || res.status === 503 || flags.some((f) => /cf-mitigated|Just a moment|challenge-platform/i.test(f))),
    flags: flags.length > 0 ? flags.join(', ') : 'BRAK',
    server: res.headers.get('server') || '-',
  };
}

function extractTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 60) : '-';
}

function extractBootstrapData(html) {
  const m = html.match(/window\.bootstrapData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/i);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

function hostnameOf(urlStr) {
  try {
    return new URL(urlStr).hostname;
  } catch {
    return urlStr;
  }
}

async function probeObejrzyjTo() {
  const summaryRows = [];
  const searchRows = [];
  const embedRows = [];

  // 1. Homepage
  const home = await safeFetch('https://obejrzyj.to/');
  if (!home.ok) {
    summaryRows.push({
      source: 'obejrzyj.to',
      status: 'ERR',
      finalUrl: 'https://obejrzyj.to/',
      server: '-',
      protection: home.error,
      notes: 'Brak połączenia',
    });
    return { summaryRows, searchRows, embedRows, rawEmbeds: [] };
  }

  const homeProt = detectProtection(home.res, home.text);
  const setCookies = home.res.headers.getSetCookie ? home.res.headers.getSetCookie() : [];
  const sessionCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  const bdHome = extractBootstrapData(home.text);
  const csrfToken = (bdHome && bdHome.csrf_token) || '';

  summaryRows.push({
    source: 'obejrzyj.to',
    status: home.res.status,
    finalUrl: home.res.url,
    server: homeProt.server,
    protection: homeProt.flags,
    notes: `HTML ${(home.text.length / 1024).toFixed(0)} KB, MTDB (bootstrapData), tytuł: "${extractTitle(home.text)}"`,
  });

  // 2. Search endpoints: HTML (/search/<q>) + JSON API (/api/v1/search/<q>)
  let fromTitleId = null;

  for (const query of ['Stamtąd', 'From', 'Minuta ciszy']) {
    const htmlUrl = `https://obejrzyj.to/search/${encodeURIComponent(query)}`;
    const sr = await safeFetch(htmlUrl);
    let resultsCount = 0;
    let matchedSample = '-';
    if (sr.ok) {
      const bd = extractBootstrapData(sr.text);
      const list = (bd && bd.loaders && bd.loaders.searchPage && bd.loaders.searchPage.results) || [];
      resultsCount = list.length;
      const fromMatch = list.find(
        (x) => Number(x.tmdb_id) === 124364 || (String(x.name || '').toLowerCase() === 'stamtąd' && Number(x.year) === 2022)
      );
      if (fromMatch && !fromTitleId) {
        fromTitleId = fromMatch.id;
      }
      if (list.length > 0) {
        matchedSample = list
          .slice(0, 2)
          .map((x) => `${x.name} (${x.year}, id=${x.id}, tmdb=${x.tmdb_id})`)
          .join(' | ');
      }
    }

    searchRows.push({
      source: 'obejrzyj.to',
      method: 'GET',
      endpoint: '/search/<query>',
      query,
      status: sr.ok ? sr.res.status : 'ERR',
      format: sr.ok ? 'HTML (embedded JSON bootstrapData)' : '-',
      results: resultsCount,
      match: matchedSample,
    });
  }

  // Test JSON API without cookies vs with session cookie+CSRF from homepage
  const apiUrl = 'https://obejrzyj.to/api/v1/search/Stamt%C4%85d?query=Stamt%C4%85d&limit=8';
  const apiNoCookie = await safeFetch(apiUrl, { headers: { Accept: 'application/json' } });
  searchRows.push({
    source: 'obejrzyj.to',
    method: 'GET',
    endpoint: '/api/v1/search/<q> (bez cookie)',
    query: 'Stamtąd',
    status: apiNoCookie.ok ? apiNoCookie.res.status : 'ERR',
    format: apiNoCookie.ok ? apiNoCookie.res.headers.get('content-type') : '-',
    results: 0,
    match: apiNoCookie.ok ? apiNoCookie.text.trim().slice(0, 60) : apiNoCookie.error,
  });

  if (sessionCookie) {
    const apiWithCookie = await safeFetch(apiUrl, {
      headers: {
        Accept: 'application/json',
        Cookie: sessionCookie,
        'X-CSRF-TOKEN': csrfToken,
        Referer: 'https://obejrzyj.to/',
      },
    });
    let apiCount = 0;
    let apiSample = '-';
    if (apiWithCookie.ok && apiWithCookie.res.status === 200) {
      try {
        const j = JSON.parse(apiWithCookie.text);
        const list = j.results || [];
        apiCount = list.length;
        apiSample = list.slice(0, 2).map((x) => `${x.name} (id=${x.id}, tmdb=${x.tmdb_id})`).join(' | ');
      } catch {
        apiSample = 'JSON parse err';
      }
    }
    searchRows.push({
      source: 'obejrzyj.to',
      method: 'GET',
      endpoint: '/api/v1/search/<q> (cookie+CSRF z /)',
      query: 'Stamtąd',
      status: apiWithCookie.ok ? apiWithCookie.res.status : 'ERR',
      format: apiWithCookie.ok ? apiWithCookie.res.headers.get('content-type') : '-',
      results: apiCount,
      match: apiSample,
    });
  }

  // 3. Episode S02E08 of "Stamtąd"
  const rawEmbeds = [];
  if (fromTitleId) {
    const epUrl = `https://obejrzyj.to/titles/${fromTitleId}/stamtad/season/2/episode/8`;
    const epRes = await safeFetch(epUrl);
    if (epRes.ok) {
      const bd = extractBootstrapData(epRes.text);
      const videos = (bd && bd.loaders && bd.loaders.episodePage && bd.loaders.episodePage.episode && bd.loaders.episodePage.episode.videos) || [];
      for (const v of videos) {
        const domain = hostnameOf(v.src || '');
        rawEmbeds.push({
          source: 'obejrzyj.to',
          label: v.name || '-',
          domain,
          quality: v.quality || '-',
          language: v.language || '-',
          url: v.src || '',
        });
        embedRows.push({
          source: 'obejrzyj.to',
          providerLabel: v.name || '-',
          hosterDomain: domain,
          quality: v.quality || '-',
          lang: v.language || '-',
          embedUrl: (v.src || '').slice(0, 85),
        });
      }
    }
  }

  return { summaryRows, searchRows, embedRows, rawEmbeds };
}

async function probeStreamhubDomains() {
  const candidates = [
    { label: 'streamhub.pl', url: 'https://streamhub.pl/' },
    { label: 'streamhub.to', url: 'https://streamhub.to/' },
    { label: 'streamhub.gg', url: 'https://streamhub.gg/' },
    { label: 'streamhub.pro', url: 'https://streamhub.pro/' },
    { label: 'streamhub.fun', url: 'https://streamhub.fun/' },
    { label: 'streamhub.cc', url: 'https://streamhub.cc/' },
    { label: 'streamhub.top', url: 'https://streamhub.top/' },
    { label: 'streamhub.lol', url: 'https://streamhub.lol/' },
    { label: 'streamhub.xyz', url: 'https://streamhub.xyz/' },
    { label: 'streamhub.tv', url: 'https://streamhub.tv/' },
    { label: 'streamhub.watch', url: 'https://streamhub.watch/' },
    { label: 'streamhub.vip', url: 'https://streamhub.vip/' },
  ];

  const rows = await Promise.all(
    candidates.map(async (c) => {
      const r = await safeFetch(c.url, { timeout: 6000 });
      if (!r.ok) {
        return {
          source: c.label,
          status: 'ERR',
          finalUrl: c.url,
          server: '-',
          protection: r.error.slice(0, 48),
          notes: 'Niedostępna / błąd DNS lub TLS',
        };
      }
      const prot = detectProtection(r.res, r.text);
      const title = extractTitle(r.text);
      let notes = `tytuł: "${title}"`;
      if (/Cloudflare Tunnel error/i.test(title)) notes = 'Martwy Cloudflare Tunnel (530)';
      else if (/THIS DOMAIN HAS BEEN SEIZED/i.test(title)) notes = 'Domena przejęta (SEIZED)';
      else if (/for sale|Spaceship|domains\.atom/i.test(title + ' ' + r.res.url)) notes = 'Domena na sprzedaż / parking';
      else if (/Trouvez où regarder/i.test(title)) notes = 'Francuski przewodnik VOD (nie PL scraper)';
      else if (r.text.length < 2500 && (/atob\(|\\x61\\x74\\x6f\\x62|location/i.test(r.text))) notes = 'Skrypt przekierowujący na reklamy (obfuskowany JS)';

      return {
        source: c.label,
        status: r.res.status,
        finalUrl: r.res.url,
        server: prot.server,
        protection: prot.flags,
        notes,
      };
    })
  );

  return rows;
}

async function probeHosters(rawEmbeds) {
  const targets = [];

  for (const e of rawEmbeds) {
    targets.push({
      name: `${e.label} (${e.domain})`,
      url: e.url,
      referer: 'https://obejrzyj.to/',
      fromEpisode: true,
    });
  }

  // Dodatkowe docelowe hostery z briefu (sprawdzenie dostępności czystym fetch())
  const baselineHosters = [
    { name: 'doodstream.com', url: 'https://doodstream.com/', referer: 'https://obejrzyj.to/' },
    { name: 'luluvdo.com', url: 'https://luluvdo.com/', referer: 'https://obejrzyj.to/' },
    { name: 'savefiles.com', url: 'https://savefiles.com/', referer: 'https://obejrzyj.to/' },
    { name: 'veev.to', url: 'https://veev.to/', referer: 'https://obejrzyj.to/' },
  ];

  for (const b of baselineHosters) {
    if (!targets.some((t) => hostnameOf(t.url) === hostnameOf(b.url))) {
      targets.push(Object.assign({ fromEpisode: false }, b));
    }
  }

  const rows = [];

  for (const t of targets) {
    const r = await safeFetch(t.url, { headers: { Referer: t.referer }, timeout: 8000 });
    if (!r.ok) {
      rows.push({
        hoster: t.name,
        foundInS02E08: t.fromEpisode ? 'TAK' : 'NIE (test domeny)',
        status: 'ERR',
        server: '-',
        protection: r.error.slice(0, 45),
        pureFetchVerdict: 'NIEDOSTĘPNY',
        detail: '-',
      });
      continue;
    }

    const prot = detectProtection(r.res, r.text);
    const m3u8 = (r.text.match(/https?:\/\/[^"'\\\s<>]+\.m3u8[^"'\\\s<>]*/gi) || [])[0] || '';
    const iframe = (r.text.match(/<iframe[^>]+src=["']([^"']+)["']/i) || [, ''])[1];

    let verdict = prot.blocked ? 'ODPADA (CF/CAPTCHA)' : 'OK (wymaga dalszej analizy)';
    let detail = '';

    if (m3u8) {
      const m3u8Res = await safeFetch(m3u8, { headers: { Referer: `https://${hostnameOf(r.res.url)}/` } });
      if (m3u8Res.ok && m3u8Res.res.status === 200 && /#EXTM3U/.test(m3u8Res.text)) {
        verdict = 'TAK — czysty fetch()';
        const langs = [...m3u8Res.text.matchAll(/LANGUAGE="([^"]+)"/g)].map((m) => m[1]);
        detail = `Bezpośredni master.m3u8 (HTTP 200, audio: ${langs.join('/') || 'brak tagu'})`;
      } else {
        detail = `Znaleziono m3u8, ale HTTP ${m3u8Res.ok ? m3u8Res.res.status : 'ERR'}`;
      }
    } else if (iframe) {
      const iframeHost = hostnameOf(iframe);
      const ifRes = await safeFetch(iframe, { headers: { Referer: r.res.url } });
      const ifProt = ifRes.ok ? detectProtection(ifRes.res, ifRes.text) : { flags: ifRes.error };
      const codeMatch = iframe.match(/\/e\/([a-zA-Z0-9]+)/);
      let extra = '';
      let pbStatus = null;
      if (codeMatch && ifRes.ok && ifRes.res.status === 200) {
        const detailsUrl = `https://${iframeHost}/api/videos/${codeMatch[1]}/embed/details`;
        const detRes = await safeFetch(detailsUrl, {
          headers: { Referer: iframe, Origin: `https://${iframeHost}`, Accept: 'application/json' },
        });
        if (detRes.ok && detRes.res.status === 200) {
          try {
            const dj = JSON.parse(detRes.text);
            const frameHost = hostnameOf(dj.embed_frame_url || '');
            const pbRes = await safeFetch(`https://${frameHost}/api/videos/${codeMatch[1]}/embed/playback`, {
              headers: {
                Referer: dj.embed_frame_url,
                Origin: `https://${frameHost}`,
                'X-Embed-Parent': iframe,
                Accept: 'application/json',
              },
            });
            pbStatus = pbRes.ok ? pbRes.res.status : 'ERR';
            extra = ` -> /details 200 (frame: ${frameHost}), /playback HTTP ${pbStatus}`;
          } catch {
            extra = ' -> /details 200 (nie-JSON)';
          }
        }
      }
      verdict = ifProt.blocked
        ? 'ODPADA (CF na iframe)'
        : `BEZ CF (Byse SPA — wymaga analizy API /playback, obecnie HTTP ${pbStatus || '?'})`;
      detail = `iframe -> ${iframeHost} (HTTP ${ifRes.ok ? ifRes.res.status : 'ERR'}, CF: ${ifProt.flags})${extra}`;
    } else if (prot.flags !== 'BRAK') {
      verdict = 'ODPADA / RYZYKOWNE (ochrona anty-bot)';
      detail = prot.flags;
    } else {
      detail = `HTTP ${r.res.status}, len=${r.text.length}`;
    }

    rows.push({
      hoster: t.name,
      foundInS02E08: t.fromEpisode ? 'TAK' : 'NIE (test domeny)',
      status: r.res.status,
      server: prot.server,
      protection: prot.flags,
      pureFetchVerdict: verdict,
      detail,
    });
  }

  return rows;
}

async function main() {
  console.log('==============================================================');
  console.log('  Nuvio PL — Etap 2: Rekonesans techniczny (czysty fetch())');
  console.log('==============================================================\n');

  const obejrzyj = await probeObejrzyjTo();
  const streamhubRows = await probeStreamhubDomains();
  const hosterRows = await probeHosters(obejrzyj.rawEmbeds);

  console.log('1. STATUS STRON GŁÓWNYCH I OCHRONA CLOUDFLARE');
  console.table([...obejrzyj.summaryRows, ...streamhubRows]);

  console.log('\n2. ENDPOINTY WYSZUKIWANIA (Stamtąd / From 2022, Minuta ciszy 2022)');
  console.table(obejrzyj.searchRows);

  console.log('\n3. SUROWE EMBEDY / HOSTERY DLA "STAMTĄD" S02E08');
  if (obejrzyj.embedRows.length > 0) {
    console.table(obejrzyj.embedRows);
  } else {
    console.log('Nie znaleziono embedów.');
  }

  console.log('\n4. DIAGNOSTYKA HOSTERÓW CZYSTYM fetch()');
  console.table(hosterRows);
}

main().catch((err) => {
  console.error('Probe failed:', err);
  process.exit(1);
});
