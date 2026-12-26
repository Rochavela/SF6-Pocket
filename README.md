> [!CAUTION]
> # 🛑 STOP: safety steps come first
> Finish the checklist in [AGENTS.md](AGENTS.md) before adding anything new.

# SF6 Pocket

A phone-friendly Street Fighter 6 quick reference: normals, specials, supers and frame data for all 32 fighters, a punish finder, and your own combo notes. It's a plain HTML/CSS/JS app with no build step, and it works offline once loaded.

## Run it

- **On your phone:** open the GitHub Pages link (see below) and use "Add to Home Screen".
- **On your PC:** run `start-server.ps1` in PowerShell, then open http://localhost:8642/. Any static file server works too, for example `python -m http.server`.

Opening `index.html` straight from disk won't work, because browsers block loading the data files from `file://`.

## Host it on GitHub Pages

1. In the repo, go to **Settings → Pages**.
2. Under **Build and deployment**, pick **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After a minute the app is live at `https://rochavela.github.io/SF6-Pocket/`.

## Where the data comes from

- `data/SF6FrameData.json`: frame data from the community [FAT project](https://github.com/D4RKONION/FAT). The in-app **Sync** button pulls the newest copy from GitHub after a patch.
- Fighter headshots load from the FAT project on GitHub (not stored in this repo) and are cached for offline use once seen. If one can't load, the fighter's 3-letter badge shows instead.
- `data/sc-combos.json`: a short list of combos per fighter (damage, Drive and Super cost, a one-line tip) from the [SuperCombo Wiki](https://wiki.supercombo.gg/). A GitHub Action (`.github/workflows/supercombo-combos.yml`) refreshes it every Monday; run it by hand from the Actions tab any time.
- `data/combos.json`: older starter combos, **not verified**, only shown for fighters SuperCombo has no combo page for.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page layout |
| `styles.css` | Styling (mobile first, sidebar on desktop) |
| `js/app.js` | UI and rendering |
| `js/dataService.js` | Loading, syncing and saving data, external links |
| `js/notation.js` | Classic / Numpad / Modern notation and button colors |
| `sw.js` | Service worker for offline use |
