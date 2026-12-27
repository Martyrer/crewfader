import { type Balance, CENTER, center, shareOf, type Side, toggleMute, turn } from "./balance";
import { number } from "./settings";

const TASKS = [
	"focus-friends",
	"focus-content",
	"step-friends",
	"step-content",
	"center",
	"mute-friends",
	"mute-content",
] as const;

export type Task = (typeof TASKS)[number];

/** The settings of one button. */
export type Button = {
	task: Task;
	/** The share a focus button gives its side. */
	focus: number;
	/** How far a step button moves the balance. */
	step: number;
};

export function parseButton(stored: Partial<Record<keyof Button, unknown>>): Button {
	const focus = Math.round(number(stored.focus));
	const step = number(stored.step);
	return {
		task: TASKS.find((task) => task === stored.task) ?? "focus-friends",
		focus: focus > CENTER && focus <= 100 ? focus : 80,
		step: step >= 1 && step <= 25 ? Math.round(step) : 5,
	};
}

export function kindOf(task: Task): "focus" | "step" | "center" | "mute" {
	return task.split("-")[0] as "focus" | "step" | "center" | "mute";
}

export function sideOf(task: Task): Side | undefined {
	if (task === "center") return undefined;
	return task.endsWith("friends") ? "friends" : "content";
}

/** Whether the button's effect is on now. A step has no lasting effect of its own. */
export function isActive({ task, focus }: Button, balance: Balance): boolean {
	const side = sideOf(task);
	if (!side) return balance.share === CENTER;
	if (kindOf(task) === "step") return false;
	return kindOf(task) === "mute" ? balance.muted[side] : shareOf(balance, side) === focus;
}

/** Pressing an active focus or mute button again undoes it. */
export function press(button: Button, balance: Balance): Balance {
	const { task, focus, step } = button;
	const side = sideOf(task);
	if (!side) return center(balance);
	if (kindOf(task) === "mute") return toggleMute(balance, side);
	if (kindOf(task) === "step") return turn(balance, side === "content" ? step : -step);
	if (isActive(button, balance)) return center(balance);
	return { ...balance, share: side === "content" ? focus : 100 - focus };
}
