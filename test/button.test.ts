import { expect, test } from "bun:test";

import type { Balance } from "../src/balance";
import { isActive, parseButton, press } from "../src/button";

const at = (share: number): Balance => ({ share, muted: { friends: false, content: false } });

test.each([
	{ stored: {}, button: { task: "focus-friends", focus: 80, step: 5 } },
	{
		stored: { task: "nonsense", focus: 50.2, step: 0 },
		button: { task: "focus-friends", focus: 80, step: 5 },
	},
	{
		stored: { task: "mute-content", focus: 50.6, step: 2.4 },
		button: { task: "mute-content", focus: 51, step: 2 },
	},
	{
		stored: { task: "step-content", focus: "100", step: "10" },
		button: { task: "step-content", focus: 100, step: 10 },
	},
])("stored $stored is read as $button", ({ stored, button }) => {
	expect(parseButton(stored)).toEqual(button as ReturnType<typeof parseButton>);
});

test.each([
	{ task: "focus-friends", from: 50, to: 25 },
	{ task: "focus-content", from: 50, to: 75 },
	{ task: "focus-content", from: 10, to: 75 },
	{ task: "step-friends", from: 50, to: 40 },
	{ task: "step-content", from: 45, to: 50 },
	{ task: "center", from: 90, to: 50 },
])("$task moves the balance from $from to $to", ({ task, from, to }) => {
	expect(press(parseButton({ task, focus: 75, step: 10 }), at(from))).toEqual(at(to));
});

test.each(["focus-friends", "focus-content", "mute-friends", "mute-content"])(
	"%s is lit while on, and a second press undoes it",
	(task) => {
		const button = parseButton({ task });
		expect(isActive(button, at(50))).toBe(false);
		const on = press(button, at(50));
		expect(isActive(button, on)).toBe(true);
		expect(press(button, on)).toEqual(at(50));
	},
);

test("a center button is lit only in the center, and a step button never", () => {
	expect(isActive(parseButton({ task: "center" }), at(50))).toBe(true);
	expect(isActive(parseButton({ task: "center" }), at(55))).toBe(false);
	expect(isActive(parseButton({ task: "step-friends", focus: 80 }), at(20))).toBe(false);
});
