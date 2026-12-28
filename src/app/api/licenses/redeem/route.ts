import { assertPrimaryAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { getLicenseStatus } from "@/lib/licenses/service";

export async function POST(request: Request) {
	const env = getEnv();
	let user;
	try {
		user = await requireUser(env, request);
		assertPrimaryAdmin(user);
	} catch {
		return new Response(null, { status: 403 });
	}
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== "object" || !("code" in body) || typeof body.code !== "string" || !/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(body.code)) {
		return new Response(null, { status: 400 });
	}
	const bridge = env.MAIL_LICENSER;
	if (!bridge) return new Response(null, { status: 503 });
	try {
		const { instanceId } = await getLicenseStatus(env);
		const result = await bridge.fetch("https://licenser.internal/redeem", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ code: body.code, email: user.email, instance: instanceId }),
		});
		return new Response(null, { status: result.status === 204 ? 204 : result.status === 400 ? 400 : 503 });
	} catch {
		return new Response(null, { status: 503 });
	}
}
