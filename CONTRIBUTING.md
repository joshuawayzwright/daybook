# Contributing

Thanks for helping improve Daybook.

## Ground rules

- Keep it local-first: no server, no accounts, no analytics, and no external scripts, fonts or stylesheets. CI checks this.
- Put logic in `js/core.js` as pure functions, and add a test in `tests/` for any change to it.
- Never use `innerHTML` with user content. Build elements with `h()` from `js/dom.js`.
- If you add a file the app needs offline, add it to `FILES` in `sw.js` (CI checks they exist) and change `CACHE` to a new version.
- If you change the saved data format, bump `SCHEMA_VERSION` and keep `importData` able to read older backups.
- Use Australian English and plain language.

## Making a change

1. Run `npm test` and make sure every test passes.
2. Serve the app with `python3 -m http.server 8080` and check it at phone width and on desktop, in light and dark mode.
3. Open a pull request that says what changed and why.

For security problems, follow [SECURITY.md](SECURITY.md) instead of opening an issue.
