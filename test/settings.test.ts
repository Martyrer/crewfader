import { expect, test } from "bun:test";

import { addVoiceApps, appOptions, friendsOf } from "../src/apps";
import { DEFAULT_SETTINGS, parseBalance, parseSettings, type Settings } from "../src/settings";

test("every option that was chosen is kept, including an empty friends list", () => {
	const chosen: Settings = {
		step: 10,
		friendsLabel: "Squad",
		contentLabel: "Games",
		friendsApps: [],
		leftAloneApps: ["obs64.exe"],
		knownVoiceApps: ["zoom.exe"],
		friendsColor: "#5CB8ff",
		contentColor: "#ffe04d",
		backgroundColor: "#102030",
		backgroundOpacity: 100,
	};
	expect(parseSettings(chosen)).toEqual(chosen);
	// Settings panels store some numbers as text, and names as they are typed.
	expect(parseSettings({ ...chosen, step: "10", friendsLabel: " Squad " })).toEqual(chosen);
});

test.each([
	{},
	{ step: 0 },
	{ step: 26 },
	{ step: { toString: 1 } },
	{ friendsLabel: "  ", contentLabel: 7 },
	{ friendsApps: "discord.exe", leftAloneApps: null, knownVoiceApps: 1 },
	{ friendsColor: "red", contentColor: "#fff", backgroundColor: `#000000"/>` },
	{ backgroundOpacity: 900 },
	{ backgroundOpacity: null },
])("missing or damaged options become defaults: %j", (stored) => {
	expect(parseSettings(stored)).toEqual(DEFAULT_SETTINGS);
});

test("damaged entries are left out of an app list", () => {
	expect(parseSettings({ friendsApps: ["zoom.exe", 3, null] }).friendsApps).toEqual(["zoom.exe"]);
});

test.each([
	{ share: 0, muted: { friends: true, content: false } },
	{ share: 100, muted: { friends: false, content: true } },
])("a balance survives a restart: %j", (balance) => {
	expect(parseBalance(balance)).toEqual(balance);
});

test.each([
	{ stored: undefined, share: 50 },
	{ stored: { share: 400, muted: "yes" }, share: 50 },
	{ stored: { share: 70.2, muted: { friends: "yes", content: 1 } }, share: 70 },
])("a missing or damaged balance is repaired: %j", ({ stored, share }) => {
	expect(parseBalance(stored)).toEqual({ share, muted: { friends: false, content: false } });
});

test("the app list has the open apps by their own name, and chosen apps that are closed", () => {
	const settings = {
		...DEFAULT_SETTINGS,
		friendsApps: ["discord.exe", "zoom.exe"],
		leftAloneApps: ["obs64.exe"],
	};
	const running = [
		{ id: "zoom.exe", name: "Zoom Workplace" },
		{ id: "firefox.exe", name: "Firefox" },
	];
	expect(appOptions(running, settings)).toEqual([
		{ value: "discord.exe", label: "Discord" },
		{ value: "firefox.exe", label: "Firefox" },
		{ value: "obs64.exe", label: "obs64" },
		{ value: "zoom.exe", label: "Zoom Workplace" },
	]);
});

test("a voice app is a friend from its first sound, and stays one after it was found", () => {
	expect(friendsOf(DEFAULT_SETTINGS)).toContain("mumble.exe");
	const running = [
		{ id: "mumble.exe", name: "Mumble" },
		{ id: "game.exe", name: "Game" },
	];
	const found = addVoiceApps(running, DEFAULT_SETTINGS);
	expect(found.friendsApps).toEqual(["discord.exe", "mumble.exe"]);
	expect(addVoiceApps([], found)).toEqual(found);
	expect(addVoiceApps(running, found)).toEqual(found);
});

test("a voice app that the user removed does not come back", () => {
	const running = [{ id: "discord.exe", name: "Discord" }];
	const settings = addVoiceApps(running, { ...DEFAULT_SETTINGS, friendsApps: [] });
	expect(settings.friendsApps).toEqual([]);
	expect(friendsOf(settings)).not.toContain("discord.exe");
});

test("a voice app that was chosen before it was known can be removed too", () => {
	const chosen = { ...DEFAULT_SETTINGS, friendsApps: ["discordptb.exe"] };
	const removed = { ...addVoiceApps([], chosen), friendsApps: [] };
	expect(friendsOf(removed)).not.toContain("discordptb.exe");
});

test("a voice app that is left alone is not added to the friends", () => {
	const settings = { ...DEFAULT_SETTINGS, leftAloneApps: ["slack.exe"] };
	const running = [{ id: "slack.exe", name: "Slack" }];
	expect(addVoiceApps(running, settings).friendsApps).toEqual(["discord.exe"]);
});
