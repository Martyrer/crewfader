import { expect, test } from "bun:test";

import { turn } from "../src/balance";
import { change, Mixer } from "../src/mixer";
import { DEFAULT_SETTINGS } from "../src/settings";

/** Records what a real audio engine would be told. */
function setUp(isWorking = true) {
	const heard = { rules: [] as string[][], levels: [] as number[], changes: 0, alerts: 0 };
	const audio = {
		setRules: (...rules: string[][]) => void (heard.rules = rules),
		setLevels: (...levels: number[]) => void (heard.levels = levels),
		apps: () => [],
		isWorking: () => isWorking,
		close: () => {},
	};
	const settings = { ...DEFAULT_SETTINGS, friendsApps: ["chat.exe"], leftAloneApps: ["obs64.exe"] };
	const balance = { share: 75, muted: { friends: false, content: false } };
	const mixer = new Mixer(audio, balance, settings, () => void heard.changes++);
	const control = { showAlert: () => Promise.resolve(void heard.alerts++) };
	return { mixer, control, heard };
}

test("the saved balance and app choices apply from the start", () => {
	const { heard } = setUp();
	expect(heard.rules[0]).toContain("chat.exe");
	expect(heard.rules[1]).toEqual(["obs64.exe"]);
	expect(heard.levels).toEqual([0.25, 1]);
});

test("a control changes the sound, and the change is shown and saved", async () => {
	const { mixer, control, heard } = setUp();
	await change(Promise.resolve(mixer), control, (balance, { step }) => turn(balance, step * 5));
	expect(mixer.balance.share).toBe(100);
	expect(heard).toMatchObject({ levels: [0, 1], changes: 1, alerts: 0 });
});

test("changed app choices apply at once", () => {
	const { mixer, heard } = setUp();
	mixer.settings = { ...mixer.settings, friendsApps: [], leftAloneApps: [] };
	expect(heard.rules[0]).not.toContain("chat.exe");
	expect(heard.rules[1]).toEqual([]);
});

test("a control warns while Windows audio cannot be read, and keeps the change for later", async () => {
	const { mixer, control, heard } = setUp(false);
	await change(Promise.resolve(mixer), control, (balance) => turn(balance, 25));
	expect(heard.alerts).toBe(1);
	expect(mixer.balance.share).toBe(100);
});

test("a control warns when Windows audio could not be opened", async () => {
	const { control, heard } = setUp();
	await change(Promise.resolve(undefined), control, (balance) => balance);
	expect(heard.alerts).toBe(1);
});
