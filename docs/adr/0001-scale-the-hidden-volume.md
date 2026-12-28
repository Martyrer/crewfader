# Scale the hidden volume, not the Volume Mixer slider

Windows multiplies two volumes for each audio session: the slider in the Volume Mixer
(`ISimpleAudioVolume`) and a per-channel volume with no visible control (`IChannelAudioVolume`). We
only write the second one. The user's own level then never changes, so there is nothing to remember,
and nothing to reconcile when the user moves a slider while the balance is off center.

Windows saves both volumes when an app closes and uses them again the next time, also after a
restart. An app that closed while lowered would stay quiet without the plugin, and the Volume Mixer
would not show why. A closed app has no session to reset, so when the plugin stops we correct the
saved copy in the registry, for every app it lowered and on every device. Its place and layout are
undocumented. We only change entries of apps we lowered, and only if they look exactly as expected.

Stream Deck kills a plugin that takes about 0.3 seconds to stop. Finding the right entries among
thousands took most of that, so the plugin reads which app each entry belongs to when it starts.

## Considered Options

- **Move the slider and remember where it was.** Every change by the user would have to be told apart
  from our own, and an app that closed while lowered would have the same problem.
- **Reset the volume through the closed app's session.** Windows reports success, but we saw it keep the
  lowered value when it had already saved it.
- **Route apps through virtual audio devices.** Needs a driver and a new output device in every app.

## Consequences

- Stream Deck closing puts every app back, open or closed. Windows shutting down, restarting or signing
  out kills the plugin instead, like a crash does. Apps that were lowered then stay lowered until the
  plugin runs again and they play something.
- While the plugin runs, the saved copy stays lowered. That way an app that opens again starts at the
  lowered level, and not loud for a moment.
- An app that sets its own per-channel volume would have it overwritten. We know of none that do.
