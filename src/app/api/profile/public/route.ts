import { getEnv } from "@/lib/cloudflare";
import { readJsonBody } from "@/lib/http/request";
import { publishCard } from "@/lib/profile/public-identity";

export async function POST(request: Request) {
	const body = await readJsonBody<{ email?: string }>(request, 1024).catch(() => null);
	if (typeof body?.email !== "string" || body.email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(body.email)) {
		return new Response(null, { status: 400 });
	}
	const card = await publishCard(getEnv(), body.email.toLowerCase());
	return card ? Response.json(card, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 404 });
}
