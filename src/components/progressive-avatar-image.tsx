"use client";

import { useState } from "react";
import type { ProgressiveAvatarImageProps } from "./progressive-avatar-image-types";
import { rememberAvatarLoaded } from "./progressive-avatar-image-utils";

export function ProgressiveAvatarImage({ src, alt, className, onError }: ProgressiveAvatarImageProps) {
	const [failedFor, setFailedFor] = useState<string | null>(null);
	if (failedFor === src) return null;
	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={src}
			alt={alt}
			className={`aspect-square object-cover object-center ${className ?? ""}`}
			onLoad={() => rememberAvatarLoaded(src)}
			onError={() => {
				setFailedFor(src);
				onError?.();
			}}
		/>
	);
}
