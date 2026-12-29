import type { ReactNode } from "react";
import { VerifiedSeal } from "@/components/icons";

type Appearance = { plan: "pro" | "team" | "business" | "enterprise"; spectrum: boolean; verified?: boolean };
const labels = { pro: "Pro", team: "Team", business: "Business", enterprise: "Enterprise" };
const founderTitle = "Founder & Developer · OsmoMailer";

export function FounderSeal() {
	return <span className="inline-flex shrink-0 align-middle text-accent" title={founderTitle}>
		<VerifiedSeal weight="fill" className="size-5" role="img" aria-label={founderTitle} />
	</span>;
}

export function PlanRing({ appearance, children }: { appearance?: Appearance | null; children: ReactNode }) {
	return (
		<span className="relative inline-flex shrink-0 rounded-full align-middle" title={appearance?.verified ? founderTitle : appearance && labels[appearance.plan] || undefined}>
			{children}
			{appearance && <span aria-hidden className="plan-ring" data-spectrum={appearance.spectrum} />}
			{appearance?.verified && <span className="pointer-events-none absolute -right-1 -bottom-1 flex rounded-full bg-surface"><FounderSeal /></span>}
		</span>
	);
}

export function PlanBadge({ plan, spectrum, verified }: Appearance) {
	return (
		<span className="mt-1 block w-fit">
			<span className="plan-badge inline-flex rounded-full px-2 py-0.5 text-xs font-semibold text-fg" data-spectrum={spectrum}>
				{labels[plan]}
			</span>
			{verified && <span className="mt-1 block whitespace-normal text-xs font-medium text-fg-secondary">{founderTitle}</span>}
		</span>
	);
}
