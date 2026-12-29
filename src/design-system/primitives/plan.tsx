import type { ReactNode } from "react";
import { VerifiedSeal } from "@/components/icons";

type Appearance = { plan: "pro" | "team" | "business" | "enterprise"; spectrum: boolean; verified?: boolean };
const labels = { pro: "Pro", team: "Team", business: "Business", enterprise: "Enterprise" };
const memberTitle = "Verified · osmora.asia";

export function MemberSeal() {
	return <span className="inline-flex shrink-0 align-middle text-accent" title={memberTitle}>
		<VerifiedSeal weight="fill" className="size-3.5" role="img" aria-label={memberTitle} />
	</span>;
}

/** @deprecated Use MemberSeal for signed domain members. */
export const FounderSeal = MemberSeal;

export function PlanRing({ appearance, children }: { appearance?: Appearance | null; children: ReactNode }) {
	return (
		<span className="relative inline-flex shrink-0 rounded-full align-middle" title={appearance ? labels[appearance.plan] : undefined}>
			{children}
			{appearance && <span aria-hidden className="plan-ring" data-spectrum={appearance.spectrum} />}
		</span>
	);
}

export function PlanBadge({ plan, spectrum }: Appearance) {
	return (
		<span className="mt-1 block w-fit">
			<span className="plan-badge inline-flex rounded-full px-2 py-0.5 text-xs font-semibold text-fg" data-spectrum={spectrum}>
				{labels[plan]}
			</span>
		</span>
	);
}
