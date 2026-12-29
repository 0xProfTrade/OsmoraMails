import type { ReactNode } from "react";

type Appearance = { plan: "pro" | "team" | "business"; spectrum: boolean };
const labels = { pro: "Pro", team: "Team", business: "Business" };

export function PlanRing({ appearance, children }: { appearance?: Appearance | null; children: ReactNode }) {
	return (
		<span className="relative inline-flex shrink-0 rounded-full align-middle" title={appearance && labels[appearance.plan] || undefined}>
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
