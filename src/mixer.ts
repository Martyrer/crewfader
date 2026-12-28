import { friendsOf } from "./apps";
import type { AudioEngine } from "./audio";
import { type Balance, levelOf } from "./balance";
import type { Settings } from "./settings";

/** Holds the one balance that every dial and button shows, and keeps the audio in step with it. */
export class Mixer {
	#balance: Balance;
	#settings: Settings;

	constructor(
		readonly audio: AudioEngine,
		balance: Balance,
		settings: Settings,
		private readonly onBalanceChange: () => void,
	) {
		this.#balance = balance;
		this.#settings = settings;
		this.#applyRules();
		this.#applyLevels();
	}

	get balance(): Balance {
		return this.#balance;
	}

	set balance(balance: Balance) {
		this.#balance = balance;
		this.#applyLevels();
		this.onBalanceChange();
	}

	get settings(): Settings {
		return this.#settings;
	}

	set settings(settings: Settings) {
		this.#settings = settings;
		this.#applyRules();
	}

	#applyRules(): void {
		this.audio.setRules(friendsOf(this.#settings), this.#settings.leftAloneApps);
	}

	#applyLevels(): void {
		this.audio.setLevels(levelOf(this.#balance, "friends"), levelOf(this.#balance, "content"));
	}
}

/** The mixer once audio is open, or undefined if Windows audio could not be opened. */
export type MixerReady = Promise<Mixer | undefined>;

type Control = { showAlert(): Promise<void> };

/** Changes the balance, and warns on the control that was used if no sound follows it. */
export async function change(
	ready: MixerReady,
	control: Control,
	next: (balance: Balance, settings: Settings) => Balance,
): Promise<void> {
	const mixer = await ready;
	if (mixer) mixer.balance = next(mixer.balance, mixer.settings);
	if (!mixer?.audio.isWorking()) await control.showAlert();
}
