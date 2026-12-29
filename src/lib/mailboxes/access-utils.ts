import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { licenseSettings } from "@/db/schema";
import { installationActivation } from "@/lib/licenses/installation";

export async function isTeamMailboxSharingEnabled(db: AppDatabase): Promise<boolean> {
	try {
		const [license] = await db
			.select({ plan: licenseSettings.plan, state: licenseSettings.state, instanceId: licenseSettings.instanceId })
			.from(licenseSettings)
			.where(eq(licenseSettings.id, "default"))
			.limit(1);

		if ((license?.plan === "team" || license?.plan === "business") && license.state === "active") return true;
		return !!license && !!await installationActivation(db, license.instanceId);
	} catch {
		return false;
	}
}
