import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { loadApp, sharedMailboxSeed } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("public-identity", `
	export * from "./src/lib/profile/public-identity.ts";
`);

test("only consented primary identities are published and a peer cannot assert founder or Enterprise", async t => {
	const { env, sqlite } = await newDatabase(t, sharedMailboxSeed("read_only"));
	const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
	env.PROFILE_SIGNING_KEY = privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
	const key = publicKey.export({ type: "spki", format: "der" }).toString("base64");
	env.PROFILE_PEERS = JSON.stringify({ "example.com": { origin: "https://mail.example.com", key } });
	const email = "admin@example.com";
	let optIn = false;
	env.BUCKET = { head: async path => optIn && path === app.consentKey("admin", email) };
	assert.equal(await app.publishCard(env, email), null);
	optIn = true;
	const signed = await app.publishCard(env, email);
	const card = JSON.parse(signed.payload);
	assert.equal((await app.verifyCard(env, email, signed)).verified, false);
	assert.equal(await app.verifyCard(env, "another@example.com", signed), null);
	assert.equal(await app.verifyCard(env, email, { ...signed, payload: signed.payload + " " }), null);
	for (const change of [{ expires: Date.now() - 1 }, { plan: "enterprise" }, { avatar: "https://example.com/track" }, { email: app.founderAddress }]) {
		const altered = await app.signCard(env.PROFILE_SIGNING_KEY, { ...card, ...change });
		assert.equal(await app.verifyCard(env, change.email || email, altered), null);
	}
	optIn = false;
	assert.equal(await app.publishCard(env, email), null);
	env.PROFILE_PUBLIC_AVATARS = "true";
	sqlite.exec("UPDATE users SET avatar_key='photo' WHERE id='admin'");
	env.BUCKET.get = async key => key === "photo:preview" ? {
		httpMetadata: { contentType: "image/webp" }, size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
	} : null;
	const photo = await app.publishCard(env, email);
	assert.equal(JSON.parse(photo.payload).name, "");
	assert.equal(JSON.parse(photo.payload).plan, null);
	const identity = await app.verifyCard(env, email, photo);
	assert.equal(identity.avatar, "data:image/webp;base64,AQID");
	assert.equal(identity.verified, false);
	assert.equal(identity.spectrum, false);
	assert.equal(await app.publishCard(env, "team@example.com"), null);
	sqlite.exec("UPDATE domains SET hostname='osmora.asia'; UPDATE users SET email='delegate@osmora.asia' WHERE id='delegate'");
	const member = await app.publishCard(env, "delegate@osmora.asia");
	assert.equal(JSON.parse(member.payload).avatar, null);
	// A valid peer signature is not the official domain's signature.
	assert.equal(await app.verifyCard(env, "delegate@osmora.asia", member), null);
	sqlite.exec("UPDATE domains SET hostname='example.com'");
	optIn = true;
	sqlite.exec("UPDATE mailboxes SET disabled=1");
	assert.equal(await app.publishCard(env, email), null);
});
