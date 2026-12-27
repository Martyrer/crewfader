# Voice Balance

A Stream Deck plugin for Windows. TypeScript, and a Rust addon

## Careful

- The plugin usually runs in the owner's Stream Deck while you work, and changes the volume of real
  apps. Ask before you stop it.
- `streamdeck stop` and `restart` do nothing, without an error, until `bunx streamdeck dev` is on and
  Stream Deck was restarted.
- CI does not run `bun run e2e`. Run it after changing volumes or settings.
- Commit, push or open a pull request only when asked.

## Before you change something

- Name things as `GLOSSARY.md` does, in code and in text the user sees. A **share** is not a volume.
- Read the matching file in `docs/adr/` before changing how volumes are set, how the balance maps to
  levels, which apps count as content, or what is stored where.
- When a decision changes, write a new ADR and delete the old one.

## Traps

- Stream Deck draws SVG with Qt, not a browser. Use one font name without fallbacks, and basic shapes,
  strokes and opacity. Filters and masks may not show up.
- Action and plugin UUIDs, and the names of stored settings, are permanent once published.
- Files in the `.sdPlugin` folder cannot be changed or read back at runtime after publishing. That
  includes `manifest.json`.

## Taste

- Make the smallest change that fully solves the problem. Remove code before you add options.
- Comments say why, never what.
- User-visible changes get a line in `CHANGELOG.md`.
