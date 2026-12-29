"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { PlanBadge, PlanRing } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { normalizeEmailAddress } from "@/lib/email/address";
import type { LicensePlan } from "@/lib/licenses/types";

type Appearance = { plan: Exclude<LicensePlan, "community">; spectrum: boolean } | null;
type Item = { address: string; resolve: (value: Appearance) => void };
let pending: Item[] = [];

// React Query deduplicates each address. Batch distinct avatars on the same
// screen so an inbox doesn't generate one request per sender.
async function flush() {
	const items = pending;
	pending = [];
	for (let i = 0; i < items.length; i += 40) {
		const batch = items.slice(i, i + 40);
		let result: Appearance[] = [];
		try {
			const response = await authFetch("/api/profile/appearance", {
				method: "POST", headers: { "Content-Type": "application/json" },
				body: JSON.stringify(batch.map(item => item.address)),
				redirectOnUnauthorized: false, signal: AbortSignal.timeout(8000),
			});
			if (response.ok) result = await response.json();
		} catch {
			// Keep the underlying avatar available when the decoration is unavailable.
		}
		batch.forEach(({ resolve }, index) => resolve(result?.[index] ?? null));
	}
}

function useAppearance(email: string) {
	const address = normalizeEmailAddress(email);
	return useQuery({
		queryKey: ["profile-appearance", address],
		enabled: /^[^\s@]+@[^\s@]+$/.test(address) && address.length <= 254,
		queryFn: () => new Promise<Appearance>(resolve => {
			if (!pending.length) setTimeout(flush, 12);
			pending.push({ address, resolve });
		}),
		staleTime: 60_000, refetchOnMount: true, refetchOnWindowFocus: true,
	}).data;
}

export function ProfileRing({ email, children }: { email: string; children: ReactNode }) {
	const appearance = useAppearance(email);
	return <PlanRing appearance={appearance}>{children}</PlanRing>;
}

export function ProfilePlan({ email }: { email: string }) {
	const appearance = useAppearance(email);
	return appearance ? <PlanBadge {...appearance} /> : null;
}

export function RecipientMark({ email }: { email: string }) {
	const appearance = useAppearance(email);
	return appearance ? (
		<PlanRing appearance={appearance}>
			<span aria-hidden className="flex size-4 items-center justify-center rounded-full bg-surface text-2xs font-semibold uppercase text-fg">{email.charAt(0)}</span>
		</PlanRing>
	) : null;
}
