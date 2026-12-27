# Security policy

Voice Balance ships a native module that runs inside the Stream Deck plugin process and changes the
volume of other apps, including the volume Windows saved for them in the current user's registry. It
runs without administrator rights, connects only to the local Stream Deck app, and sends nothing to
the internet.

## Reporting a vulnerability

Use GitHub's private reporting: the **Security** tab of this repository, then **Report a
vulnerability**. Please do not open a public issue. Include the plugin version, the steps to reproduce
the problem, and what an attacker could do.

## Supported versions

Only the latest release gets security fixes.
