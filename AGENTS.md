# AGENTS.md — Nuvio Local Providers (PL)

## Środowisko docelowe (KRYTYCZNE)
- Docelowy runtime to **Nuvio (React Native + silnik Hermes)**, NIE Node.js i NIE przeglądarka z DOM.
- W wynikowych plikach w `providers/*.js` **ZAKAZANE** są:
  - wbudowane moduły Node.js (`fs`, `crypto`, `path`, `http`, `https`, `url`, `zlib`, `buffer`) oraz `node-forge` / `jsdom` / `puppeteer`,
  - natywna składnia `async` / `await` w wyjściowym bundlu (Hermes odrzuca `async/await` w dynamicznie ładowanym kodzie wtyczek — kod w `src/` może używać `async/await`, ale `build.js` MUSI transpilować go do łańcuchów Promise / generatorów bez słów kluczowych `async`/`await` w wynikowym pliku),
  - wywołania sieciowe lub ciężka logika na poziomie globalnym pliku (wszystko ma być wewnątrz `getStreams`).

## Kontrakt wtyczki Nuvio
- Eksport obowiązkowy: `module.exports = { getStreams };`
- Sygnatura obowiązkowa: `getStreams(tmdbId, mediaType, season, episode)`
  - `tmdbId`: string (np. `"124364"`)
  - `mediaType`: `"movie"` lub `"tv"`
  - `season`, `episode`: number lub string (dla `"tv"`)
- Wartość zwracana: Promise rozwiązujący się do tablicy obiektów:
  ```json
  [
    {
      "name": "ObejrzyjTo [PL Lektor]",
      "title": "1080p • Streamlyplayero • Lektor / Napisy PL",
      "url": "https://.../playlist.m3u8",
      "quality": "1080p",
      "headers": {
        "User-Agent": "...",
        "Referer": "..."
      }
    }
  ]