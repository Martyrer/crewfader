import type { AudioApp } from "./audio";
import type { Settings } from "./settings";

const KNOWN_NAMES = new Map([
	["discord.exe", "Discord"],
	["discordptb.exe", "Discord PTB"],
	["discordcanary.exe", "Discord Canary"],
	["system-sounds", "Windows system sounds"],
]);

/** Apps to offer in settings: the ones with sound now, plus chosen ones that are closed. */
export function appOptions(running: AudioApp[], settings: Settings) {
	const names = new Map(running.map((app) => [app.id, app.name]));
	for (const id of [...settings.friendsApps, ...settings.leftAloneApps]) {
		if (!names.has(id)) names.set(id, KNOWN_NAMES.get(id) ?? id.replace(/\.exe$/, ""));
	}
	return [...names]
		.map(([value, label]) => ({ value, label }))
		.sort((a, b) => a.label.localeCompare(b.label));
}
