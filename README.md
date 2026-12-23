# Nuvio Local Providers (PL)

Lokalne wtyczki dostawców strumieni dla aplikacji **Nuvio** (React Native + silnik **Hermes**), budowane do pojedynczych plików CommonJS bez zależności Node.js i bez natywnego `async`/`await`.

## Aktywni dostawcy
- **`obejrzyjto`** (`providers/obejrzyjto.js`) — zagraniczne i polskie filmy oraz seriale (`obejrzyj.to`, ekstraktor `vidneo.cc` + zestaw wspólnych resolverów).
- **`virpe`** (`providers/virpe.js`) — polskie seriale i filmy (`virpe.cc`, m.in. *Minuta ciszy*, ekstraktory `vidmoly`, `voe`, `vidara`, `doodstream`, `pixeldrain`).
- **`cda`** (`providers/cda.js`) — darmowe filmy i seriale z oficjalnej polskiej platformy `cda.pl` (DASH/MP4 bez DRM).
- **`docchi`** (`providers/docchi.js`) — anime z polskimi napisami przez publiczne JSON API `api.docchi.pl` (`CDA`, `Vidara`, `Voe`, `Vidmoly`).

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
