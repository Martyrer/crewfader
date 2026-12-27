import { expect, test } from "bun:test";

import { type Balance, center, levelOf, toggleMute, turn } from "../src/balance";

const at = (share: number): Balance => ({ share, muted: { friends: false, content: false } });

test.each([
	{ share: 0, friends: 1, content: 0 },
	{ share: 25, friends: 1, content: 0.25 },
	{ share: 50, friends: 1, content: 1 },
	{ share: 75, friends: 0.25, content: 1 },
	{ share: 100, friends: 0, content: 1 },
])("at share $share only the losing side is lowered", ({ share, friends, content }) => {
	expect(levelOf(at(share), "friends")).toBe(friends);
	expect(levelOf(at(share), "content")).toBe(content);
});

test.each([
	{ from: 50, by: 15, to: 65 },
	{ from: 45, by: 15, to: 50, why: "stops at the center" },
	{ from: 55, by: -15, to: 50, why: "stops at the center" },
	{ from: 95, by: 25, to: 100, why: "stops at the end" },
	{ from: 5, by: -25, to: 0, why: "stops at the end" },
])("turning $by from $from gives $to", ({ from, by, to }) => {
	expect(turn(at(from), by).share).toBe(to);
});

test("muting is separate for each side and from the position", () => {
	const one = toggleMute(at(70), "content");
	expect(levelOf(one, "content")).toBe(0);
	expect(levelOf(one, "friends")).toBeCloseTo(0.36);
	const both = toggleMute(one, "friends");
	expect(both.muted).toEqual({ friends: true, content: true });
	expect(center(both)).toEqual({ ...both, share: 50 });
	expect(toggleMute(both, "content")).toEqual(toggleMute(at(70), "friends"));
});
