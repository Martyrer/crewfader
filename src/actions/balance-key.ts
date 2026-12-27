import {
	type DidReceiveSettingsEvent,
	type KeyAction,
	type KeyDownEvent,
	SingletonAction,
	streamDeck,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";

import { type Button, parseButton, press } from "../button";
import { drawKey } from "../key-face";
import { change, type MixerReady } from "../mixer";
import { toDataUrl } from "../svg";
import { REDRAW_INTERVAL, throttle } from "../throttle";

type Stored = Partial<Button>;

export class BalanceKey extends SingletonAction<Stored> {
	override readonly manifestId = "com.martyrer.voice-balance.key";

	/** What each button on screen does. */
	readonly #buttons = new Map<string, Button>();

	/** Redraws every button that is on screen. */
	readonly redraw = throttle(() => {
		for (const action of this.actions) {
			if (action.isKey()) this.#draw(action).catch(logError);
		}
	}, REDRAW_INTERVAL);

	constructor(private readonly ready: MixerReady) {
		super();
	}

	override async onWillAppear({ action, payload }: WillAppearEvent<Stored>): Promise<void> {
		if (!action.isKey()) return;
		this.#buttons.set(action.id, parseButton(payload.settings));
		if (await this.ready) await this.#draw(action);
		else await action.showAlert();
	}

	override onWillDisappear({ action }: WillDisappearEvent<Stored>): void {
		this.#buttons.delete(action.id);
	}

	override onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent<Stored>): void {
		this.#buttons.set(action.id, parseButton(payload.settings));
		this.redraw();
	}

	override async onKeyDown({ action, payload }: KeyDownEvent<Stored>): Promise<void> {
		await change(this.ready, action, (balance) => press(parseButton(payload.settings), balance));
	}

	async #draw(action: KeyAction<Stored>): Promise<void> {
		const mixer = await this.ready;
		const button = this.#buttons.get(action.id);
		if (!mixer || !button) return;
		await action.setImage(toDataUrl(drawKey(button, mixer.balance, mixer.settings)));
	}
}

function logError(error: unknown): void {
	streamDeck.logger.error("Could not update a button.", error);
}
