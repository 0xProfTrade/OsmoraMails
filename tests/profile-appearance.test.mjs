import assert from "node:assert/strict";
import test from "node:test";
import { loadApp, sharedMailboxSeed } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("profile-appearance", `
	export { profileAppearance } from "./src/lib/licenses/profile-appearance.ts";
`);

test("only local identities on a paid installation receive a plan; accent matches exactly", async t => {
	const { env, sqlite } = await newDatabase(t, sharedMailboxSeed("read_only") + `
		INSERT INTO mailbox_aliases (id, mailbox_id, domain_id, local_part, masked, created_at)
		VALUES ('a', 'mb-admin', 'domain-1', 'private', 1, 1), ('b', 'mb-admin', 'domain-1', 'support', 0, 1);
	`);
	env.PROFILE_SPECTRUM_EMAIL = "Admin@example.com";
	const viewer = { email: "delegate@example.com", role: "user", isPrimaryAdmin: false, canManageUsers: false };
	const addresses = ["admin@example.com", "team@example.com", "admin@external.test", "private@example.com", "support@example.com", "author@example.com"];
	const read = () => app.profileAppearance(env, viewer, addresses);
	for (const plan of ["pro", "team", "business"]) {
		sqlite.prepare("UPDATE license_settings SET plan=?").run(plan);
		const plain = { plan, spectrum: false };
		assert.deepEqual(await read(), [{ plan, spectrum: true }, plain, null, null, plain, null]);
	}
	sqlite.exec("UPDATE mailboxes SET disabled=1 WHERE id='mb-admin'");
	assert.equal((await read())[0], null);
	sqlite.exec("UPDATE license_settings SET state='inactive'");
	assert.deepEqual(await read(), addresses.map(() => null));
});
