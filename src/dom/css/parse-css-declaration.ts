import { DynamicValue } from "../dynamic-value";
import { type CSSStyleDeclaration } from "./css-style-declaration";

const BACKSPACE = "\u{8}";
const LINE_TABULATION = "\u{B}";
const SHIFT_OUT = "\u{E}";
const UNIT_SEPARATOR = "\u{1F}";
const DELETE = "\u{7F}";
const REPLACEMENT_CHARACTER = "\u{FFFD}";

interface Declaration {
	property: string;
	value: string;
	important: boolean;
	/** `false` if the value is syntactically invalid, e.g. contains a stray `!` */
	valid: boolean;
}

interface PropertyValue {
	value: string;
	important: boolean;
	valid: boolean;
}

/**
 * Matches a hexadecimal escape (without the leading backslash): up to six hex
 * digits followed by an optional whitespace terminator (CRLF counts as one).
 */
const hexEscape = /^[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?/i;

/**
 * Matches characters which can be part of an identifier (without escapes).
 */
const identChar = /[\w\u{80}-\u{FFFF}-]/u;

/**
 * Matches a hexadecimal escape sequence capturing the hex digits.
 */
const hexEscapeDigits = /^\\([\da-f]{1,6})/i;

/**
 * Matches the `important` keyword, ASCII case-insensitive (the non-unicode `i`
 * flag does not match non-ASCII characters such as dotless `ı`).
 */
const importantKeyword = /^important$/i;

/**
 * Maps opening brackets to their closing counterpart.
 */
const closingBracket = new Map([
	["(", ")"],
	["[", "]"],
	["{", "}"],
]);

/**
 * Matches a hexadecimal escape at the end of the value.
 */
const trailingHexEscape = /\\[\da-f]{1,6}$/i;

/**
 * Matches the `url` function name, ASCII case-insensitive.
 */
const urlKeyword = /^url$/i;

/**
 * Matches ASCII uppercase letters `A-Z`.
 */
const asciiUppercase = /[A-Z]/g;

/**
 * Returns true if the character is CSS whitespace (space, tab or newline).
 * Unlike `String.prototype.trim()` other Unicode whitespace such as NBSP is
 * not whitespace in CSS (e.g. `--foo\u00a0` is a distinct property).
 */
function isWhitespace(ch: string | undefined): boolean {
	return ch === " " || ch === "\t" || ch === "\n" || ch === "\f" || ch === "\r";
}

/**
 * Returns true if the character is a CSS newline.
 */
function isNewline(ch: string): boolean {
	return ["\n", "\r", "\f"].includes(ch);
}

/**
 * Returns true if the character is a non-printable code point (U+0000 to
 * U+0008, U+000B, U+000E to U+001F or U+007F).
 */
function isNonPrintable(ch: string): boolean {
	return (
		ch <= BACKSPACE ||
		ch === LINE_TABULATION ||
		(ch >= SHIFT_OUT && ch <= UNIT_SEPARATOR) ||
		ch === DELETE
	);
}

/**
 * Returns true if the character at `index` is escaped, i.e. preceded by an odd
 * number of backslashes.
 */
function isEscaped(value: string, index: number): boolean {
	let i = index;
	while (i > 0 && value[i - 1] === "\\") {
		i--;
	}
	return (index - i) % 2 === 1;
}

/**
 * Trims leading and trailing CSS whitespace. Escaped whitespace (e.g. `a\ `)
 * is part of the preceding token and is kept. Uses a linear scan as a regular
 * expression for trailing whitespace backtracks quadratically on long internal
 * whitespace runs.
 */
function trimWhitespace(value: string): string {
	let begin = 0;
	let end = value.length;
	while (begin < end && isWhitespace(value[begin])) {
		begin++;
	}
	while (end > begin && isWhitespace(value[end - 1]) && !isEscaped(value, end - 1)) {
		end--;
	}
	return value.slice(begin, end);
}

/**
 * Strips the `!important` priority from the value, similar to how
 * `CSSStyleDeclaration.getPropertyValue()` returns the value without priority.
 * The priority and whether the value is valid are returned separately.
 */
function normalizePropertyValue(value: string | undefined): PropertyValue {
	if (!value) {
		return { value: "", important: false, valid: true };
	}
	const result = stripImportant(value);
	return { ...result, value: trimWhitespace(result.value) };
}

/**
 * Returns the length of the escape sequence at `index`:
 *
 * - A hexadecimal escape consumes up to six hex digits and an optional
 *   whitespace terminator, e.g. `\41\n` is a single escape.
 * - An escaped CRLF is treated as a single newline (CSS normalizes CRLF before
 *   tokenizing).
 * - Otherwise the backslash escapes the following character.
 */
function escapeLength(value: string, index: number): number {
	const match = hexEscape.exec(value.slice(index + 1, index + 9));
	if (match) {
		return 1 + match[0].length;
	}
	return value.startsWith("\\\r\n", index) ? 3 : 2;
}

/**
 * Scans the string starting at `start` and returns the index after it.
 * Unterminated strings run until the end of the input. Similar to browsers, an
 * unescaped newline ends the string as a bad string (`bad` is set) without
 * consuming the newline.
 */
function scanString(value: string, start: number): { end: number; bad: boolean } {
	const quote = value[start];
	let i = start + 1;
	while (i < value.length) {
		const ch = value[i];
		if (ch === quote) {
			return { end: i + 1, bad: false };
		}
		if (isNewline(ch)) {
			return { end: i, bad: true };
		}
		/* skip escaped characters, e.g. \" or an escaped newline */
		i += ch === "\\" ? escapeLength(value, i) : 1;
	}
	return { end: value.length, bad: false };
}

/**
 * Returns true if there is a valid escape at `index`, i.e. a backslash not
 * followed by a newline or the end of the input.
 */
function isValidEscape(value: string, index: number): boolean {
	if (value[index] !== "\\" || index + 1 >= value.length) {
		return false;
	}
	return !isNewline(value[index + 1]);
}

/**
 * Returns true if an identifier continues at `index`.
 */
function isIdentContinuation(value: string, index: number): boolean {
	if (index >= value.length) {
		return false;
	}
	return identChar.test(value[index]) || isValidEscape(value, index);
}

/**
 * Decodes a single escape sequence (including the leading backslash).
 */
function decodeEscape(escape: string): string {
	const match = hexEscapeDigits.exec(escape);
	if (!match) {
		return escape.slice(1);
	}
	const codePoint = Number.parseInt(match[1], 16);
	const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
	if (codePoint === 0 || codePoint > 0x10ffff || isSurrogate) {
		return REPLACEMENT_CHARACTER;
	}
	return String.fromCodePoint(codePoint);
}

/**
 * Decodes all valid escapes in the value, other characters are kept as-is.
 */
function decodeEscapes(value: string): string {
	let result = "";
	let i = 0;
	while (i < value.length) {
		if (isValidEscape(value, i)) {
			const length = escapeLength(value, i);
			result += decodeEscape(value.slice(i, i + length));
			i += length;
		} else {
			result += value[i];
			i++;
		}
	}
	return result;
}

/**
 * Consumes the identifier-like sequence starting at `start` and returns the
 * index after it together with its decoded name, e.g. `u\72l` decodes to `url`.
 */
function consumeIdent(value: string, start: number): { end: number; name: string } {
	let i = start;
	let name = "";
	while (isIdentContinuation(value, i)) {
		const length = value[i] === "\\" ? escapeLength(value, i) : 1;
		const part = value.slice(i, i + length);
		name += length > 1 ? decodeEscape(part) : part;
		i += length;
	}
	return { end: i, name };
}

/**
 * Returns the index after the unquoted URL whose content starts at `start`
 * (i.e. after `url(`) or `null` if it is a quoted `url("..")` which is a regular
 * function.
 *
 * Similar to browsers, an unquoted URL (valid or not) runs until the first
 * unescaped `)` so brackets, quotes and comment-like content inside it are kept
 * as-is. Unterminated URLs run until the end of the input.
 */
function findUrlEnd(value: string, start: number): number | null {
	let i = start;
	while (isWhitespace(value[i])) {
		i++;
	}
	if (value[i] === '"' || value[i] === "'") {
		return null;
	}
	while (i < value.length && value[i] !== ")") {
		i += value[i] === "\\" ? escapeLength(value, i) : 1;
	}
	return Math.min(i + 1, value.length);
}

/**
 * Returns true if the code point at `index` makes an unquoted URL a bad URL: a
 * quote, `(`, a non-printable code point or an invalid escape (`\` followed by
 * a newline, a `\` at the end of the input is valid).
 */
function isBadUrlCodePoint(value: string, index: number): boolean {
	const ch = value[index];
	if (ch === "\\") {
		/* a backslash at the end of the input is valid */
		return isNewline(value[index + 1] ?? "");
	}
	return ch === '"' || ch === "'" || ch === "(" || isNonPrintable(ch);
}

/**
 * Returns true if the whitespace at `index` inside an unquoted URL makes it a
 * bad URL, i.e. it is not followed by `)` or the end of the input.
 */
function isBadUrlWhitespace(value: string, index: number): boolean {
	let i = index;
	while (isWhitespace(value[i])) {
		i++;
	}
	return i < value.length && value[i] !== ")";
}

/**
 * Returns true if the unquoted URL whose content starts at `start` (i.e. after
 * `url(`) and ends at `end` is a bad URL: it contains a quote, `(`, a
 * non-printable code point, an invalid escape (`\` followed by a newline) or
 * whitespace not directly followed by `)` (or the end of the input).
 */
function isBadUrl(value: string, start: number, end: number): boolean {
	let i = start;
	while (isWhitespace(value[i])) {
		i++;
	}
	while (i < end && value[i] !== ")") {
		if (isWhitespace(value[i])) {
			return isBadUrlWhitespace(value, i);
		}
		if (isBadUrlCodePoint(value, i)) {
			return true;
		}
		i += value[i] === "\\" ? escapeLength(value, i) : 1;
	}
	return false;
}

/**
 * Returns the index after the identifier starting at `start`. If the
 * identifier is `url` (compared after decoding escapes, e.g. `u\72l`) followed
 * by `(` the unquoted URL is consumed as well.
 */
function findIdentEnd(value: string, start: number): number {
	const { end, name } = consumeIdent(value, start);
	if (value[end] === "(" && urlKeyword.test(name)) {
		return findUrlEnd(value, end + 1) ?? end;
	}
	return end;
}

/**
 * Returns true if a hash (`#foo`) or at-keyword (`@foo`) starts at `start`.
 */
function isHashOrAtKeyword(value: string, start: number): boolean {
	const ch = value[start];
	return (ch === "#" || ch === "@") && isIdentContinuation(value, start + 1);
}

/**
 * Returns the index after the token starting at `start` where a token is a
 * CDO (`<!--`), an identifier (including an unquoted URL), a hash or
 * at-keyword, an escaped character, a string, a comment or any other single
 * character. Unterminated comments run until the end of the input.
 */
function findTokenEnd(value: string, start: number): number {
	const ch = value[start];
	if (value.startsWith("<!--", start)) {
		/* CDO token: `<!--url(..)` is a URL, not the function `--url(` */
		return start + 4;
	}
	if (isIdentContinuation(value, start)) {
		return findIdentEnd(value, start);
	}
	if (isHashOrAtKeyword(value, start)) {
		/* `#url(` and `@url(` are not URLs */
		return consumeIdent(value, start + 1).end;
	}
	if (ch === "\\") {
		return start + escapeLength(value, start);
	}
	if (ch === '"' || ch === "'") {
		return scanString(value, start).end;
	}
	if (ch === "/" && value[start + 1] === "*") {
		const end = value.indexOf("*/", start + 2);
		return end === -1 ? value.length : end + 2;
	}
	return start + 1;
}

/**
 * Returns true if the token between `start` and `end` is a bad string (ended
 * by a newline) or a bad URL. Similar to browsers, a value containing such a
 * token is invalid.
 */
function isBadToken(value: string, start: number, end: number): boolean {
	const ch = value[start];
	if (ch === '"' || ch === "'") {
		return scanString(value, start).bad;
	}
	if (isIdentContinuation(value, start)) {
		/* the token extends past the identifier only for an unquoted URL */
		const identEnd = consumeIdent(value, start).end;
		return identEnd < end && isBadUrl(value, identEnd + 1, end);
	}
	return false;
}

/**
 * Scans the tokens of a value and returns the start of the last two
 * non-whitespace tokens, the number of top-level `!` tokens, whether any token
 * is a bad string or bad URL and whether a block is left unclosed.
 */
function scanValue(value: string): {
	prev: number;
	last: number;
	bangs: number;
	bad: boolean;
	unclosed: boolean;
} {
	const stack: string[] = [];
	let prev = -1;
	let last = -1;
	let bangs = 0;
	let bad = false;
	let i = 0;
	while (i < value.length) {
		const end = findTokenEnd(value, i);
		updateBlockStack(stack, value.slice(i, end));
		bad ||= isBadToken(value, i, end);
		if (!isWhitespace(value[i])) {
			prev = last;
			last = i;
		}
		if (value[i] === "!" && stack.length === 0) {
			bangs++;
		}
		i = end;
	}
	return { prev, last, bangs, bad, unclosed: stack.length > 0 };
}

/**
 * Strips a trailing top-level `!important` priority. The keyword is compared
 * after decoding escapes so `!\69mportant` is also stripped. Whitespace (and
 * comments, which have already been replaced with whitespace) is allowed
 * around it.
 *
 * A top-level `!` (i.e. not inside a string, block, URL or escaped) is only
 * allowed as part of the trailing priority, any other top-level `!` (e.g.
 * `a !important !important` or `a ! b`) makes the value invalid.
 * Likewise a bad string or bad URL token anywhere in the value makes it
 * invalid.
 */
function stripImportant(value: string): PropertyValue {
	const { prev, last, bangs, bad, unclosed } = scanValue(value);
	/* inside an unclosed block, e.g. `(a !important`, the priority is part of the
	 * block. The last token must be an identifier: `"important"` or
	 * `\69mportant\21` are not */
	const important =
		!unclosed &&
		prev !== -1 &&
		value[prev] === "!" &&
		importantKeyword.test(consumeIdent(value, last).name);
	return {
		value: important ? value.slice(0, prev) : value,
		important,
		valid: !bad && bangs === (important ? 1 : 0),
	};
}

/**
 * Tracks nested blocks: pushes the expected closing bracket for opening
 * brackets and pops when the expected closing bracket is found. Mismatched
 * closing brackets are ignored, similar to how browsers handle them.
 */
function updateBlockStack(stack: string[], part: string): void {
	const closing = closingBracket.get(part);
	if (closing) {
		stack.push(closing);
	} else if (part === stack.at(-1)) {
		stack.pop();
	}
}

/**
 * Returns the whitespace replacing the comment starting at `start`. A comment
 * ends a preceding hexadecimal escape without terminator (e.g. `\69` followed
 * by a comment and `mportant` is `i` and `mportant`, not `important`) so an
 * extra whitespace is added as terminator, otherwise the inserted whitespace
 * would be consumed by the escape and join the separate tokens.
 *
 * The original input is inspected rather than the declaration being built:
 * neither the escape nor the backslashes preceding it can contain whitespace or
 * extend past a previous comment (ending with `/`) or a top-level `;` so the
 * inspected characters are the same, and reading the original (flat) string
 * keeps parsing linear.
 */
function commentReplacement(value: string, start: number): string {
	const match = trailingHexEscape.exec(value.slice(Math.max(0, start - 7), start));
	if (match && !isEscaped(value, start - match[0].length)) {
		return "  ";
	}
	return " ";
}

/**
 * Split the declaration list into individual declarations.
 *
 * Similar to how browsers tokenize the declaration list:
 *
 * - Comments are replaced with whitespace (comment-like content inside strings is kept)
 *   preserving token boundaries.
 * - Declarations are split on `;` but not when inside a string, escaped (`\;`) or
 *   nested inside a block such as `(..)`, `[..]` or `{..}`, e.g. `url(data:image/png;base64,..)`.
 * - Unterminated strings, comments and blocks run until the end of the input.
 * - Empty declarations are omitted.
 */
function splitDeclarations(value: string): string[] {
	const declarations: string[] = [];
	const stack: string[] = [];
	/* parts of the current declaration, joined once the declaration ends */
	let current: string[] = [];
	let i = 0;
	while (i < value.length) {
		const start = i;
		const end = findTokenEnd(value, start);
		const part = value.slice(start, end);
		i = end;
		if (part === ";" && stack.length === 0) {
			declarations.push(current.join(""));
			current = [];
			continue;
		}
		updateBlockStack(stack, part);
		current.push(part.startsWith("/*") ? commentReplacement(value, start) : part);
	}
	declarations.push(current.join(""));
	/* declarations are not trimmed here (names and values are trimmed when
	 * normalized) as a trailing newline can end a bad string, e.g. `"a\n` */
	return declarations.filter((it) => trimWhitespace(it) !== "");
}

/**
 * Returns the index of the first `:` that is not part of an escape sequence
 * (e.g. `--a\:b`) or a string, or -1 if there is none.
 */
function findPropertyColon(value: string): number {
	let i = 0;
	while (i < value.length) {
		if (value[i] === ":") {
			return i;
		}
		i = findTokenEnd(value, i);
	}
	return -1;
}

function getCSSDeclarations(value: string): Declaration[] {
	return splitDeclarations(value).map((it): Declaration => {
		/* split on first colon only, the value itself may contain colons */
		const index = findPropertyColon(it);
		const property = index !== -1 ? it.slice(0, index) : it;
		const value = index !== -1 ? it.slice(index + 1) : undefined;
		return { property: normalizePropertyName(property), ...normalizePropertyValue(value) };
	});
}

/**
 * Returns true if the declaration is valid: the value must be syntactically
 * valid (e.g. no stray `!`) and non-empty, except for custom properties where
 * an empty value is valid.
 */
function isValidDeclaration(declaration: Declaration): boolean {
	const { property, value, valid } = declaration;
	return valid && (value !== "" || property.startsWith("--"));
}

/**
 * Normalize a CSS property name: escapes are decoded (e.g. `c\6flor` is
 * `color`) and property names are ASCII case-insensitive except custom
 * properties (`--foo`) which are case-sensitive. Only ASCII `A-Z` is lowercased
 * as Unicode case mapping could turn non-ASCII characters into ASCII letters.
 *
 * @internal
 */
export function normalizePropertyName(property: string): string {
	/* decode before checking for custom properties as `\2d-foo` is `--foo` */
	const name = decodeEscapes(trimWhitespace(property));
	return name.startsWith("--") ? name : name.replaceAll(asciiUppercase, (ch) => ch.toLowerCase());
}

/**
 * @internal
 */
export function parseCssDeclaration(value?: string | DynamicValue | null): CSSStyleDeclaration {
	if (!value || value instanceof DynamicValue) {
		return {};
	}
	/* similar to the cascade: an important declaration wins over a normal
	 * declaration, otherwise the last declaration wins */
	const result = new Map<string, string>();
	const important = new Set<string>();
	for (const declaration of getCSSDeclarations(value)) {
		const { property } = declaration;
		/* an invalid declaration is dropped by the cascade, it never overrides
		 * another declaration and is only retained (as written) if there is no
		 * other declaration for the property */
		if (!isValidDeclaration(declaration)) {
			if (!result.has(property)) {
				result.set(property, declaration.value);
			}
			continue;
		}
		if (important.has(property) && !declaration.important) {
			continue;
		}
		result.set(property, declaration.value);
		if (declaration.important) {
			important.add(property);
		}
	}
	/* `Object.fromEntries()` creates own properties even for names such as `__proto__` */
	return Object.fromEntries(result);
}
