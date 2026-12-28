import type { ThreadUnreadTarget } from "./field-store";
import type { MessageMembershipFields } from "./list-membership";
import type { ReversibleMessageAction } from "./actions/types";

export const MESSAGES_CHANGED_EVENT = "Osmora-Mails:messages-changed";

// Legacy core emitters and public plugins use different names. Relay each
// original once so both caches and mounted lists see the same mutation.
const bridgeKey = Symbol.for("osmoramails.messages.bridge");
if (typeof window !== "undefined" && !Reflect.has(window, bridgeKey)) {
	const pluginEvent = "osmoramails:messages-changed";
	const relayed = new WeakSet<Event>();
	const relay = (event: Event) => {
		if (relayed.has(event)) return;
		const name = event.type === pluginEvent ? MESSAGES_CHANGED_EVENT : pluginEvent;
		const copy = new CustomEvent(name, { detail: getMessagesChangedDetail(event) });
		relayed.add(copy);
		window.dispatchEvent(copy);
	};
	window.addEventListener(MESSAGES_CHANGED_EVENT, relay);
	window.addEventListener(pluginEvent, relay);
	Reflect.set(window, bridgeKey, true);
}

export type MessageFieldPatch = {
	id: string;
	read?: boolean;
	starred?: boolean;
};

/** Authoritative membership state after the server applied a change. */
export type MessageMembershipState = MessageMembershipFields & {
	id: string;
};

export type MessagesChangedDetail = {
	kind?: "read" | "patch" | "removed" | "restored";
	messageIds?: string[];
	read?: boolean;
	/** Per-message field patches, used when a batch has mixed values. */
	patches?: MessageFieldPatch[];
	/**
	 * Absolute grouped unread targets for rows touched by this event. Consumers
	 * apply the target instead of incrementing a count they may already have
	 * changed, so a repeated desired value and a second event are both no-ops.
	 */
	threadTargets?: ThreadUnreadTarget[];
	/**
	 * The membership mutation. Optimistic events carry the action and input so a
	 * mounted row can derive its own target; committed events carry `states`.
	 */
	action?: ReversibleMessageAction | "delete";
	folderId?: string | null;
	snoozedUntil?: string | null;
	/** Applied state per message, only after the server confirmed the change. */
	states?: MessageMembershipState[];
	/** Optimistic facts stay in this tab; other tabs wait for the committed event. */
	localOnly?: boolean;
	/** Set by the realtime channel on events that did not originate in this tab. */
	realtime?: boolean;
};

export function dispatchMessagesChanged(detail?: MessagesChangedDetail): void {
	window.dispatchEvent(new CustomEvent<MessagesChangedDetail>(MESSAGES_CHANGED_EVENT, { detail }));
}

export function getMessagesChangedDetail(event: Event): MessagesChangedDetail | undefined {
	return (event as CustomEvent<MessagesChangedDetail>).detail;
}

export function isReadOnlyChange(event: Event): boolean {
	const detail = getMessagesChangedDetail(event);
	if (detail?.kind === "read") return true;
	if (detail?.kind !== "patch" || !detail.patches?.length) return false;
	return detail.patches.every((patch) => patch.read !== undefined && patch.starred === undefined);
}
