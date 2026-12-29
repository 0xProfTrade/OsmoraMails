import { getCurrentUser } from "@/lib/auth/cookies";
import { isForeignBrowserRequest } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { readJsonBody } from "@/lib/http/request";
import { profileAppearance } from "@/lib/licenses/profile-appearance";

export async function POST(request: Request) {
	if (isForeignBrowserRequest(request)) return new Response(null, { status: 403 });
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return new Response(null, { status: 401 });
	const addresses = await readJsonBody(request, 16384).catch(() => null);
	if (!Array.isArray(addresses) || addresses.length > 40 || !addresses.every(address =>
		typeof address === "string" && address.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(address)
	)) return new Response(null, { status: 400 });
	return Response.json(await profileAppearance(env, user, addresses.map(address => address.toLowerCase())), {
		headers: { "Cache-Control": "private, no-store" },
	});
}
