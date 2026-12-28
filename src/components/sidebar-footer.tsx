"use client";

import packageJson from "../../package.json";
import { useSidebar } from "./sidebar-state";
import { useShortcuts } from "./shortcuts";
import { Keyboard } from "@/components/icons";
import { Button } from "@/design-system";
import { useLanguage } from "./language-provider";

export function SidebarFooter() {
	const { t } = useLanguage();
	const { minimal } = useSidebar();
	const { openHelpModal, shortcutsEnabled, shortcutsPreferenceLoading } = useShortcuts();
	if (minimal) return null;

  return (
    <div className="px-3 pt-3 flex flex-col gap-2">
      {shortcutsEnabled && !shortcutsPreferenceLoading && (
        <Button variant="ghost" size="sm"
          type="button"
          onClick={openHelpModal}
          className="justify-between w-full px-2.5 py-1.5 text-xs text-fg-muted hover:text-fg hover:bg-surface-muted"
        >
          <span className="flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5 text-fg-muted" />
            {t("navigation.shortcuts")}
          </span>
          <kbd className="px-1.5 py-0.5 font-mono text-xs bg-surface border border-line rounded text-fg-muted">
            ?
          </kbd>
        </Button>
      )}
      <PoweredBy />
    </div>
  );
}

/** The version credit shared by the mail and Drive sidebars. */
export function PoweredBy({ className = "px-1" }: { className?: string }) {
	const { t } = useLanguage();
	return (
      <p className={`${className} text-xs text-fg-muted`}>
        {t("navigation.poweredBy")}{" "}
        <a
          href={`https://mail.osmora.asia/?ref=${typeof window !== "undefined" ? location.hostname : ""}&v=${packageJson.version}`}
          target="_blank"
          className="hover:underline text-fg-muted"
          rel="noreferrer"
        >
          OsmoMailer v{packageJson.version}
        </a>
      </p>
	);
}
