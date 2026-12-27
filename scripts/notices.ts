import { $, Glob } from "bun";

/** Copied from the source of packages that are published without their license. */
const MISSING_LICENSES: Record<string, string> = {
	napi: "licenses/napi-rs.txt",
	"napi-sys": "licenses/napi-rs.txt",
};

type Package = {
	name: string;
	version: string;
	dir: string;
};
type CargoMetadata = {
	packages: {
		id: string;
		name: string;
		version: string;
		manifest_path: string;
		targets: { kind: string[] }[];
	}[];
	resolve: {
		root: string;
		nodes: { id: string; deps: { pkg: string; dep_kinds: { kind: string | null }[] }[] }[];
	};
};

/** The license texts of every library that ends up in the plugin, as their licenses require. */
export async function thirdPartyNotices(bundledFiles: string[]): Promise<string> {
	const packages = [...(await npmPackages(bundledFiles)), ...(await rustCrates())];
	const notices = await Promise.all(packages.map(notice));
	const rust = await Bun.file("licenses/rust.txt").text();
	notices.push(entry("Rust standard library", rust));
	return ["Voice Balance includes the following third-party software.", ...notices].join("\n\n");
}

async function npmPackages(files: string[]): Promise<Package[]> {
	const dirs = files.map(
		(file) => /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file.replaceAll("\\", "/"))?.[1],
	);
	const unique = [...new Set(dirs.filter((dir) => dir !== undefined))].sort();
	return Promise.all(
		unique.map(async (dir) => {
			const manifest = (await Bun.file(`${dir}/package.json`).json()) as Omit<Package, "dir">;
			return { name: manifest.name, version: manifest.version, dir };
		}),
	);
}

/** Follows normal dependencies only. Macros and build tools do not end up in the plugin. */
async function rustCrates(): Promise<Package[]> {
	const output: unknown =
		await $`cargo metadata --format-version 1 --locked --filter-platform x86_64-pc-windows-msvc`
			.cwd("native")
			.quiet()
			.json();
	const metadata = output as CargoMetadata;
	const { root, nodes } = metadata.resolve;
	const macros = new Set(
		metadata.packages
			.filter(({ targets }) => targets.some(({ kind }) => kind.includes("proc-macro")))
			.map(({ id }) => id),
	);
	const linked = new Set([root]);
	for (const id of linked) {
		for (const { pkg, dep_kinds } of nodes.find((node) => node.id === id)?.deps ?? []) {
			if (!macros.has(pkg) && dep_kinds.some(({ kind }) => kind === null)) linked.add(pkg);
		}
	}
	linked.delete(root);
	return metadata.packages
		.filter(({ id }) => linked.has(id))
		.map(({ name, version, manifest_path }) => ({
			name,
			version,
			dir: manifest_path.replace(/[\\/]Cargo\.toml$/, ""),
		}));
}

async function notice({ name, version, dir }: Package): Promise<string> {
	const files = [...new Glob("*").scanSync({ cwd: dir, onlyFiles: true })].filter((path) =>
		/^(licen[sc]e|copying)/i.test(path),
	);
	// Of a choice between licenses, MIT is the one used here.
	const file = files.find((path) => /mit/i.test(path)) ?? files.sort()[0];
	const path = file ? `${dir}/${file}` : MISSING_LICENSES[name];
	if (!path) throw new Error(`${name} has no license file. Add its license to licenses/.`);
	return entry(`${name} ${version}`, await Bun.file(path).text());
}

function entry(title: string, license: string): string {
	return `${"-".repeat(80)}
${title}

${license.trim()}`;
}
