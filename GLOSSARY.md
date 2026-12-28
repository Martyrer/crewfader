# CrewFader

Balances what a person hears on Windows between the people they talk to and everything else, from a
Stream Deck.

## Language

### Sound

**Friends**:
The side made of **Voice apps** and any other app the user picked.
_Avoid_: Chat, party, voice channel

**Voice app**:
An app that is mainly for talking and that the plugin knows, such as Discord or Zoom. It starts as one
of the **Friends**, until the user removes it.
_Avoid_: Comms app, chat app

**Content**:
The side made of every app that is neither **Friends** nor **Left alone**, such as games, videos,
music and Windows system sounds.
_Avoid_: Game, media, system

**Side**:
Either **Friends** (left) or **Content** (right). The user can rename a side without changing what
it holds.
_Avoid_: Channel, group

**Left alone**:
An app whose volume the plugin never changes, because the user chose so or because it is a **Mixer
app**.
_Avoid_: Excluded, blocked, muted

**Mixer app**:
An app that replays sound from other apps already mixed together, such as Wave Link or Voicemeeter.
Always **Left alone**.
_Avoid_: Virtual device

**Own level**:
The volume the user gave an app in Windows. The plugin scales it and never changes it.
_Avoid_: Original volume, base volume

### Balance

**Balance**:
The one position between **Friends** and **Content** that every dial and button shows and moves,
together with which sides are **Muted**.
_Avoid_: Mix, crossfade, ratio

**Share**:
A side's part of the **Balance**, from 0 to 100. The two shares always add up to 100. A share is not
a volume.
_Avoid_: Volume, percentage

**Center**:
The **Balance** where both shares are 50 and every app that is not **Muted** plays at its **Own
level**.
_Avoid_: Reset, default, neutral

**Level**:
How loud a side plays compared with its apps' **Own level**, from silent to unchanged.
_Avoid_: Volume, gain

**Muted**:
A side that is silent whatever its **Share** is. Its share is kept for when it is unmuted.

### Controls

**Balance Dial**:
The control for a Stream Deck knob and the touch strip above it.

**Balance Button**:
The control for a regular key. Each one does one **Focus**, **Step**, center or mute.
_Avoid_: Shortcut, preset

**Focus**:
A jump that gives one side a chosen **Share** of more than 50.
_Avoid_: Preset, solo

**Step**:
A small move of the **Balance** toward one side.
_Avoid_: Nudge, increment

**Color pair**:
A ready-made color for each side, chosen to be told apart at a glance and with color blindness.
_Avoid_: Theme, palette
