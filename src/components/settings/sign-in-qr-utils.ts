/**
 * What the sign-in QR code encodes. The Osmora-Mails mobile app scans it to fill in
 * its sign-in form: `Osmora-Mails://signin?server=…&email=…&key=…`.
 */
export function buildSignInQrPayload({ server, email, key }: { server: string; email: string; key: string }): string {
	const params = new URLSearchParams({ server });
	if (email) params.set("email", email);
	params.set("key", key);
	return `Osmora-Mails://signin?${params.toString()}`;
}
