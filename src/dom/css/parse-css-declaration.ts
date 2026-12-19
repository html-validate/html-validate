import { DynamicValue } from "../dynamic-value";
import { type CSSStyleDeclaration } from "./css-style-declaration";

type PropertyValuePair = [property: string, value: string];

/**
 * Matches ASCII uppercase letters `A-Z`.
 */
const asciiUppercase = /[A-Z]/g;

/**
 * Matches a trailing `!important` priority.
 */
const importantPriority = /!\s*important\s*$/i;

/**
 * Property names are ASCII case-insensitive except custom properties
 * (`--foo`) which are case-sensitive. Only ASCII `A-Z` is lowercased as
 * Unicode case mapping could turn non-ASCII characters into ASCII letters.
 */
function normalizePropertyName(property: string): string {
	const name = property.trim();
	return name.startsWith("--") ? name : name.replaceAll(asciiUppercase, (ch) => ch.toLowerCase());
}

/**
 * Strips the `!important` priority from the value, similar to how
 * `CSSStyleDeclaration.getPropertyValue()` returns the value without priority.
 */
function normalizePropertyValue(value: string | undefined): string {
	if (!value) {
		return "";
	}
	return value.replace(importantPriority, "").trim();
}

function getCSSDeclarations(value: string): PropertyValuePair[] {
	return value
		.trim()
		.split(";")
		.filter(Boolean)
		.map((it): PropertyValuePair => {
			/* split on first colon only, the value itself may contain colons */
			const index = it.indexOf(":");
			const property = index !== -1 ? it.slice(0, index) : it;
			const value = index !== -1 ? it.slice(index + 1) : undefined;
			return [normalizePropertyName(property), normalizePropertyValue(value)];
		});
}

/**
 * @internal
 */
export function parseCssDeclaration(value?: string | DynamicValue | null): CSSStyleDeclaration {
	if (!value || value instanceof DynamicValue) {
		return {};
	}
	const pairs = getCSSDeclarations(value);
	return Object.fromEntries(pairs);
}
