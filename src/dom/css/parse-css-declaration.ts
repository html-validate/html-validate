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

/**
 * Returns the index after the string starting at `start`. Unterminated strings
 * run until the end of the input.
 */
function findStringEnd(value: string, start: number): number {
	const quote = value[start];
	let i = start + 1;
	while (i < value.length && value[i] !== quote) {
		/* skip escaped characters, e.g. \" */
		i += value[i] === "\\" ? 2 : 1;
	}
	return Math.min(i + 1, value.length);
}

/**
 * Returns the index after the token starting at `start` where a token is an
 * escaped character, a string, a comment or any other single character.
 * Unterminated comments run until the end of the input.
 */
function findTokenEnd(value: string, start: number): number {
	const ch = value[start];
	if (ch === "\\") {
		return start + 2;
	}
	if (ch === '"' || ch === "'") {
		return findStringEnd(value, start);
	}
	if (ch === "/" && value[start + 1] === "*") {
		const end = value.indexOf("*/", start + 2);
		return end === -1 ? value.length : end + 2;
	}
	return start + 1;
}

/**
 * Replaces CSS comments with whitespace, similar to how browsers treat comments
 * as token separators. Comment-like content inside strings is kept.
 */
function stripComments(value: string): string {
	if (!value.includes("/*")) {
		return value;
	}
	let result = "";
	let i = 0;
	while (i < value.length) {
		const end = findTokenEnd(value, i);
		const token = value.slice(i, end);
		result += token.startsWith("/*") ? " " : token;
		i = end;
	}
	return result;
}

function getCSSDeclarations(value: string): PropertyValuePair[] {
	return stripComments(value)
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
