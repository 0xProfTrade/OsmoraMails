import assert from "node:assert/strict";
import test from "node:test";
import { loadApp, sharedMailboxSeed } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("installation-grant", `
	export { getLicenseStatus, getLicenseEntitlements, deactivateLicense } from "./src/lib/licenses/service.ts";
	export { getMailboxAccessLevel } from "./src/lib/mailboxes/access.ts";
	export { getAccountSeatError } from "./src/lib/licenses/seats.ts";
`);

test("installation grant upgrades existing accounts without changing the stored plan or mailbox permissions", async t => {
	const { env, sqlite } = await newDatabase(t, sharedMailboxSeed("read_only") + `
		UPDATE users SET is_primary_admin=1 WHERE id='admin';
		UPDATE license_settings SET plan='community', state='inactive', seat_limit=1;
	`);
	let enabled = true;
	env.MAIL_LICENSER = {
		async fetch(url, options) {
			assert.equal(url, "https://licenser.internal/grant");
			assert.deepEqual(JSON.parse(options.body), { instance: "inst", email: "admin@example.com" });
			return enabled ? Response.json({ plan: "business", activatedAt: 12345 }) : new Response(null, { status: 204 });
		},
	};
	const db = app.getDb(env);
	assert.equal((await app.getLicenseStatus(env)).displayPlan, "enterprise");
	const access = id => app.getMailboxAccessLevel(db, { id, role: "user" }, "mb-team");
	assert.deepEqual(await app.getLicenseEntitlements(env), {
		plan: "business", canCustomizeBranding: true, canManageAccounts: true,
		canShareMailboxes: true, canForwardEmail: true, accountSeatLimit: null,
	});
	assert.equal(await app.getAccountSeatError(env), null);
	assert.equal((await access("delegate"))?.permission, "read_only");
	assert.equal(await access("other"), null);
	await assert.rejects(app.deactivateLicense(env), /externally managed/);
	enabled = false;
	assert.equal((await app.getLicenseStatus(env)).displayPlan, undefined);
	assert.equal(await access("delegate"), null);
	assert.equal((await app.getLicenseStatus(env)).plan, "community");
	assert.equal((await app.getLicenseEntitlements(env)).canManageAccounts, false);
	sqlite.exec("UPDATE license_settings SET plan='pro',state='active',seat_limit=1");
	assert.ok(await app.getAccountSeatError(env));
	enabled = true;
	assert.equal(await app.getAccountSeatError(env), null);
	env.MAIL_LICENSER.fetch = async () => { throw new Error("unavailable"); };
	const fallback = await app.getLicenseStatus(env);
	assert.equal(fallback.plan, "pro");
	assert.equal(fallback.seatLimit, 1);
});
