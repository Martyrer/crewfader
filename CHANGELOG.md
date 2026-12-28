# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] - 2026-12-28

### Added

- Vesktop, TeamSpeak, Mumble, Zoom, Slack, Microsoft Teams and Webex count as friends by themselves,
  like Discord. Each shows up in settings once it was found, and stays until you remove it.

### Changed

- Settings show the chosen apps as tags, with a menu to add more, instead of two long lists.

### Fixed

- Stopping is much faster. Stream Deck could end the plugin before it was done, and an app that had
  closed while quieter could then stay quiet.

## [0.2.0] - 2026-12-27

### Changed

- The plugin is now called CrewFader. Stream Deck sees it as a new plugin, so remove Voice Balance
  first and add your dial and buttons again.
- The needle takes on the color of the side it leans to. It is white only in the center.

## [0.1.0] - 2026-12-27

Released as Voice Balance.

### Added

- Balance Dial: turn to favor friends or content, press for the center, tap a half to mute it.
- Balance Button: focus on a side, step toward it, go back to the center, or mute it.
- Names, colors, ready-made color pairs, background, and which apps count as friends or are left
  alone.
