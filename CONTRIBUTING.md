# Contributing

Bug reports and small fixes are welcome. Please open an issue before starting on a new feature, so
nobody builds something that does not fit.

AI-written changes are fine if you have read, understood and tested them yourself.

## Set up

You need [Bun](https://bun.com), [Rust](https://rustup.rs), the Visual Studio C++ build tools and Stream
Deck.

```sh
bun install
bun run build
bun run link             # adds the plugin to Stream Deck
bunx streamdeck dev      # lets the commands below reload it
```

Then restart Stream Deck once.

## Make a change

```sh
bunx streamdeck stop com.martyrer.voice-balance   # Windows locks the native module while it runs
bun run e2e                                       # builds, then tests with real audio
bun run restart
bun run verify                                    # everything that CI checks
```

Open a pull request when both pass. Say what was wrong or missing, and how you checked that it works
now. Add a picture if it changes what people see.

[AGENTS.md](AGENTS.md) has the traps and the taste of this project, for people as well.
[GLOSSARY.md](GLOSSARY.md) has the words we use, and [docs/adr](docs/adr) the reasons behind the design.
