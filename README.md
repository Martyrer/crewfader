# CrewFader

Balance your friends' voices against everything else you hear, with one Stream Deck dial or a few
buttons.

![The dial at 30 friends and 70 content, next to four buttons](.github/readme/hero.png)

- **One control for both sides.** Turn toward your friends and the game gets quieter. Turn toward the
  game and your friends do.
- **Your own levels stay.** In the center, every app plays exactly as loud as you set it.
- **Works with new apps by itself.** Voice apps count as friends, and every other app as content.
- **Yours to style.** Pick a color pair or your own colors, names and background.

## Install

Needs Windows 10 or later and Stream Deck 7.1 or later.

Download the `.streamDeckPlugin` file from the
[latest release](https://github.com/Martyrer/crewfader/releases/latest) and open it.
CrewFader is not on the Elgato Marketplace yet.

## Use

**Balance Dial**, for a Stream Deck with dials:

| Control            | What it does                            |
| ------------------ | --------------------------------------- |
| Turn               | Favor friends (left) or content (right) |
| Press              | Back to the center                      |
| Tap the left half  | Mute or unmute friends                  |
| Tap the right half | Mute or unmute content                  |

**Balance Button**, for any Stream Deck, does one of these:

- **Focus** jumps to a balance you choose. Press again to go back to the center.
- **Step** moves the balance a little toward one side, and shows where it is now.
- **Center** goes back to the middle.
- **Mute** silences one side. Press again to undo it.

Without a dial, a step button for each side and a center button do the same job.

Discord, Vesktop, TeamSpeak, Mumble, Zoom, Slack, Microsoft Teams and Webex are friends from the start.
In the settings of any dial or button, choose which other apps are friends and which to leave alone. An
app is listed once it has played a sound.

## Good to know

- Mixer apps such as Wave Link and Voicemeeter are always left alone, because they replay friends and
  content already mixed together. If you use another app like that, set it to
  "Leave alone".
- Discord in a browser tab counts as part of the browser.
- Recordings and streams of your desktop sound follow the balance too.
- Nothing is sent to the internet.

## Before you uninstall

Go back to the center and quit Stream Deck first. That gives every app its own level back.

If an app stays quiet although the Volume Mixer shows its usual level, start Stream Deck again and play
something in that app. This can happen after a crash or a Windows shutdown with the balance off center.
[Why](docs/adr/0001-scale-the-hidden-volume.md)

## Contributing

Bug reports and small fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
