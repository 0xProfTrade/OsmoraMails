import { getServerTranslator } from "@/lib/i18n/server";
import Link from "next/link";
import { ArrowRight, Check } from "@/components/icons";
import { TelegramRedeem } from "./telegram-redeem";
import { getEnv } from "@/lib/cloudflare";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  PageHeader,
} from "@/design-system";
import { LicenseActivation } from "./license-activation";
import { LICENSE_PLANS } from "./utils";

export default async function LicensesPage() {
  const t = await getServerTranslator();
  return (
    <div className="space-y-6">
      <PageHeader title={t("licenses.title")} description={t("licenses.description")} />
      {getEnv().MAIL_LICENSER && <TelegramRedeem />}
      <LicenseActivation>
      <>
      <div className="grid gap-4 md:grid-cols-3">
        {LICENSE_PLANS.map((plan) => {
          const Icon = plan.icon;
          return (
            <Card
              key={plan.name}
              className="rounded-3xl border-0 bg-surface p-6 flex flex-col"
            >
              <CardHeader className="space-y-4 py-0">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted text-fg">
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="relative">
                  <CardTitle>{plan.name}</CardTitle>
                  <p className="mt-2 text-6xl text-fg flex">
                    <span className="text-xs mt-2">$</span>
                    <b>{plan.price}</b>
                    {plan.originalPrice && (
                      <span className="absolute right-0 bottom-6 line-through text-base opacity-40">
                        ${plan.originalPrice}
                      </span>
                    )}
                  </p>
                </div>
                <CardDescription>{t(plan.descriptionKey)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-6 flex flex-col flex-1 min-h-0">
                {plan.featureKeys.map((feature) => (
                  <p
                    key={feature}
                    className="flex gap-2 text-sm text-fg-muted"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-fg" />
                    {t(feature)}
                  </p>
                ))}
                <span className="flex-1" />
                <Button asChild className="mt-4 w-full">
                  <Link href={`/licenses/${plan.id}`}>
                    {t("licenses.get", { plan: plan.name })}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="mt-3 text-fg-muted">{t("licenses.feeNote")}</p>
      </>
      </LicenseActivation>
    </div>
  );
}
