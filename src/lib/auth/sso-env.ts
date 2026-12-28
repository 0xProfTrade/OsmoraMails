/** The single sign-on settings, each readable as `OSMORA_MAILS_<name>` or, as a fallback, the older `<name>`. */
export type SsoEnv = { [K in SsoVariable as `OSMORA_MAILS_${K}` | `0xProfTrade_${K}` | K]?: string };
export type SsoVariable = "OIDC_ISSUER" | "OIDC_CLIENT_ID" | "OIDC_CLIENT_SECRET" | "OIDC_LABEL" | "OIDC_REQUIRED_CLAIMS" | "PASSWORD_LOGIN";

/** The `OSMORA_MAILS_` value when it holds something, else the older name's value. */
export function ssoVar(env: SsoEnv, name: SsoVariable): string | undefined {
	const preferred = env[`OSMORA_MAILS_${name}`]?.trim();
	return preferred || env[`0xProfTrade_${name}`]?.trim() || env[name]?.trim() || undefined;
}
