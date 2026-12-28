import { type Balance, CENTER } from "./balance";

export type Settings = {
	step: number;
	friendsLabel: string;
	contentLabel: string;
	friendsApps: string[];
	leftAloneApps: string[];
	/** Voice apps that were added to the friends once. The app lists decide about them now. */
	knownVoiceApps: string[];
	friendsColor: string;
	contentColor: string;
	backgroundColor: string;
	/** From 0 (see-through) to 100 (solid). */
	backgroundOpacity: number;
};

export const DEFAULT_SETTINGS: Settings = {
	step: 5,
	friendsLabel: "Friends",
	contentLabel: "Content",
	friendsApps: ["discord.exe"],
	leftAloneApps: [],
	knownVoiceApps: ["discord.exe"],
	friendsColor: "#8593ff",
	contentColor: "#ffae35",
	backgroundColor: "#08090c",
	backgroundOpacity: 0,
};

/** Reads stored settings. Anything missing or damaged falls back to its default. */
export function parseSettings(stored: Record<string, unknown>): Settings {
	const step = number(stored.step);
	const opacity = number(stored.backgroundOpacity);
	return {
		step: step >= 1 && step <= 25 ? Math.round(step) : DEFAULT_SETTINGS.step,
		friendsLabel: text(stored.friendsLabel) ?? DEFAULT_SETTINGS.friendsLabel,
		contentLabel: text(stored.contentLabel) ?? DEFAULT_SETTINGS.contentLabel,
		friendsApps: strings(stored.friendsApps) ?? DEFAULT_SETTINGS.friendsApps,
		leftAloneApps: strings(stored.leftAloneApps) ?? DEFAULT_SETTINGS.leftAloneApps,
		knownVoiceApps: strings(stored.knownVoiceApps) ?? DEFAULT_SETTINGS.knownVoiceApps,
		friendsColor: color(stored.friendsColor) ?? DEFAULT_SETTINGS.friendsColor,
		contentColor: color(stored.contentColor) ?? DEFAULT_SETTINGS.contentColor,
		backgroundColor: color(stored.backgroundColor) ?? DEFAULT_SETTINGS.backgroundColor,
		backgroundOpacity:
			opacity >= 0 && opacity <= 100 ? opacity : DEFAULT_SETTINGS.backgroundOpacity,
	};
}

export function parseBalance(stored: unknown): Balance {
	const { share, muted } = record(stored);
	const { friends, content } = record(muted);
	const valid = typeof share === "number" && share >= 0 && share <= 100;
	return {
		share: valid ? Math.round(share) : CENTER,
		muted: { friends: friends === true, content: content === true },
	};
}

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null ? { ...value } : {};
}

function text(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function color(value: unknown): string | undefined {
	return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

function strings(value: unknown): string[] | undefined {
	return Array.isArray(value) ? value.filter((item) => typeof item === "string") : undefined;
}

/** Settings panels store some numbers as text. Anything else is not a number. */
export function number(value: unknown): number {
	return typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
}
