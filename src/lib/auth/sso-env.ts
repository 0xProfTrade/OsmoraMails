/** The single sign-on settings, each readable as `0xProfTrade_<name>` or, as a fallback, the older `<name>`. */
export type SsoEnv = { [K in SsoVariable as `0xProfTrade_${K}` | K]?: string };
export type SsoVariable = "OIDC_ISSUER" | "OIDC_CLIENT_ID" | "OIDC_CLIENT_SECRET" | "OIDC_LABEL" | "OIDC_REQUIRED_CLAIMS" | "PASSWORD_LOGIN";

/** The `0xProfTrade_` value when it holds something, else the older name's value. */
export function ssoVar(env: SsoEnv, name: SsoVariable): string | undefined {
	const preferred = env[`0xProfTrade_${name}`]?.trim();
	return preferred ? preferred : env[name]?.trim() || undefined;
}
