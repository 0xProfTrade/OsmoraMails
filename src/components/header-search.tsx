"use client";

import { isValidElement, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import clsx from "clsx";
import { Search, WindowsLogo } from "@/components/icons";
import { Button, IconButton, Input } from "@/design-system";
import type { HeaderSearchProps } from "./header-search-types";

// Released app-email versions supply the old shortcut as a trailing button.
// Keep the plugin's handler and leave clear buttons and other app actions alone.
function mailShortcut(trailing: ReactNode) {
	if (!isValidElement<ComponentProps<"button">>(trailing) || trailing.type !== "button") return trailing;
	const { children, onClick, title } = trailing.props;
	if (!isValidElement<{ children?: ReactNode }>(children) || children.props.children !== "⌘K") return trailing;
	const hint = `${title?.replace(/\s*\(?⌘\s*K\)?/i, "").trim() ?? ""} (Ctrl+K / Cmd+K)`;
	return (
		<Button variant="ghost" size="icon" type="button" onClick={onClick} title={hint} aria-label={hint}
			className="hidden gap-1 rounded-md border border-line bg-surface/70 px-2 py-0.5 text-xs text-fg-secondary shadow-sm hover:bg-surface sm:flex">
			<WindowsLogo weight="fill" className="size-3" aria-hidden />K
		</Button>
	);
}

// The header search shared by every layout. On phones it is an icon beside the menu button
// until tapped, then covers the header at full width; the wrapper still fills the row so
// whatever follows it stays pushed to the right.
export function HeaderSearch({ value, onChange, label, placeholder, onSubmit, trailing, inputProps, mobileEnd, inlineOnMobile, formClassName }: HeaderSearchProps) {
	const [expanded, setExpanded] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (expanded) inputRef.current?.focus();
	}, [expanded]);

	return (
		<div className={clsx("flex min-w-0 flex-1 items-center", mobileEnd && !expanded && "max-md:justify-end")}>
			{!inlineOnMobile && <IconButton
				type="button"
				onClick={() => setExpanded(true)}
				aria-label={label}
				className={clsx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0 hover:bg-surface-strong md:hidden", value ? "bg-accent-selected text-accent-strong" : "text-fg-secondary", expanded && "hidden")}
			>
				<Search className="h-5 w-5" />
			</IconButton>}
			<form
				role="search"
				onSubmit={(event) => { event.preventDefault(); onSubmit?.(); }}
				className={clsx("h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-accent-surface px-4 text-fg-secondary focus-within:ring-2 focus-within:ring-focus/30 transition-all md:flex", inlineOnMobile && "flex", !inlineOnMobile && (expanded ? "flex max-md:fixed max-md:inset-x-2 max-md:top-2 max-md:z-60 max-md:shadow-md" : "max-md:hidden"), formClassName)}
			>
				<Search className="h-5 w-5 shrink-0" />
				<Input
					ref={inputRef}
					{...inputProps}
					onBlur={() => setExpanded(false)}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					aria-label={label}
					placeholder={placeholder ?? label}
					className="h-full min-w-0 flex-1 bg-transparent text-base text-fg-body outline-none! shadow-none! border-none! placeholder:text-fg-muted"
				/>
				{inputProps?.["data-mail-search-input"] !== undefined ? mailShortcut(trailing) : trailing}
			</form>
		</div>
	);
}
