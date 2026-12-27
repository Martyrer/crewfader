import { type Balance, CENTER, shareOf, type Side } from "./balance";
import type { Settings } from "./settings";
import { bar, document, fade, mix, MUTED_COLOR, shorten, speaker, text } from "./svg";

/** One tick per default click, so the needle always lands on one. */
const TICKS = 21;
const FIRST_TICK = 16;
const TICK_GAP = 8.4;
const BASELINE = 84;

/** Draws the 200 × 100 touch strip area above the dial. */
export function drawDial(balance: Balance, settings: Settings): string {
	const position = (balance.share / 100) * (TICKS - 1);
	const needle = FIRST_TICK + position * TICK_GAP;
	const { backgroundColor, backgroundOpacity } = settings;
	return document(
		200,
		100,
		`<rect width="200" height="100" fill="${backgroundColor}" opacity="${backgroundOpacity / 100}"/>`,
		...Array.from({ length: TICKS }, (_, index) => drawTick(index, position, balance, settings)),
		bar(needle, 48.5, 8, 43, "#000000", 0.5),
		bar(needle, 50, 5, 40, needleColor(balance.share, balance, settings)),
		drawSide("friends", balance, settings),
		drawSide("content", balance, settings),
		text(status(balance, settings), { x: 100, y: 26, size: 13, color: "#f0f1f5", outline: true }),
	);
}

/** White in the center, and closer to a side's color the further the balance leans to it. */
export function needleColor(share: number, { muted }: Balance, settings: Settings): string {
	const side = share < CENTER ? "friends" : "content";
	const color = muted[side] ? MUTED_COLOR : settings[`${side}Color`];
	return mix("#ffffff", color, Math.abs(share - CENTER) / CENTER);
}

/** How strongly a side's color shows. It fades in as the side gains, and out as it loses. */
export function strength(share: number): number {
	return 0.15 + 0.85 * Math.min(1, share / 60);
}

function drawTick(index: number, position: number, balance: Balance, settings: Settings): string {
	// The needle covers the ticks right next to it.
	if (Math.abs(index - position) * TICK_GAP < 6) return "";

	const x = FIRST_TICK + index * TICK_GAP;
	const height = 14 + 16 * Math.exp(-((index - position) ** 2) / 9);
	const middle = (TICKS - 1) / 2;
	const color =
		index === middle
			? "#d5d7e0"
			: sideColor(index < middle ? "friends" : "content", balance, settings);
	return (
		bar(x, BASELINE - height - 1, 6, height + 2, "#000000", 0.45) +
		bar(x, BASELINE - height, 4, height, color)
	);
}

function drawSide(side: Side, balance: Balance, settings: Settings): string {
	const left = side === "friends";
	if (balance.muted[side]) return speaker(left ? 13 : 162, 17, 1, "#c3c6d0", true);
	const share = shareOf(balance, side);
	return text(String(share), {
		x: left ? 11 : 189,
		y: 42,
		size: 34,
		color: fade(settings[`${side}Color`], Math.max(0.55, strength(share))),
		anchor: left ? "start" : "end",
		outline: true,
	});
}

function sideColor(side: Side, balance: Balance, settings: Settings): string {
	if (balance.muted[side]) return fade(MUTED_COLOR, 0.3);
	return fade(settings[`${side}Color`], strength(shareOf(balance, side)));
}

/** Names the side in front, since the numbers alone do not say which is which. */
function status({ muted, share }: Balance, settings: Settings): string {
	if (muted.friends && muted.content) return "All muted";
	if (muted.friends || muted.content) return "Muted";
	if (share === CENTER) return "Even";
	return shorten(share > CENTER ? settings.contentLabel : settings.friendsLabel, 11);
}
