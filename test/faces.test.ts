import { expect, test } from "bun:test";

import type { Balance } from "../src/balance";
import { parseButton } from "../src/button";
import { drawDial } from "../src/dial-face";
import { drawKey } from "../src/key-face";
import { DEFAULT_SETTINGS } from "../src/settings";
import { MUTED_COLOR } from "../src/svg";

const { friendsColor, contentColor } = DEFAULT_SETTINGS;

const at = (share: number, friends = false, content = false): Balance => ({
	share,
	muted: { friends, content },
});
const dial = (balance: Balance, settings = {}) =>
	read(drawDial(balance, { ...DEFAULT_SETTINGS, ...settings }));
const key = (task: string, balance: Balance, settings = {}) =>
	read(drawKey(parseButton({ task }), balance, { ...DEFAULT_SETTINGS, ...settings }));

/** What a person sees: the words, the bars from left to right, and the needle. */
function read(svg: string) {
	const texts = [...svg.matchAll(/<text x="(\d+)"[^>]* fill="(#\w+)">([^<]*)</g)].map(
		([, x, color, value]) => ({ x: Number(x), color: color!, value: value! }),
	);
	const bars = [
		...svg.matchAll(/<rect x="([\d.]+)"[^>]* width="([\d.]+)"[^>]* fill="(#\w+)"/g),
	].map(([, x, width, color]) => ({ x: Number(x) + Number(width) / 2, width, color: color! }));
	const needle = bars.find(({ width }) => width === "5") ?? { x: Number.NaN, color: "" };
	return {
		svg,
		texts,
		words: texts.map(({ value }) => value),
		bars,
		needle: needle.x,
		needleColor: needle.color,
	};
}

const brightness = (color: string) => Number.parseInt(color.slice(1, 3), 16);

test.each([
	{ balance: at(50), words: ["50", "50", "Even"] },
	{ balance: at(70), words: ["30", "70", "Content"] },
	{ balance: at(15), words: ["85", "15", "Friends"] },
	{ balance: at(70, true), words: ["70", "Muted"] },
	{ balance: at(70, false, true), words: ["30", "Muted"] },
	{ balance: at(70, true, true), words: ["All muted"] },
])("the dial says $words", ({ balance, words }) => {
	expect(dial(balance).words).toEqual([...words]);
});

test("friends are on the left and content on the right", () => {
	const { texts, bars, needle } = dial(at(10));
	expect(texts.find(({ value }) => value === "90")?.x).toBeLessThan(100);
	expect(texts.find(({ value }) => value === "10")?.x).toBeGreaterThan(100);
	expect(needle).toBeLessThan(100);
	expect(dial(at(90)).needle).toBeGreaterThan(100);
	const friends = bars.filter(({ color }) => color === friendsColor);
	expect(friends.length).toBeGreaterThan(3);
	expect(friends.every(({ x }) => x < 100)).toBe(true);
});

test.each([
	{ balance: at(50), color: "#ffffff" },
	{ balance: at(25), color: "#c2c9ff" },
	{ balance: at(0), color: friendsColor },
	{ balance: at(100), color: contentColor },
	{ balance: at(100, false, true), color: MUTED_COLOR },
])("the needle takes on the color of the side it leans to: $color", ({ balance, color }) => {
	expect(dial(balance).needleColor).toBe(color);
});

test("a focus button's needle has the color it will have on the dial", () => {
	expect(key("focus-content", at(50)).needleColor).toBe(dial(at(80)).needleColor);
	expect(key("center", at(80)).needleColor).toBe("#ffffff");
});

test("a side fades out as it loses, but its number stays readable", () => {
	const firstBar = (share: number) =>
		dial(at(share)).bars.find(({ width }) => width === "4")!.color;
	const shades = [40, 60, 80, 100].map((share) => brightness(firstBar(share)));
	expect(shades).toEqual([...shades].sort((a, b) => b - a));
	expect(new Set(shades).size).toBe(4);
	expect(brightness(dial(at(100)).texts[0]!.color)).toBeGreaterThan(shades[3]! + 20);
});

test("a muted side has no color", () => {
	expect(dial(at(20)).svg).toContain(friendsColor);
	expect(dial(at(20, true)).svg).not.toContain(friendsColor);
});

test("the background is the chosen one, and words have a dark edge on top of it", () => {
	const { svg } = dial(at(50), { backgroundColor: "#102030", backgroundOpacity: 40 });
	expect(svg).toContain(`fill="#102030" opacity="0.4"`);
	expect(svg).toMatch(/stroke="#000000"[^>]*>Even</);
});

test("any chosen color gives valid colors", () => {
	const { svg } = dial(at(90), { friendsColor: "#000000", contentColor: "#00ff0a" });
	expect(svg).toContain("#00ff0a");
	for (const [, color] of svg.matchAll(/fill="(#[^"]*)"/g)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
});

test("a long name is shortened without cutting an emoji in half", () => {
	expect(dial(at(60), { contentLabel: "Friends 🎧🎮 Hi" }).words).toContain("Friends 🎧🎮…");
});

test("a name cannot break the image", () => {
	const settings = { contentLabel: `<b>&"` };
	expect(dial(at(60), settings).words).toContain("&#60;b&#62;&#38;&#34;");
	expect(key("mute-content", at(60), settings).words).toEqual(["&#60;b&#62;&#38;&#34;"]);
});

test.each([
	{ task: "focus-friends", words: ["Friends"] },
	{ task: "focus-content", words: ["Content"] },
	{ task: "step-friends", words: ["65", "Friends"] },
	{ task: "step-content", words: ["35", "Content"] },
	{ task: "center", words: ["Center"] },
	{ task: "mute-content", words: ["Content"] },
])("the $task button says $words", ({ task, words }) => {
	expect(key(task, at(35)).words).toEqual([...words]);
});

test("a button lights up in its color while it is on", () => {
	const light = `fill="${contentColor}" opacity="0.22"`;
	expect(key("focus-content", at(80)).svg).toContain(light);
	expect(key("focus-content", at(50)).svg).not.toContain(light);
});

test("a button points to its side", () => {
	expect(key("focus-friends", at(50)).needle).toBeLessThan(36);
	expect(key("focus-content", at(50)).needle).toBeGreaterThan(36);
	const arrow = (task: string) => Number(/<path d="M(\d+)/.exec(key(task, at(50)).svg)?.[1]);
	expect(arrow("step-friends")).toBeLessThan(36);
	expect(arrow("step-content")).toBeGreaterThan(36);
});

test("a muted side is crossed out on its mute button, and grey on its step button", () => {
	const speaker = (balance: Balance) => key("mute-friends", balance).svg.match(/<path d="[^"]*"/g);
	expect(speaker(at(50, true))).not.toEqual(speaker(at(50)));
	expect(key("step-friends", at(20)).svg).toContain(friendsColor);
	expect(key("step-friends", at(20, true)).svg).not.toContain(friendsColor);
});
