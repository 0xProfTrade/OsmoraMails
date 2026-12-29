import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { domains, mailboxAliases, mailboxes, users } from "@/db/schema";
import { canManageUsers, isPrimaryAdmin } from "@/lib/auth/admin";
import type { SessionUser } from "@/lib/auth/types";
import { sharedIdentity } from "@/lib/profile/public-identity";
import { getLicenseStatus } from "./service";

// Match only addresses being rendered. Never return the directory, alias owners,
// account roles or the configured accent address to the browser.
export async function profileAppearance(env: CloudflareEnv, viewer: SessionUser, addresses: string[]) {
	if (!addresses.length) return [];
	const status = await getLicenseStatus(env);
	const plan = status.displayPlan ?? status.plan;
	const db = getDb(env);
	const local = new Set([viewer.email.toLowerCase()]);
	const parts = addresses.map(address => address.split("@")[0]);
	const hosts = addresses.map(address => address.split("@")[1]);
	const enabled = and(eq(users.disabled, false), isNull(users.deletedAt));
	const [accounts, activeDomains, boxes, aliases] = await Promise.all([
		canManageUsers(viewer)
			? db.select({ email: users.email }).from(users).where(and(enabled, inArray(users.email, addresses),
				isPrimaryAdmin(viewer) ? undefined : and(eq(users.role, "user"), eq(users.isPrimaryAdmin, false))))
			: [],
		db.select({ id: domains.id, host: domains.hostname }).from(domains)
			.where(and(eq(domains.status, "active"), inArray(domains.hostname, hosts))),
		db.select({ part: mailboxes.localPart, domain: mailboxes.domainId, all: mailboxes.useAllDomains })
			.from(mailboxes).innerJoin(users, eq(users.id, mailboxes.userId))
			.where(and(enabled, eq(mailboxes.disabled, false), inArray(mailboxes.localPart, parts))),
		db.select({ part: mailboxAliases.localPart, host: domains.hostname }).from(mailboxAliases)
			.innerJoin(mailboxes, eq(mailboxes.id, mailboxAliases.mailboxId))
			.innerJoin(users, eq(users.id, mailboxes.userId))
			.innerJoin(domains, eq(domains.id, mailboxAliases.domainId))
			.where(and(enabled, eq(domains.status, "active"), eq(mailboxes.disabled, false),
				eq(mailboxAliases.enabled, true), eq(mailboxAliases.masked, false),
				inArray(mailboxAliases.localPart, parts), inArray(domains.hostname, hosts))),
	]);
	for (const account of accounts) local.add(account.email.toLowerCase());
	for (const alias of aliases) local.add(`${alias.part}@${alias.host}`);
	for (const box of boxes) {
		for (const domain of activeDomains) {
			if (box.domain === domain.id || box.all) local.add(`${box.part}@${domain.host}`);
		}
	}
	const accent = env.PROFILE_SPECTRUM_EMAIL?.trim().toLowerCase();
	return Promise.all(addresses.map(async address => {
		const here = local.has(address);
		const shared = await sharedIdentity(env, address, here, plan);
		if (shared) return shared;
		return here && plan !== "community" ? { plan, spectrum: address === accent } : null;
	}));
}
