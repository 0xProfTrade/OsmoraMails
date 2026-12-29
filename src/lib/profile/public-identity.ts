import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { domains, mailboxes, users } from "@/db/schema";
import { avatarPreviewKeyFor } from "@/lib/avatar-images";
import { readRawBody } from "@/lib/http/request";
import { getLicenseStatus } from "@/lib/licenses/service";
import type { LicensePlan } from "@/lib/licenses/types";

export const founderAddress = "dev@osmora.asia";
const official = {
	origin: "https://mail.osmora.asia",
	key: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE25LeVFaP/OA1dDtPzWh+RVd/GFD1zxW0xGXqOGgbCieGBROrb0c6mxGTPSBvzn+3lbfjmTTBxsnuasyJUPwsag==",
};
type Peer = typeof official;
export type DisplayPlan = LicensePlan | "enterprise";
type Card = { email: string; name: string; plan: DisplayPlan | null; avatar: string | null; expires: number };
type Signed = { payload: string; signature: string };
const scheme = { name: "ECDSA", namedCurve: "P-256" };
const algorithm = { name: "ECDSA", hash: "SHA-256" };
const encode = (value: string) => new TextEncoder().encode(value);
const bytes = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));
function base64(value: ArrayBuffer) {
	const data = new Uint8Array(value);
	let raw = "";
	for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192));
	return btoa(raw);
}

// Never derive a fetch destination from an untrusted sender or message.
function peerFor(env: CloudflareEnv, email: string): Peer | null {
	const domain = email.split("@")[1];
	if (domain === "osmora.asia") return official;
	if (!env.PROFILE_PEERS) return null;
	const peers = JSON.parse(env.PROFILE_PEERS);
	const peer = Object.hasOwn(peers, domain) ? peers[domain] : null;
	if (!peer?.key || typeof peer.origin !== "string") return null;
	const url = new URL(peer.origin);
	return url.protocol === "https:" && url.origin === peer.origin ? peer : null;
}

export async function signCard(key: string, card: Card): Promise<Signed> {
	const privateKey = await crypto.subtle.importKey("pkcs8", bytes(key), scheme, false, ["sign"]);
	const payload = JSON.stringify(card);
	return { payload, signature: base64(await crypto.subtle.sign(algorithm, privateKey, encode(payload))) };
}

export async function verifyCard(env: CloudflareEnv, email: string, signed: Signed) {
	try {
		const peer = peerFor(env, email);
		if (!peer || typeof signed?.payload !== "string" || typeof signed.signature !== "string") return null;
		const key = await crypto.subtle.importKey("spki", bytes(peer.key), scheme, false, ["verify"]);
		if (!await crypto.subtle.verify(algorithm, key, bytes(signed.signature), encode(signed.payload))) return null;
		const card: Card = JSON.parse(signed.payload);
		if (card.email !== email || typeof card.name !== "string" || card.name.length > 160 ||
			!Number.isSafeInteger(card.expires) || card.expires <= Date.now() || card.expires > Date.now() + 360000 ||
			(card.plan !== null && !["community", "pro", "team", "business", "enterprise"].includes(card.plan)) ||
			(card.plan === "enterprise" && peer !== official) ||
			(card.avatar !== null && (typeof card.avatar !== "string" || !/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(card.avatar)))) return null;
		const verified = peer === official;
		return { plan: card.plan ?? "community", name: card.name, avatar: card.avatar, verified,
			spectrum: verified && email === founderAddress && card.plan === "enterprise" };
	} catch {
		return null;
	}
}

export const consentKey = (id: string, email: string) => `public-profiles/${encodeURIComponent(id)}/${encodeURIComponent(email)}`;

export async function publishCard(env: CloudflareEnv, email: string, plan?: DisplayPlan) {
	if (!env.PROFILE_SIGNING_KEY) return null;
	const [part, host] = email.split("@");
	const publicAvatars = env.PROFILE_PUBLIC_AVATARS === "true";
	const [person] = await getDb(env).select({
		id: users.id, email: users.email, name: users.name, avatar: users.avatarKey, mailboxAvatar: mailboxes.avatarKey, primary: users.isPrimaryAdmin,
	}).from(users).innerJoin(mailboxes, eq(mailboxes.userId, users.id)).innerJoin(domains, eq(domains.id, mailboxes.domainId))
		.where(and(publicAvatars ? undefined : eq(users.email, email), eq(users.disabled, false), isNull(users.deletedAt),
			eq(mailboxes.type, "personal"), eq(mailboxes.disabled, false), eq(mailboxes.localPart, part),
			eq(domains.hostname, host), eq(domains.status, "active"))).limit(1);
	if (!person) return null;
	const primaryMailbox = person.email.toLowerCase() === email;
	let fullProfile = false;
	if (email === founderAddress) {
		if (!primaryMailbox || !person.primary || env.PROFILE_SPECTRUM_EMAIL !== email) return null;
		fullProfile = true;
	} else if (primaryMailbox) {
		fullProfile = !!await env.BUCKET.head(consentKey(person.id, email));
	}
	if (!fullProfile && !publicAvatars) return null;
	// Never link a secondary address to the owner's other mailbox by photo.
	const photo = person.mailboxAvatar || (primaryMailbox ? person.avatar : null);
	let avatar: string | null = null;
	if (photo) {
		const image = await env.BUCKET.get(avatarPreviewKeyFor(photo)) ?? await env.BUCKET.get(photo);
		const type = image?.httpMetadata?.contentType;
		if (image && image.size <= 32768 && type && ["image/webp", "image/jpeg", "image/png"].includes(type)) {
			avatar = `data:${type};base64,${base64(await image.arrayBuffer())}`;
		}
	}
	if (!fullProfile && !avatar && host !== "osmora.asia") return null;
	if (fullProfile && !plan) {
		const status = await getLicenseStatus(env);
		plan = status.displayPlan ?? status.plan;
	}
	return signCard(env.PROFILE_SIGNING_KEY, {
		email, name: fullProfile ? person.name.slice(0, 160) : "", avatar,
		plan: fullProfile ? plan ?? null : null, expires: Date.now() + 300000,
	});
}

export async function sharedIdentity(env: CloudflareEnv, email: string, local: boolean, plan: DisplayPlan) {
	try {
		const peer = peerFor(env, email);
		if (local && env.PROFILE_SIGNING_KEY) {
			const signed = await publishCard(env, email, plan);
			if (signed && peer) {
				const identity = await verifyCard(env, email, signed);
				return identity ? { ...identity, plan } : null;
			}
			if (signed && !peer) {
				const { name, avatar } = JSON.parse(signed.payload) as Card;
				return { plan, name, avatar, verified: false, spectrum: false };
			}
			return null;
		}
		if (!peer || peer.origin === env.APP_URL || local) return null;
		const response = await fetch(`${peer.origin}/api/profile/public`, {
			method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
			redirect: "error", signal: AbortSignal.timeout(3500),
		});
		if (!response.ok) return null;
		const raw = await readRawBody(response, 65536);
		return await verifyCard(env, email, JSON.parse(new TextDecoder().decode(raw)));
	} catch {
		return null;
	}
}
