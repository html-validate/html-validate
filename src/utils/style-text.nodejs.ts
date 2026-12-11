import { type StyleTextOptions, styleText as nodeStyleText } from "node:util";

/**
 * Controls if text is colored:
 *
 * - `"auto"`: Node.js decides based on the stream and environment variables
 *   (`FORCE_COLOR`, `NO_COLOR`, etc).
 * - `"always"`: always colored, even if the stream does not support colors.
 * - `"never"`: never colored.
 *
 * @internal
 */
export type ColorMode = "auto" | "always" | "never";

/**
 * @internal
 */
export type StyleTextFormat = Parameters<typeof nodeStyleText>[0];

const state: { colorMode: ColorMode } = {
	colorMode: "auto",
};

/**
 * Set the global color mode used by `styleText()`.
 *
 * @internal
 */
export function setColorMode(mode: ColorMode): void {
	state.colorMode = mode;
}

/**
 * Get the global color mode used by `styleText()`.
 *
 * @internal
 */
export function getColorMode(): ColorMode {
	return state.colorMode;
}

/**
 * Wrapper around `util.styleText()` respecting the global color mode (see
 * `setColorMode()`).
 *
 * @internal
 */
export function styleText(
	format: StyleTextFormat,
	text: string,
	options?: StyleTextOptions,
): string {
	switch (state.colorMode) {
		case "auto":
			return nodeStyleText(format, text, options);
		case "always":
			return nodeStyleText(format, text, { ...options, validateStream: false });
		case "never":
			return text;
	}
}
