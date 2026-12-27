import { homedir } from "node:os";
import { $ } from "bun";

import { thirdPartyNotices } from "./notices";

const bin = "com.martyrer.voice-balance.sdPlugin/bin";
const addon = `${bin}/voice-balance-audio.node`;

// Rust writes source paths into the file, and those include the name of the Windows user.
const home = homedir();
const rustFlags = `target.x86_64-pc-windows-msvc.rustflags=${JSON.stringify([`--remap-path-prefix=${home}=~`])}`;

const [bundle] = await Promise.all([
	Bun.build({
		entrypoints: ["src/plugin.ts"],
		outdir: bin,
		target: "node",
		metafile: true,
		minify: true,
	}),
	$`cargo build --release --quiet --config ${rustFlags}`.cwd("native"),
]);
for (const log of bundle.logs) console.warn(log);

const notices = await thirdPartyNotices(Object.keys(bundle.metafile?.inputs ?? {}));
await Bun.write(`${bin}/THIRD_PARTY_NOTICES.txt`, notices);
await Bun.write(`${bin}/package.json`, `{ "type": "module" }\n`);

// A running plugin locks this file, so it is only replaced when it changed.
const built = await Bun.file("native/target/release/voice_balance_audio.dll").bytes();
if (Buffer.from(built).includes(home))
	throw new Error("The native module contains your user name.");
const current = Bun.file(addon);
if (!(await current.exists()) || !Bun.deepEquals(built, await current.bytes())) {
	await Bun.write(addon, built).catch((cause: unknown) => {
		throw new Error(
			"Could not replace the native module. If the plugin is running, stop it with `bunx streamdeck stop com.martyrer.voice-balance`.",
			{ cause },
		);
	});
}
console.log("Built.");
