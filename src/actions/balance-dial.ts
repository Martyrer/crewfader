import {
	type DialDownEvent,
	type DialRotateEvent,
	type FeedbackPayload,
	SingletonAction,
	streamDeck,
	type TouchTapEvent,
	type WillAppearEvent,
} from "@elgato/streamdeck";

import { center, toggleMute, turn } from "../balance";
import { drawDial } from "../dial-face";
import { change, type MixerReady } from "../mixer";
import { toDataUrl } from "../svg";
import { REDRAW_INTERVAL, throttle } from "../throttle";

const STRIP_MIDDLE = 100;

type Drawable = { setFeedback(feedback: FeedbackPayload): Promise<void> };

export class BalanceDial extends SingletonAction {
	override readonly manifestId = "com.martyrer.voice-balance.dial";

	/** Redraws every dial that is on screen. */
	readonly redraw = throttle(() => {
		for (const action of this.actions) {
			if (action.isDial()) this.#draw(action).catch(logError);
		}
	}, REDRAW_INTERVAL);

	constructor(private readonly ready: MixerReady) {
		super();
	}

	override async onWillAppear({ action }: WillAppearEvent): Promise<void> {
		if (!action.isDial()) return;
		if (await this.ready) await this.#draw(action);
		else await action.showAlert();
	}

	override async onDialRotate({ action, payload }: DialRotateEvent): Promise<void> {
		await change(this.ready, action, (balance, { step }) => turn(balance, payload.ticks * step));
	}

	override async onDialDown({ action }: DialDownEvent): Promise<void> {
		await change(this.ready, action, center);
	}

	override async onTouchTap({ action, payload }: TouchTapEvent): Promise<void> {
		const side = payload.tapPos[0] < STRIP_MIDDLE ? "friends" : "content";
		await change(this.ready, action, (balance) => toggleMute(balance, side));
	}

	async #draw(action: Drawable): Promise<void> {
		const mixer = await this.ready;
		if (!mixer) return;
		await action.setFeedback({ face: toDataUrl(drawDial(mixer.balance, mixer.settings)) });
	}
}

function logError(error: unknown): void {
	streamDeck.logger.error("Could not update the touch strip.", error);
}
