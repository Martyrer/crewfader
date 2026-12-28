/**
 * Runs the built plugin against a simulated Stream Deck and real Windows audio.
 *
 * Only a silent test sound is balanced. It is played by a copy of PowerShell with a name of its own,
 * and every app that has sound when the test starts is left alone. An app that first makes a sound
 * during the test counts as content for that moment.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Glob, type ServerWebSocket, type Subprocess, spawn, spawnSync } from "bun";

const PLUGIN = resolve("com.martyrer.crewfader.sdPlugin");
const TEST_APP = "crewfader-test.exe";
const TEMP = mkdtempSync(join(tmpdir(), "crewfader-"));
/** With capitals, like Discord.exe. The plugin must not care. */
const TEST_APP_PATH = join(TEMP, "CrewFader-Test.exe");
const PROBE = join(TEMP, "volumes.exe");
const SOUND = join(TEMP, "silence.wav");
const DIAL = { action: "com.martyrer.crewfader.dial", context: "dial", device: "deck" };
const KEY = { action: "com.martyrer.crewfader.key", context: "key", device: "deck" };

/** Stream Deck kills a plugin that needs about 300 ms to stop, before its apps are all restored. */
const KILLED_AFTER = 200;

type Message = {
	event: string;
	id?: string;
	context?: string;
	payload?: Record<string, unknown> & { face?: string; image?: string };
};
type Volume = { app: string; slider: number; hidden: number };

const received: Message[] = [];
/** Warnings on any control. Windows audio works during the test, so there must be none. */
let warnings = 0;
let stored: Record<string, unknown>;
let socket: ServerWebSocket | undefined;
let sound: Subprocess | undefined;
let plugin: Subprocess | undefined;

const deck = Bun.serve({
	port: 0,
	fetch: (request, server) => (server.upgrade(request) ? undefined : new Response()),
	websocket: {
		open: (ws) => void (socket = ws),
		message(_, data) {
			const message = JSON.parse(String(data)) as Message;
			received.push(message);
			if (message.event === "showAlert") warnings++;
			if (message.event === "setGlobalSettings") stored = message.payload ?? {};
			if (message.event === "registerPlugin") {
				// Stream Deck does not wait for the plugin to be ready.
				act(DIAL, "willAppear");
				openPanel();
			}
			if (message.event === "getGlobalSettings") {
				send({ event: "didReceiveGlobalSettings", id: message.id, payload: { settings: stored } });
			}
		},
	},
});

function send(message: object): void {
	socket?.send(JSON.stringify(message));
}

function act(control: typeof DIAL, event: string, payload: object = {}): void {
	const controller = control === DIAL ? "Encoder" : "Keypad";
	const coordinates = { column: 0, row: 0 };
	const shared = { controller, coordinates, settings: {}, resources: {}, isInMultiAction: false };
	send({ event, ...control, payload: { ...shared, ...payload } });
}

/** Opens a settings panel, which asks for the list of apps. */
function openPanel(): void {
	send({ event: "propertyInspectorDidAppear", ...DIAL });
	send({ event: "sendToPlugin", ...DIAL, payload: { event: "getApps" } });
}

function changeSettings(changes: object): void {
	stored = { ...stored, ...changes };
	send({ event: "didReceiveGlobalSettings", payload: { settings: stored } });
}

function powershell(...args: string[]): string {
	const run = spawnSync(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", ...args]);
	if (!run.success) throw new Error(`PowerShell failed: ${run.stderr.toString()}`);
	return run.stdout.toString();
}

function volumes(): Volume[] {
	const run = spawnSync([PROBE]);
	if (!run.success) throw new Error(`Could not read volumes: ${run.stderr.toString()}`);
	return JSON.parse(run.stdout.toString()) as Volume[];
}

function testVolume(): number | undefined {
	return volumes().find(({ app }) => app === TEST_APP)?.hidden;
}

/** False while the test sound is missing, unlike a check for "not 1". */
function isLowered(): boolean {
	return (testVolume() ?? 1) < 1;
}

/** The texts on the last image a control was given. */
function shown(control: typeof DIAL): string[] {
	const image = received.findLast(({ context, event }) => {
		return context === control.context && (event === "setFeedback" || event === "setImage");
	});
	const url = image?.payload?.face ?? image?.payload?.image ?? "";
	const svg = Buffer.from(url.split(",")[1] ?? "", "base64").toString();
	return [...new Set([...svg.matchAll(/>([^<>]+)<\/text>/g)].map((match) => match[1]!))];
}

async function until(condition: () => boolean, what: string): Promise<void> {
	const deadline = performance.now() + 5000;
	while (performance.now() < deadline) {
		if (condition()) return;
		await Bun.sleep(50);
	}
	throw new Error(`Timed out waiting for ${what}.`);
}

async function startSound(): Promise<void> {
	const play = `$p = New-Object Media.SoundPlayer '${SOUND}'; $p.PlayLooping(); Start-Sleep 60`;
	sound = spawn([TEST_APP_PATH, "-NoProfile", "-Command", play]);
	await until(() => testVolume() !== undefined, "the test sound");
}

async function stopSound(): Promise<void> {
	sound?.kill();
	await sound?.exited;
}

/** Stops the plugin the way Stream Deck does, by closing the connection. Returns the time in ms. */
async function stopPlugin(): Promise<number> {
	const started = performance.now();
	socket?.close();
	await Promise.race([plugin?.exited, Bun.sleep(3000)]);
	plugin?.kill();
	return performance.now() - started;
}

async function startPlugin(): Promise<void> {
	received.length = 0;
	const nodes = join(process.env.APPDATA ?? "", "Elgato/StreamDeck/NodeJS");
	const [version] = [...new Glob("24.*/node.exe").scanSync({ cwd: nodes })].sort().reverse();
	if (!version) throw new Error(`Stream Deck has no Node.js 24 in ${nodes}.`);
	const info = {
		application: {
			font: "",
			language: "en",
			platform: "windows",
			platformVersion: "11",
			version: "8.0.0.1",
		},
		colors: {},
		devicePixelRatio: 1,
		devices: [{ id: "deck", name: "Test", size: { columns: 4, rows: 2 }, type: 7 }],
		plugin: { uuid: "com.martyrer.crewfader", version: "0.1.0.0" },
	};
	plugin = spawn(
		[
			join(nodes, version),
			"--no-global-search-paths",
			"bin/plugin.js",
			...["-port", String(deck.port), "-pluginUUID", "test", "-registerEvent", "registerPlugin"],
			...["-info", JSON.stringify(info)],
		],
		{ cwd: PLUGIN, stdout: "ignore", stderr: "inherit" },
	);
	await until(() => shown(DIAL).length > 0, "the first image");
}

beforeAll(async () => {
	const running = powershell(
		"-Command",
		"Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object CommandLine -match 'com.martyrer.crewfader.sdPlugin.bin.plugin.js' | Select-Object -ExpandProperty ProcessId",
	);
	if (running.trim()) {
		throw new Error("The plugin is running in Stream Deck. Both would change the same volumes.");
	}

	powershell("-File", "test/e2e/volumes.ps1", PROBE);
	await Bun.write(SOUND, silence());
	copyFileSync("C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe", TEST_APP_PATH);
	await startSound();
	const others = volumes().map(({ app }) => app);
	stored = { friendsApps: [TEST_APP], leftAloneApps: others.filter((app) => app !== TEST_APP) };
	await startPlugin();
}, 20_000);

afterAll(async () => {
	await stopPlugin();
	await stopSound();
	rmSync(TEMP, { recursive: true, force: true });
	void deck.stop(true);
});

test("a panel that opens during the start gets the open apps, and the defaults", async () => {
	await until(() => received.some(({ event }) => event === "sendToPropertyInspector"), "the apps");
	const answer = received.find(({ event }) => event === "sendToPropertyInspector");
	// The name comes from Windows, so the list was read and not only made from the settings.
	expect(JSON.stringify(answer)).toContain("Windows PowerShell");
	await until(() => "contentLabel" in stored, "the defaults");
	expect(stored).toMatchObject({ friendsLabel: "Friends", step: 5, friendsApps: [TEST_APP] });
});

test("starts at the center and changes nothing", () => {
	expect(shown(DIAL)).toEqual(["50", "Even"]);
	expect(testVolume()).toBe(1);
});

test("turning the dial lowers the losing side and leaves its slider alone", async () => {
	for (let click = 0; click < 4; click++) act(DIAL, "dialRotate", { ticks: 1, pressed: false });
	await until(() => shown(DIAL).includes("70"), "share 70");
	const found = volumes().find(({ app }) => app === TEST_APP);
	expect(found?.hidden).toBeCloseTo(0.36);
	expect(found?.slider).toBe(1);
});

test("tapping the left half mutes friends, and again unmutes them", async () => {
	act(DIAL, "touchTap", { tapPos: [30, 50], hold: false });
	await until(() => shown(DIAL).includes("Muted"), "the muted image");
	expect(testVolume()).toBe(0);
	act(DIAL, "touchTap", { tapPos: [30, 50], hold: false });
	await until(() => shown(DIAL).includes("30"), "share 30");
	expect(testVolume()).toBeCloseTo(0.36);
});

test("a button moves the same balance, and follows its own panel", async () => {
	const settings = { task: "focus-friends", focus: 90 };
	act(KEY, "willAppear", { settings });
	await until(() => shown(KEY).includes("Friends"), "the button image");
	const step = { task: "step-friends", step: 10 };
	act(KEY, "didReceiveSettings", { settings: step });
	await until(() => shown(KEY).includes("30"), "the changed button image");
	act(KEY, "keyDown", { settings: step });
	await until(() => shown(KEY).includes("40") && shown(DIAL).includes("60"), "both at 40");
});

test("muting works at the far end too, where a side is almost silent already", async () => {
	const step = (settings: object) => act(KEY, "keyDown", { settings });
	step({ task: "focus-content", focus: 99 });
	await until(() => shown(DIAL).includes("99"), "share 99");
	expect(testVolume()).toBeCloseTo(0.0004, 5);
	step({ task: "mute-friends" });
	await until(() => shown(DIAL).includes("Muted"), "the muted image");
	expect(testVolume()).toBe(0);
	step({ task: "mute-friends" });
	step({ task: "focus-content", focus: 60 });
	await until(() => shown(DIAL).includes("60"), "share 60");
});

test("a settings panel changes the names but not the balance, and is not overwritten", async () => {
	await Bun.sleep(400);
	received.length = 0;
	changeSettings({ friendsLabel: "", contentLabel: "Games " });
	await until(() => shown(DIAL).includes("Games"), "the new name");
	expect(shown(DIAL)).toContain("60");
	await Bun.sleep(400);
	expect(received.some(({ event }) => event === "setGlobalSettings")).toBe(false);

	changeSettings({ balance: { share: 0 } });
	await until(() => (stored.balance as { share: number }).share === 60, "the real balance");
	expect(shown(DIAL)).toContain("60");
});

test("an app changes side with the settings, and gets its level back when left alone", async () => {
	const { friendsApps, leftAloneApps } = stored;
	expect(testVolume()).toBeCloseTo(0.64);
	changeSettings({ friendsApps: [] });
	await until(() => testVolume() === 1, "the content level");
	changeSettings({ friendsApps });
	await until(isLowered, "the friends level");
	expect(testVolume()).toBeCloseTo(0.64);
	changeSettings({ leftAloneApps: [TEST_APP, ...(leftAloneApps as string[])] });
	await until(() => testVolume() === 1, "its own level");
	changeSettings({ leftAloneApps });
	await until(isLowered, "the friends level again");
});

test("fast turning redraws at most 10 times a second", async () => {
	// Reading volumes blocks this process, so messages from the last test may still be waiting.
	await Bun.sleep(300);
	received.length = 0;
	const started = performance.now();
	for (let turn = 0; turn < 60; turn++) {
		act(DIAL, "dialRotate", { ticks: turn % 2 ? -1 : 1, pressed: false });
		await Bun.sleep(15);
	}
	const seconds = (performance.now() - started) / 1000;
	const redraws = received.filter(({ event }) => event === "setFeedback").length;
	expect(redraws).toBeGreaterThan(3);
	expect(redraws).toBeLessThanOrEqual(seconds * 10 + 1);
	await until(() => shown(DIAL).includes("60"), "the last position");
});

test("a restart after a crash keeps the balance", async () => {
	await until(() => (stored.balance as { share: number }).share === 60, "a saved balance");
	plugin?.kill("SIGKILL");
	await plugin?.exited;
	expect(testVolume()).toBeCloseTo(0.64);
	await startPlugin();
	expect(shown(DIAL)).toContain("60");
	act(DIAL, "dialDown");
	await until(() => shown(DIAL).includes("Even"), "the center");
	expect(testVolume()).toBe(1);
}, 20_000);

test("stopping right after a turn gives apps their level back at once", async () => {
	act(DIAL, "dialRotate", { ticks: 4, pressed: false });
	await until(() => shown(DIAL).includes("70"), "share 70");
	expect(testVolume()).toBeCloseTo(0.36);
	act(DIAL, "dialRotate", { ticks: 1, pressed: false });
	expect(await stopPlugin()).toBeLessThan(KILLED_AFTER);
	expect(plugin?.exitCode).toBe(0);
	expect(testVolume()).toBe(1);
}, 20_000);

test("a save that is still waiting does not delay stopping", async () => {
	stored = { ...stored, balance: { share: 50 } };
	await startPlugin();
	await Bun.sleep(300);
	// Toward friends nothing is lowered, so only the save could take time. The second click has to
	// wait for the save of the first.
	for (let click = 0; click < 2; click++) act(DIAL, "dialRotate", { ticks: -1, pressed: false });
	await until(() => !shown(DIAL).includes("Even"), "the turn");
	expect(await stopPlugin()).toBeLessThan(150);
});

test.each([
	["is unmuted", () => act(DIAL, "touchTap", { tapPos: [30, 50], hold: false })],
	[
		"is left alone",
		() => changeSettings({ leftAloneApps: [TEST_APP, ...(stored.leftAloneApps as string[])] }),
	],
])(
	"an app that %s while closed has its level when it opens again",
	async (_, whileClosed) => {
		const before = { ...stored, balance: { share: 50 } };
		stored = before;
		await startPlugin();
		act(DIAL, "touchTap", { tapPos: [30, 50], hold: false });
		await until(() => shown(DIAL).includes("Muted"), "the muted image");
		expect(testVolume()).toBe(0);
		await stopSound();
		whileClosed();
		// Windows opens it at the saved volume, which is 0. Only the plugin can change that.
		await startSound();
		// Windows tells the plugin about a new app. Without that it would take up to 3 s.
		const opened = performance.now();
		await until(() => testVolume() === 1, "its own level");
		expect(performance.now() - opened).toBeLessThan(700);
		await stopPlugin();
		stored = before;
	},
	30_000,
);

test.each([
	["just before the plugin stops", async () => {}],
	[
		"and the dial is centered right after",
		async () => {
			act(DIAL, "dialDown");
			await until(() => shown(DIAL).includes("Even"), "the center");
		},
	],
])(
	"an app that closes while lowered, %s, is not quiet without the plugin",
	async (_, then) => {
		stored = { ...stored, balance: { share: 70 } };
		await startPlugin();
		await until(isLowered, "a lowered volume");
		await stopSound();
		await then();
		expect(await stopPlugin()).toBeLessThan(KILLED_AFTER);
		await startSound();
		expect(testVolume()).toBe(1);
	},
	30_000,
);

test("no control ever showed a warning", () => {
	expect(warnings).toBe(0);
});

/** One second of 16-bit stereo silence as a WAV file. */
function silence(): Buffer {
	const rate = 48_000;
	const bytes = rate * 4;
	const wav = Buffer.alloc(44 + bytes);
	wav.write("RIFF", 0);
	wav.writeUInt32LE(36 + bytes, 4);
	wav.write("WAVEfmt ", 8);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20);
	wav.writeUInt16LE(2, 22);
	wav.writeUInt32LE(rate, 24);
	wav.writeUInt32LE(rate * 4, 28);
	wav.writeUInt16LE(4, 32);
	wav.writeUInt16LE(16, 34);
	wav.write("data", 36);
	wav.writeUInt32LE(bytes, 40);
	return wav;
}
