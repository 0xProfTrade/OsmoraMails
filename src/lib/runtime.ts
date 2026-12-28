/**
 * Where the app is running. On Cloudflare Workers the bindings come from
 * cloudflare:workers; the self-hosted Node server builds an equivalent env object and
 * publishes it on globalThis before Next starts, so route handlers reach it
 * the same way.
 */
declare global {
	var __OsmoraMailsNodeEnv: CloudflareEnv | undefined;
}

export function getNodeEnv(): CloudflareEnv | undefined {
	return globalThis.__OsmoraMailsNodeEnv;
}

const pluginEnvs = new WeakMap<CloudflareEnv, CloudflareEnv>();

/** Expose the installation key under the email-client spelling without copying Worker bindings. */
export function withPluginEnv(env: CloudflareEnv): CloudflareEnv {
	if (env.osmoramails_ENCRYPTION_KEY || !(env.OSMORA_MAILS_ENCRYPTION_KEY || env["Osmora-Mails_ENCRYPTION_KEY"])) return env;
	const existing = pluginEnvs.get(env);
	if (existing) return existing;
	const proxy = new Proxy(env, {
		get: (target, key) => key === "osmoramails_ENCRYPTION_KEY"
			? target.OSMORA_MAILS_ENCRYPTION_KEY || target["Osmora-Mails_ENCRYPTION_KEY"]
			: Reflect.get(target, key),
	});
	pluginEnvs.set(env, proxy);
	return proxy;
}

export function isNodeRuntime(env?: Pick<CloudflareEnv, "OSMORA_MAILS_RUNTIME">): boolean {
	return (env ?? getNodeEnv())?.OSMORA_MAILS_RUNTIME === "node";
}

/**
 * Vercel (docs/deploy-vercel.md). Without an env it reads the process: `next.config.ts` inlines the value into a Vercel
 * build, and no env object is published on `globalThis` there.
 */
export function isVercelRuntime(env?: Pick<CloudflareEnv, "OSMORA_MAILS_RUNTIME">): boolean {
	return (env ? env.OSMORA_MAILS_RUNTIME : process.env.OSMORA_MAILS_RUNTIME) === "vercel";
}

/** Anywhere but a Cloudflare Worker: no Email Worker, no Workers-set request URL or headers. */
export function isOffWorkers(env?: Pick<CloudflareEnv, "OSMORA_MAILS_RUNTIME">): boolean {
	return isNodeRuntime(env) || isVercelRuntime(env);
}

/** True when the app can talk to the Cloudflare API to manage zones and routing. */
export function hasCloudflareCredentials(env: Pick<CloudflareEnv, "CF_TOKEN" | "CF_API_KEY" | "CF_EMAIL">): boolean {
	return !!env.CF_TOKEN?.trim() || (!!env.CF_API_KEY?.trim() && !!env.CF_EMAIL?.trim());
}
