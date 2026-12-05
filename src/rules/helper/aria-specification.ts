import { type AriaVersion } from "../../config";

const baseUrl = {
	"1.2": "https://www.w3.org/TR/wai-aria-1.2/",
	"1.3": "https://www.w3.org/TR/wai-aria-1.3/",
	latest: "https://w3c.github.io/aria/",
} as const;

const title = {
	"1.2": "WAI-ARIA 1.2",
	"1.3": "WAI-ARIA 1.3",
	latest: "the latest WAI-ARIA editor's draft",
} as const;

/**
 * Get the URL to the WAI-ARIA specification for the given version, optionally
 * linking to an anchor in it.
 *
 * Roles and states/properties use their name as anchor, e.g. `radio` or
 * `aria-invalid`.
 *
 * @internal
 * @param version - Configured ARIA version.
 * @param anchor - Optional anchor (without leading `#`).
 */
export function ariaSpecificationUrl(version: AriaVersion, anchor?: string): string {
	const url = baseUrl[version];
	return anchor ? `${url}#${anchor}` : url;
}

/**
 * Get a short tag for the ARIA version, suitable as a suffix in error
 * messages, e.g. `aria-1.2`.
 *
 * @internal
 */
export function ariaVersionTag(version: AriaVersion): string {
	return `aria-${version}`;
}

/**
 * Get a human readable title for the ARIA version, suitable for prose in
 * documentation, e.g. `WAI-ARIA 1.2`.
 *
 * @internal
 */
export function ariaVersionTitle(version: AriaVersion): string {
	return title[version];
}
