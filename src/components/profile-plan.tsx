"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import type { ReactNode } from "react";
import { MemberSeal, PlanBadge, PlanRing } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { normalizeEmailAddress } from "@/lib/email/address";
import type { DisplayPlan } from "@/lib/profile/public-identity";

type Appearance = { plan: DisplayPlan; spectrum: boolean; name?: string; verified?: boolean; avatar?: string | null } | null;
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

export function useAppearance(email: string) {
	const address = normalizeEmailAddress(email);
	return useQuery({
		queryKey: ["profile-appearance", address],
		enabled: /^[^\s@]+@[^\s@]+$/.test(address) && address.length <= 254,
		queryFn: () => new Promise<Appearance>(resolve => {
			if (!pending.length) setTimeout(flush, 12);
			pending.push({ address, resolve });
		}),
		staleTime: 60_000, refetchOnMount: true, refetchOnWindowFocus: true, refetchInterval: 240_000,
	}).data;
}

export function ProfileRing({ email, children }: { email: string; children: ReactNode }) {
	const appearance = useAppearance(email);
	return <PlanRing appearance={appearance && appearance.plan !== "community" ? { ...appearance, plan: appearance.plan } : null}>{children}</PlanRing>;
}

export function ProfileTick({ email }: { email: string }) {
	return useAppearance(email)?.verified ? <MemberSeal /> : null;
}

export function ProfilePlan({ email }: { email: string }) {
	const appearance = useAppearance(email);
	return appearance && appearance.plan !== "community" ? <PlanBadge {...appearance} plan={appearance.plan} /> : null;
}

export function RecipientMark({ email }: { email: string }) {
	const appearance = useAppearance(email);
	return appearance && (appearance.avatar || appearance.plan !== "community") ? (
		<PlanRing appearance={appearance.plan === "community" ? null : { plan: appearance.plan, spectrum: appearance.spectrum }}>
			{appearance.avatar
				? <Image unoptimized width={16} height={16} alt="" className="size-4 rounded-full object-cover" src={appearance.avatar} />
				: <span aria-hidden className="flex size-4 items-center justify-center rounded-full bg-surface text-2xs font-semibold uppercase text-fg">{email.charAt(0)}</span>}
		</PlanRing>
	) : null;
}
