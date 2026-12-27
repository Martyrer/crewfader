import { createRequire } from "node:module";

export type AudioApp = { id: string; name: string };

/** The Rust module in `native/`. */
export interface AudioEngine {
	setRules(friends: string[], leftAlone: string[]): void;
	setLevels(friends: number, content: number): void;
	apps(): AudioApp[];
	/** Whether Windows lets us read its audio devices right now. It keeps trying when not. */
	isWorking(): boolean;
	/** Gives every app its own level back. Throws if one could not be. */
	close(): void;
}

type Native = { AudioEngine: new (onError: (message: string) => void) => AudioEngine };

/** Throws if Windows audio cannot be opened. `onError` hears about later problems. */
export function openAudio(onError: (message: string) => void): AudioEngine {
	const load = createRequire(import.meta.url);
	const native = load("./voice-balance-audio.node") as Native;
	return new native.AudioEngine(onError);
}
