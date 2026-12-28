export function nativeEventId(uid: string): string | null {
	for (const suffix of ["@osmoramails", "@Osmora-Mails"]) {
		if (uid.endsWith(suffix)) return uid.slice(0, -suffix.length) || null;
	}
	return null;
}
