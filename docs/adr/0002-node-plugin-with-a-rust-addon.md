# Node.js plugin with a Rust addon

The plugin is TypeScript on Elgato's Node.js SDK, and only the Windows audio code is native: a Rust
addon loaded in the same process. Elgato supplies the Node.js runtime and advises against fully
native plugins, and Rust has Microsoft's own bindings for the COM interfaces we need.

## Considered Options

- **A native plugin in Rust, C++ or C#.** Elgato discourages it, and the Stream Deck connection would
  have to be written and maintained by hand.
- **A separate audio helper process.** It could clean up after the plugin is killed. When Stream Deck
  quits, it closes the connection first, which leaves enough time to restore volumes without a helper.
  When Windows shuts down, a helper would be killed as well.
- **Blood for the native part.** A new systems language from the makers of OpenCode. Too early in
  December 2026: version 0.0.x, with experimental Windows support.
