import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parsePinnedPlugins } from "./resolve-plugins-utils.mjs";

/** Where a pinned plugin's repository is cloned from. `owner/name` is GitHub; a local path or URL is for tests and mirrors. */
export const repositoryUrl = (repo, base = process.env.OSMORA_MAILS_PLUGIN_REPOSITORY_BASE ?? process.env["Osmora-Mails_PLUGIN_REPOSITORY_BASE"]) => `${(base || "https://github.com").replace(/\/$/, "")}/${repo}.git`;

/**
 * Makes sure `packages/plugin-<id>` holds each plugin of `pins` at its release tag `v<version>`, judged by the folder's
 * own package.json (its version, and `Osmora-Mails.repository` when it names one): clones what is missing or differs, and
 * leaves what matches. A folder with `.git` is kept unless the interactive caller confirms a replacement, in which
 * case it is moved to a backup only after the release is ready. Returns what changed.
 */
export function fetchPinnedPlugins({ root, pins, clone = defaultClone, base, checkoutOverrides = new Map() }) {
	const packagesDir = join(root, "packages");
	const changed = { added: [], updated: [] };
	mkdirSync(packagesDir, { recursive: true });
	for (const [id, pin] of Object.entries(parsePinnedPlugins(pins))) {
		const target = join(packagesDir, `plugin-${id}`);
		const checkout = checkoutOverrides.get(id);
		if (!checkout && existsSync(join(target, ".git"))) continue;
		const file = join(target, "package.json");
		const have = !checkout && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
		const installed = have?.osmoramails ?? have?.["Osmora-Mails"];
		if (installed?.id === id && have.version === pin.version && (installed.repository ?? pin.repo) === pin.repo) continue;
		const staging = mkdtempSync(checkout ? join(packagesDir, ".Osmora-Mails-checkout-") : join(tmpdir(), "Osmora-Mails-plugin-"));
		const release = checkout ? join(staging, "release") : staging;
		const backup = join(staging, "checkout");
		try {
			clone(repositoryUrl(pin.repo, base), `v${pin.version}`, release);
			if (!existsSync(join(release, "package.json"))) throw new Error(`${pin.repo} v${pin.version} has no package.json at its root`);
			rmSync(join(release, ".git"), { recursive: true, force: true });
			const manifest = JSON.parse(readFileSync(join(release, "package.json"), "utf8"));
			const plugin = manifest.osmoramails ?? manifest["Osmora-Mails"];
			if (plugin?.id !== id) throw new Error(`${pin.repo} v${pin.version} is plugin "${plugin?.id}", not "${id}"`);
			if (manifest.version !== pin.version) throw new Error(`${pin.repo} tag v${pin.version} holds version ${manifest.version}`);
			if (checkout) {
				const source = join(packagesDir, checkout.directory);
				replaceCheckout({ id, checkout, source, target, release, backup });
				console.log(`Saved the ${id} checkout to ${backup}`);
			} else {
				if (existsSync(join(target, ".git"))) throw new Error(`${target} became a Git checkout during the download`);
				rmSync(target, { recursive: true, force: true });
				cpSync(release, target, { recursive: true });
			}
			(have || checkout ? changed.updated : changed.added).push(id);
		} finally {
			if (!checkout || !lstatSync(backup, { throwIfNoEntry: false })) rmSync(staging, { recursive: true, force: true });
		}
	}
	return changed;
}

function replaceCheckout({ id, checkout, source, target, release, backup }) {
	const file = join(source, "package.json");
	const current = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
	if (!existsSync(join(source, ".git")) || (current?.osmoramails ?? current?.["Osmora-Mails"])?.id !== id || current.version !== checkout.version) {
		throw new Error(`${source} changed during the download. Run the command again.`);
	}
	if (source !== target && lstatSync(target, { throwIfNoEntry: false })) throw new Error(`${target} already exists; the checkout is still at ${source}`);
	renameSync(source, backup);
	try {
		renameSync(release, target);
	} catch (error) {
		try {
			renameSync(backup, source);
		} catch {
			throw new Error(`Could not restore ${source}. The checkout is saved at ${backup}. ${error.message}`);
		}
		throw error;
	}
}

/**
 * Links every folder of `packages/` into `node_modules` under its package name.
 * Plugins are not npm workspaces (the lock file would list them), so without this they could not be imported.
 */
export function linkPlugins(root) {
	const packagesDir = join(root, "packages");
	for (const name of existsSync(packagesDir) ? readdirSync(packagesDir) : []) {
		const manifest = join(packagesDir, name, "package.json");
		if (!existsSync(manifest)) continue;
		const link = join(root, "node_modules", ...JSON.parse(readFileSync(manifest, "utf8")).name.split("/"));
		if (existsSync(link)) continue;
		// A link left pointing at a removed folder.
		if (lstatSync(link, { throwIfNoEntry: false })) rmSync(link, { force: true });
		mkdirSync(dirname(link), { recursive: true });
		symlinkSync(join(packagesDir, name), link, "junction");
	}
}

function defaultClone(url, tag, destination) {
	execFileSync("git", ["-c", "advice.detachedHead=false", "clone", "--quiet", "--depth", "1", "--branch", tag, url, destination], { stdio: ["ignore", "inherit", "inherit"] });
}
