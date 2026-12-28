import { isDeepStrictEqual } from "node:util";
import { streamDeck } from "@elgato/streamdeck";

import { BalanceDial } from "./actions/balance-dial";
import { BalanceKey } from "./actions/balance-key";
import { addVoiceApps, appOptions } from "./apps";
import { openAudio } from "./audio";
import { Mixer } from "./mixer";
import { DEFAULT_SETTINGS, parseBalance, parseSettings } from "./settings";
import { throttle } from "./throttle";

/** Turning the dial saves its position, but not on every single click. */
const SAVE_INTERVAL = 250;

const { logger, settings, ui } = streamDeck;
const { promise: ready, resolve: setReady } = Promise.withResolvers<Mixer | undefined>();

const dial = new BalanceDial(ready);
const key = new BalanceKey(ready);
streamDeck.actions.registerAction(dial);
streamDeck.actions.registerAction(key);

/** As the settings panels wrote it, so that saving the balance never changes what is being typed. */
let stored: Awaited<ReturnType<typeof settings.getGlobalSettings>>;

const save = throttle(() => {
	settings.setGlobalSettings(stored).catch((error) => logger.error("Could not save.", error));
}, SAVE_INTERVAL);

function redraw(): void {
	dial.redraw();
	key.redraw();
}

settings.onDidReceiveGlobalSettings((ev) => {
	void ready.then((mixer) => {
		if (!mixer) return;
		stored = { ...ev.settings, balance: mixer.balance };
		mixer.settings = parseSettings(stored);
		redraw();
		// The panel owns the options, but its copy of the balance may be old.
		if (!isDeepStrictEqual(ev.settings.balance, mixer.balance)) save();
	});
});

// Fills the app lists in the settings panels.
ui.onSendToPlugin(({ payload }) => {
	const isRequest = typeof payload === "object" && payload !== null && "event" in payload;
	if (!isRequest || payload.event !== "getApps") return;
	ready
		.then(async (mixer) => {
			if (mixer) await saveVoiceApps(mixer);
			const items = appOptions(mixer?.audio.apps() ?? [], parseSettings(stored));
			return ui.sendToPropertyInspector({ event: "getApps", items });
		})
		.catch((error) => logger.error("Could not send the app list.", error));
});

/** Has to be saved before the panel gets the app list, or its next change would undo this. */
async function saveVoiceApps(mixer: Mixer): Promise<void> {
	const next = addVoiceApps(mixer.audio.apps(), mixer.settings);
	if (isDeepStrictEqual(next, mixer.settings)) return;
	mixer.settings = next;
	const { friendsApps, knownVoiceApps } = next;
	stored = { ...stored, friendsApps, knownVoiceApps };
	await settings.setGlobalSettings(stored);
}

await streamDeck.connect();
const { plugin, application } = streamDeck.info;
logger.info(`Started ${plugin.version} on Stream Deck ${application.version}.`);
const saved = await settings.getGlobalSettings();
const balance = parseBalance(saved.balance);
// Stored once at the start, so the settings panels can show the defaults.
stored = { ...DEFAULT_SETTINGS, ...saved, balance };
save();
setReady(openMixer());

function openMixer(): Mixer | undefined {
	try {
		const audio = openAudio((message) => logger.error(message));
		// Leaves every app at its own level when Stream Deck stops the plugin.
		process.once("exit", () => {
			try {
				audio.close();
				logger.info("Stopped. Every app is back at its own level.");
			} catch (error) {
				logger.error("Stopped, but an app may still be quieter than its own level.", error);
			}
		});
		const mixer: Mixer = new Mixer(audio, balance, parseSettings(stored), () => {
			stored = { ...stored, balance: mixer.balance };
			redraw();
			save();
		});
		return mixer;
	} catch (error) {
		logger.error("Could not open Windows audio.", error);
		return undefined;
	}
}
