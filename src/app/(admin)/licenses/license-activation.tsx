"use client";

import { useEffect, useState } from "react";
import { Button, Card, CardContent, CardTitle, Input, Label, Radio, Skeleton, confirmDestructive } from "@/design-system";
import { authFetch } from "@/lib/auth/client";
import { LICENSE_STATUS_CHANGED_EVENT } from "@/lib/licenses/constants";
import type { ReactNode } from "react";
import { CheckCircle2 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import type { LicenseStatus } from "@/lib/licenses/types";
import type { ActivatableLicensePlan, LicenseAction } from "./types";
import { formatLicensePlan, loadLicenseStatus, runLicenseAction } from "./utils";

const ACTIVATION_PLANS = [
	{ id: "pro", name: "Pro", tagKey: "licenses.proTag" },
	{ id: "team", name: "Team", tagKey: "licenses.teamTag" },
	{ id: "business", name: "Business", tagKey: "licenses.businessTag" },
] as const satisfies readonly { id: ActivatableLicensePlan; name: string; tagKey: TranslationKey }[];

// children is the pricing grid: the activated card goes above it, the key form below.
export function LicenseActivation({ children, supportsShortKeys = false }: { children?: ReactNode; supportsShortKeys?: boolean }) {
	const { t } = useLanguage();
	const [license, setLicense] = useState<LicenseStatus | null>(null);
	const [licenseKey, setLicenseKey] = useState("");
	const [selectedPlan, setSelectedPlan] = useState<ActivatableLicensePlan>("pro");
	const [loading, setLoading] = useState(true);
	const [action, setAction] = useState<LicenseAction | null>(null);
	const [status, setStatus] = useState<string | null>(null);
	const code = licenseKey.trim().toUpperCase();
	const shortKey = supportsShortKeys && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code);

	useEffect(() => {
		if (!loading && location.hash === "#licenseKey") {
			document.getElementById("licenseKey")?.focus();
		}
	}, [loading]);

	useEffect(() => {
		let cancelled = false;
		loadLicenseStatus()
			.then((nextLicense) => {
				if (!cancelled) setLicense(nextLicense);
			})
			.catch((error) => {
				if (!cancelled) setStatus(error instanceof Error ? error.message : t("licenses.loadFailed"));
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	async function submit(nextAction: LicenseAction) {
		if (nextAction !== "deactivate" && !licenseKey.trim()) {
			setStatus(t("licenses.enterKey"));
			return;
		}
		if (nextAction === "deactivate" && !await confirmDestructive(t("licenses.deactivateConfirm"))) return;

		setAction(nextAction);
		setStatus(null);
		try {
			if (shortKey && nextAction !== "deactivate") {
				const response = await authFetch("/api/licenses/redeem", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ code }),
				});
				if (response.status !== 204) throw new Error(t("licenses.requestFailed"));
				setLicenseKey("");
				const updated = await loadLicenseStatus();
				setLicense(updated);
				if (!updated.managedExternally) throw new Error(t("licenses.requestFailed"));
				window.dispatchEvent(new Event(LICENSE_STATUS_CHANGED_EVENT));
				setStatus(t("licenses.activated"));
				window.location.replace("/licenses");
				return;
			}
			const nextLicense = await runLicenseAction(nextAction, licenseKey, nextAction === "activate" ? selectedPlan : undefined);
			setLicense(nextLicense);
			setLicenseKey("");
			setStatus(nextAction === "deactivate" ? t("licenses.deactivated") : nextAction === "validate" ? t("licenses.validated") : t("licenses.activated"));
		} catch (error) {
			setStatus(error instanceof Error ? error.message : t("licenses.requestFailed"));
			try {
				setLicense(await loadLicenseStatus());
			} catch {
				// Keep the last visible status when the local status endpoint is unavailable.
			}
		} finally {
			setAction(null);
		}
	}

	if (loading) return <>{children}<Skeleton className="h-64 w-full rounded-3xl" /></>;

	const hasActivation = !!license?.activatedAt && license.state !== "deactivated";

	return (
		<>
			{license?.active && <Card className="rounded-3xl border-0 bg-surface px-6">
				<CardContent className="flex items-start gap-4 py-8">
					<span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-success-tint text-success">
						<CheckCircle2 className="h-6 w-6" />
					</span>
					<div className="min-w-0 flex-1">
						<CardTitle>{t("licenses.activated")}</CardTitle>
						<p className="mt-2 text-sm leading-6 text-fg-muted">
							{t("licenses.activatedBody", { plan: license.displayPlan === "enterprise" ? "Enterprise" : formatLicensePlan(license.plan, t) })}
						</p>
						<p className="mt-1 text-sm text-fg-muted">{license.seatLimit === null ? t("licenses.seatsUnlimited") : t("licenses.seats", { limit: license.seatLimit })}</p>
						{!license.managedExternally && <Button type="button" variant="outline" className="mt-5" onClick={() => void submit("deactivate")} disabled={action !== null}>
							{action === "deactivate" ? t("licenses.deactivating") : t("licenses.deactivate")}
						</Button>}
						{!supportsShortKeys && status && <p role="status" className="mt-3 text-sm text-fg-muted">{status}</p>}
					</div>
				</CardContent>
			</Card>}
		{!license?.managedExternally && children}
		{!license?.managedExternally && (!license?.active || supportsShortKeys) && <Card className="rounded-3xl border-0 bg-surface px-6">
			<CardContent className="space-y-5 py-6">
				{hasActivation && license && !license.active && !shortKey && (
					<p className="rounded-2xl bg-warning-tint px-4 py-3 text-sm text-warning">
						{t("licenses.currentState", { state: license.state })}
					</p>
				)}
				{!hasActivation && !shortKey && (
					<div className="space-y-4">
						<Label className="mb-4">{t("licenses.haveLicense")}</Label>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mt-2" role="radiogroup" aria-label={t("licenses.product")}>
							{ACTIVATION_PLANS.map(({ id, name, tagKey }) => (
								<Label
									key={id}
									className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line p-4 has-checked:bg-surface-muted"
								>
									<Radio name="plan" checked={selectedPlan === id} disabled={action !== null} onChange={() => setSelectedPlan(id)} />
									<span><span className="block text-lg font-semibold text-fg">{name}</span>
									<span className="mt-1 block text-xs text-fg-muted">{t(tagKey)}</span></span>
								</Label>
							))}
						</div>
					</div>
				)}
				<div className="space-y-2">
					<Label htmlFor="licenseKey">{t("licenses.licenseKey")}</Label>
					<Input
						id="licenseKey"
						type="password"
						autoComplete="off"
						value={licenseKey}
						onChange={(event) => { setLicenseKey(event.target.value); setStatus(null); }}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !action && (!license?.active || shortKey)) void submit(hasActivation && !shortKey ? "validate" : "activate");
						}}
						placeholder={t("licenses.keyPlaceholder")}
						disabled={action !== null}
					/>
				</div>
				<div className="flex flex-wrap items-center gap-3">
					{hasActivation && !shortKey && !license?.active ? (
						<>
							<Button type="button" onClick={() => void submit("validate")} disabled={action !== null}>
								{action === "validate" ? t("licenses.validating") : t("licenses.validate")}
							</Button>
							<Button type="button" variant="outline" onClick={() => void submit("deactivate")} disabled={action !== null}>
								{action === "deactivate" ? t("licenses.deactivating") : t("licenses.deactivateShort")}
							</Button>
						</>
					) : (
						<Button type="button" onClick={() => void submit("activate")} disabled={action !== null || (!!license?.active && !shortKey)}>
							{action === "activate" ? t("licenses.activating") : t("licenses.activate")}
						</Button>
					)}
					{status && <p role="status" className="text-sm text-fg-muted">{status}</p>}
				</div>
			</CardContent>
		</Card>}
		</>
	);
}
