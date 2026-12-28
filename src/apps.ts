import type { AudioApp } from "./audio";
import type { Settings } from "./settings";

/** Apps that are mainly for talking, by the program that plays their sound. */
const VOICE_APPS = new Map([
	["discord.exe", "Discord"],
	["discordptb.exe", "Discord PTB"],
	["discordcanary.exe", "Discord Canary"],
	["vesktop.exe", "Vesktop"],
	["teamspeak.exe", "TeamSpeak"],
	["ts3client_win64.exe", "TeamSpeak 3"],
	["ts3client_win32.exe", "TeamSpeak 3"],
	["mumble.exe", "Mumble"],
	["zoom.exe", "Zoom"],
	["slack.exe", "Slack"],
	// Teams plays calls from a program of their own.
	["ms-teams.exe", "Microsoft Teams"],
	["ms-teams_modulehost.exe", "Microsoft Teams calls"],
	["ciscocollabhost.exe", "Webex"],
	["atmgr.exe", "Webex Meetings"],
]);

const KNOWN_NAMES = new Map([...VOICE_APPS, ["system-sounds", "Windows system sounds"]]);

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

/**
 * Adds each voice app to the friends the first time it is found. From then on only the user decides
 * about it, so it stays when it is closed and does not come back once removed.
 */
export function addVoiceApps(running: AudioApp[], settings: Settings): Settings {
	const known = new Set(settings.knownVoiceApps);
	const chosen = [...settings.friendsApps, ...settings.leftAloneApps];
	for (const id of chosen) if (VOICE_APPS.has(id)) known.add(id);
	const found = running.map(({ id }) => id).filter((id) => VOICE_APPS.has(id) && !known.has(id));
	return {
		...settings,
		friendsApps: [...settings.friendsApps, ...found],
		knownVoiceApps: [...known, ...found],
	};
}

/** The chosen friends, plus voice apps not found yet, so that those are right from their first sound. */
export function friendsOf({ friendsApps, knownVoiceApps }: Settings): string[] {
	const unknown = [...VOICE_APPS.keys()].filter((id) => !knownVoiceApps.includes(id));
	return [...new Set([...friendsApps, ...unknown])];
}
