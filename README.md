# Nuvio Local Providers (PL)

Lokalne wtyczki dostawców strumieni dla aplikacji **Nuvio** (React Native + silnik **Hermes**), budowane do pojedynczych plików CommonJS bez zależności Node.js i bez natywnego `async`/`await`.

## Aktywni dostawcy (kolejność: PL najpierw, następnie międzynarodowe)
- **`obejrzyjto`** (`providers/obejrzyjto.js`) — zagraniczne i polskie filmy oraz seriale (`obejrzyj.to`, ekstraktor `vidneo.cc` + zestaw wspólnych resolverów).
- **`virpe`** (`providers/virpe.js`) — polskie seriale i filmy (`virpe.cc`, m.in. *Minuta ciszy*, ekstraktory `vidmoly`, `voe`, `vidara`, `doodstream`, `pixeldrain`).
- **`tvp_vod`** (`providers/tvp_vod.js`) — oficjalne, darmowe filmy i seriale Telewizji Polskiej (`vod.tvp.pl`, HLS bez DRM).
- **`cda`** (`providers/cda.js`) — darmowe filmy i seriale z oficjalnej polskiej platformy `cda.pl` (DASH/MP4 bez DRM).
- **`arte_pl`** (`providers/arte_pl.js`) — oficjalna europejska telewizja publiczna ARTE (`arte.tv/pl`, filmy, seriale i dokumenty z polskimi napisami, HLS bez DRM).
- **`docchi`** (`providers/docchi.js`) — anime z polskimi napisami przez publiczne JSON API `api.docchi.pl` (`CDA`, `Vidara`, `Voe`, `Vidmoly`).
- **`archive_org`** (`providers/archive_org.js`) — klasyczne filmy z domeny publicznej i Creative Commons (`archive.org`, MP4 bez DRM).

## Obsługiwane hostery (`src/shared/resolvers/`)
`cda`, `vidneo`, `vidmoly`, `voe`, `vidara`, `pixeldrain`, `streamlyplayero`, `doodstream`, `luluvdo`, `savefiles`, `veev`.

## Budowanie i walidacja
Wymagany **Node.js 18+** (z natywnym `fetch`):

```bash
npm install
node build.js
node scripts/check_plugin.js
```

Polecenie `node build.js` pakuje każdego providera z `src/<provider>/index.js` do pojedynczego pliku `providers/<provider>.js` w formacie kompatybilnym z Hermesem.

## Adres manifestu do Nuvio
Wklej w Nuvio poniższy adres:

```text
https://raw.githubusercontent.com/Elxtic00-commits/nuvio-providers-pl/refs/heads/main/manifest.json
```

## Jak dodać wtyczkę w Nuvio (krok po kroku)
1. Skopiuj link Raw do manifestu:
   `https://raw.githubusercontent.com/Elxtic00-commits/nuvio-providers-pl/refs/heads/main/manifest.json`
2. Otwórz aplikację **Nuvio**.
3. Przejdź do **Ustawienia (Settings)** → **Wtyczki (Plugins / Local Providers)**.
4. Wybierz opcję dodania nowego repozytorium (**Add Repository** / **Dodaj repozytorium**) i wklej skopiowany URL do `manifest.json`.
5. Zatwierdź i poczekaj na pobranie listy wtyczek — na liście pojawi się **Obejrzyj.to [PL]** (domyślnie włączona).
6. Otwórz dowolny film lub odcinek serialu (np. *Stamtąd / From* S02E08), aby załadować strumienie HLS.
