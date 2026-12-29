# DDGD game repo

- Static browser game. No build step unless one is added to `.github/workflows/deploy.yml`.
- Content lives in `data/*.json`; logic lives in JS. New cards, units, levels and objects should be data rows, not code.
- Feel constants go in `data/tunables.json` so they can be tuned without touching logic.
- One GitHub issue = one thing. Keep PRs to one issue.
- **Pause menu and Quit (standard):** load `<script src="/ddgd-menu.js"></script>` in `<head>`, before the game's scripts, and call `window.DDGDMenu?.setup({ playing: () => … })`: it shows the ☰ button during play (also Esc) with Resume / Settings / Return to title / Quit game. The title screen carries `<a class="ddgd-quit" href="/">Quit game</a>` (no title screen: pass `title: {}`). Never leave a Quit button floating over gameplay. Options: hub `ddgd-menu.js`.
- `ddgd.json` is the hub card. Keep it valid: `node scripts/validate-manifest.mjs`.
- **Every game has a version:** `ddgd.json` `"version"` (e.g. `"1.0"`, no leading v) is required. Bump it when you ship a notable update. A `live` game must be `1.0` or above.
- **Release stages:** alpha (`wip`) and beta (`live`) versions are two numbers (`1.3`). A full release is three numbers starting again at `1.0.0`; it never carries the beta number over (beta `1.2` does not become `1.2.1`). When a game looks ready for full release, confirm with the user that the version resets to `1.0.0`; never do it yourself.
- **Every version has a tag:** the `tag` job in `deploy.yml` puts `alpha-v0.<version>`, `beta-v0.<version>` or `release-v<version>` on the commit that set it, once that commit is on `main`. Never move or reuse a tag, and never go back to an old number (except the restart at `1.0.0` for full release): bump again. To look at an old version: `git show beta-v0.1.2`.
- Read `specs/design.md` before starting an issue; log choices in `specs/decisions.md` (append-only).
- **Hub screenshots:** a `live` game needs a `shots` block in `ddgd.json` (steps from page load into gameplay; see README). Add or fix it whenever you set `status` to `live` or change how the game starts. The hub's *Capture gameplay shots* workflow re-captures after every push; if the carousel shows no gameplay frames for this game, the `shots` block is missing or broken.
- **Test on mobile:** check every visual or input change at a phone viewport (390×844, touch) as well as desktop before pushing: no sideways scroll, controls reachable by touch, text readable. Note any desktop-only limitation in `specs/decisions.md`.
- **Art (if the game uses art modules):** new art is a row in `art/art.json` plus a file in `assets/`; no hard-coded image paths or palette in JS. Rendering goes through `art/modules/` (see `stack/art/README.md`); check with `node scripts/validate-art.mjs`.
- **Version prompt:** after a series of significant changes (new features, gameplay or content changes, notable fixes), ask the user whether the game's `version` should increment before finishing. Do not bump it silently or skip asking.
