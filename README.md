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
Po wypchnięciu repozytorium na GitHub (w tym wygenerowanego katalogu `providers/` oraz `manifest.json`) wklej w Nuvio poniższy adres:

```text
https://raw.githubusercontent.com/<USER>/<REPO>/refs/heads/main/manifest.json
```

*(Zastąp `<USER>` swoją nazwą konta GitHub oraz `<REPO>` nazwą repozytorium.)*

## Jak dodać wtyczkę w Nuvio (krok po kroku)
1. Wypchnij pliki projektu (w tym `manifest.json` i `providers/obejrzyjto.js`) do publicznego repozytorium na GitHub (gałąź `main`).
2. Skopiuj link Raw do manifestu:
   `https://raw.githubusercontent.com/<USER>/<REPO>/refs/heads/main/manifest.json`
3. Otwórz aplikację **Nuvio**.
4. Przejdź do **Ustawienia (Settings)** → **Wtyczki (Plugins / Local Providers)**.
5. Wybierz opcję dodania nowego repozytorium (**Add Repository** / **Dodaj repozytorium**) i wklej skopiowany URL do `manifest.json`.
6. Zatwierdź i poczekaj na pobranie listy wtyczek — na liście pojawi się **Obejrzyj.to [PL]** (domyślnie włączona).
7. Otwórz dowolny film lub odcinek serialu (np. *Stamtąd / From* S02E08), aby załadować strumienie HLS.
