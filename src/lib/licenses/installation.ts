import { and, eq, isNull } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { users } from "@/db/schema";

// Some mailbox checks only receive the Drizzle handle. Associate the private
// binding with that handle, never a global installation or cached permission.
const bridges = new WeakMap<AppDatabase, Fetcher>();

export function bindInstallation(db: AppDatabase, bridge?: Fetcher) {
	if (bridge) bridges.set(db, bridge);
}

export async function installationActivation(db: AppDatabase, instance: string): Promise<Date | null> {
	const bridge = bridges.get(db);
	if (!bridge || !instance) return null;
	try {
		const [admin] = await db.select({ email: users.email }).from(users)
			.where(and(eq(users.isPrimaryAdmin, true), eq(users.role, "admin"), eq(users.disabled, false), isNull(users.deletedAt))).limit(1);
		if (!admin) return null;
		const response = await bridge.fetch("https://licenser.internal/grant", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ instance, email: admin.email }),
			signal: AbortSignal.timeout(3000),
		});
		if (response.status !== 200) return null;
		const grant = await response.json() as { plan?: string; activatedAt?: number };
		if (grant?.plan !== "business" || !Number.isSafeInteger(grant.activatedAt) || !grant.activatedAt || grant.activatedAt < 0 || grant.activatedAt > Date.now() + 60000) return null;
		return new Date(grant.activatedAt);
	} catch {
		// On outage keep the original license, not an unverified upgrade.
		return null;
	}
}
