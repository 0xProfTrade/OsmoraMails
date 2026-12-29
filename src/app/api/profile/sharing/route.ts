import { getCurrentUser } from "@/lib/auth/cookies";
import { isForeignBrowserRequest } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { readJsonBody } from "@/lib/http/request";
import { consentKey, founderAddress } from "@/lib/profile/public-identity";

async function sharing(request: Request) {
	if (isForeignBrowserRequest(request)) return new Response(null, { status: 403 });
	const env = getEnv();
	const viewer = await getCurrentUser(env, request);
	if (!viewer) return new Response(null, { status: 401 });
	const email = viewer.email.toLowerCase();
	if (!env.PROFILE_SIGNING_KEY || email === founderAddress) return new Response(null, { status: 204 });
	const key = consentKey(viewer.id, email);
	if (request.method === "PUT") {
		const body = await readJsonBody<{ enabled: boolean; email: string }>(request, 1024).catch(() => null);
		if (typeof body?.enabled !== "boolean" || body.email !== email) return new Response(null, { status: 400 });
		if (body.enabled) await env.BUCKET.put(key, "1");
		else await env.BUCKET.delete(key);
	}
	return Response.json({ email, enabled: !!await env.BUCKET.head(key), publicAvatars: env.PROFILE_PUBLIC_AVATARS === "true" }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = sharing;
export const PUT = sharing;
