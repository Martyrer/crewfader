# Known voice apps start as friends, everything else is content

Content is defined by exclusion, so a new game or player works the first time it makes a sound. Asking
the user to list content apps would be more predictable, but every new app would silently ignore the
dial until it was added. Apps that must not change can be left alone in settings.

A short built-in list of voice apps counts as friends from their first sound. Settings do not show the
ones that were never found, since most people have only one or two of them. The first time a settings
panel finds one with sound, it is saved as a normal friends app. After that only the user decides about
it: it stays while it is closed, and does not come back once removed. Showing only the voice apps with
sound right now would need no storage, but they would come and go with every call.

The list has only apps that are mainly for talking. Telegram, WhatsApp and Steam can also make calls,
but they play videos or store sounds too, so the user adds those.

Mixer apps are always left alone, whatever the user picks. They replay friends and content already
mixed together, so scaling them would apply the balance twice.
