# One balance for all dials and buttons

App volumes are global to Windows, so two controls with separate balances would fight over the same
apps. The balance, the app lists, the names and the colors are therefore stored once for the whole
plugin, and every control shows the same state. Only what a button does is stored per button.

The plugin owns the stored balance and the settings panels own the options. A panel's copy of the
balance can be old, so the balance in its messages is ignored.
