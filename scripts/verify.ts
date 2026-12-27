import { spawn } from "bun";

/** Runs every check at the same time and prints the output of those that fail. */
const target = { CARGO_TARGET_DIR: "target/check" };
const checks = [
	{ name: "format", cmd: "bun fmt --check" },
	{ name: "types", cmd: "bun run typecheck" },
	{ name: "lint", cmd: "bun run lint" },
	{ name: "tests", cmd: "bun test" },
	{ name: "manifest", cmd: "bunx streamdeck validate com.martyrer.voice-balance.sdPlugin" },
	{ name: "rust format", cmd: "cargo fmt --check", cwd: "native" },
	{
		name: "rust lint",
		cmd: "cargo clippy --tests --quiet -- -D warnings",
		cwd: "native",
		env: target,
	},
	{ name: "rust tests", cmd: "cargo test --quiet", cwd: "native", env: target },
];

const results = await Promise.all(
	checks.map(async ({ name, cmd, cwd, env }) => {
		const run = spawn(cmd.split(" "), {
			cwd,
			env: { ...process.env, ...env },
			stdout: "pipe",
			stderr: "pipe",
		});
		const [out, err, code] = await Promise.all([run.stdout.text(), run.stderr.text(), run.exited]);
		console.log(code === 0 ? `ok    ${name}` : `FAIL  ${name}\n${out}${err}`);
		return code === 0;
	}),
);
process.exit(results.every(Boolean) ? 0 : 1);
