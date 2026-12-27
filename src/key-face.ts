import { type Balance, CENTER, shareOf, type Side } from "./balance";
import { needleColor, strength } from "./dial-face";
import type { Settings } from "./settings";
import { isActive, kindOf, type Button, sideOf } from "./button";
import { bar, document, fade, MUTED_COLOR, shorten, speaker, text } from "./svg";

const TICKS = 11;
const FIRST_TICK = 10;
const TICK_GAP = 5.2;
const QUIET = "#a4a7b3";

/** Draws a 72 × 72 button. It lights up while its effect is on. */
export function drawKey(button: Button, balance: Balance, settings: Settings): string {
	const side = sideOf(button.task);
	const active = isActive(button, balance);
	const color = side ? settings[`${side}Color`] : "#ffffff";
	const label = side ? settings[`${side}Label`] : "Center";
	return document(
		72,
		72,
		`<rect width="72" height="72" fill="#08090c"/>`,
		active ? `<rect width="72" height="72" fill="${color}" opacity="0.22"/>` : "",
		drawPicture(button, balance, settings, color),
		text(shorten(label, 9), { x: 36, y: 62, size: 13, color: active ? "#ffffff" : QUIET }),
	);
}

function drawPicture(button: Button, balance: Balance, settings: Settings, color: string): string {
	const side = sideOf(button.task);
	const kind = kindOf(button.task);
	if (side && kind === "mute") return speaker(17, 12, 1.5, color, balance.muted[side]);
	if (side && kind === "step") {
		const shown = balance.muted[side] ? MUTED_COLOR : color;
		return drawStep(side, shareOf(balance, side), shown);
	}
	return drawTarget(button, balance, settings);
}

/** The side's share now, with an arrow to where the button moves the balance. */
function drawStep(side: Side, share: number, color: string): string {
	const left = side === "friends";
	const arrow = left ? "M13 18l-6 9 6 9" : "M59 18l6 9-6 9";
	return [
		`<path d="${arrow}" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
		text(String(share), {
			x: left ? 41 : 31,
			y: 38,
			size: share === 100 ? 26 : 31,
			color: fade(color, Math.max(0.55, strength(share))),
		}),
	].join("");
}

/** A small copy of the dial's scale, with the needle where the button will put it. */
function drawTarget(button: Button, balance: Balance, settings: Settings): string {
	const side = sideOf(button.task);
	const focused = side === "content" ? button.focus : 100 - button.focus;
	const share = side ? focused : CENTER;
	const position = (share / 100) * (TICKS - 1);
	const middle = (TICKS - 1) / 2;
	const ticks = Array.from({ length: TICKS }, (_, index) => {
		if (Math.abs(index - position) * TICK_GAP < 4.5) return "";
		const height = 12 + 10 * Math.exp(-((index - position) ** 2) / 3);
		const color = index < middle ? settings.friendsColor : settings.contentColor;
		const inFront = !side || (side === "friends" ? index < middle : index > middle);
		const x = FIRST_TICK + index * TICK_GAP;
		if (index === middle) return bar(x, 40 - height, 3, height, "#ffffff", 0.6);
		return bar(x, 40 - height, 3, height, fade(color, inFront ? 1 : 0.25));
	});
	return [
		...ticks,
		bar(FIRST_TICK + position * TICK_GAP, 11, 5, 33, needleColor(share, balance, settings)),
	].join("");
}
