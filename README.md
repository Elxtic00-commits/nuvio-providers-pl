# Nuvio Local Providers (PL)

Lokalne wtyczki dostawców strumieni dla aplikacji **Nuvio** (React Native + silnik **Hermes**), budowane do pojedynczych plików CommonJS bez zależności Node.js i bez natywnego `async`/`await`.

## Aktywni dostawcy
- **`obejrzyjto`** (`providers/obejrzyjto.js`) — filmy i seriale z polskimi wersjami (`obejrzyj.to`, ekstraktor `vidneo.cc` + modułowe resolvery w `src/shared/resolvers/`).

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
