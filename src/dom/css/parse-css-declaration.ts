import { DynamicValue } from "../dynamic-value";
import { type CSSStyleDeclaration } from "./css-style-declaration";

type PropertyValuePair = [property: string, value: string];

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
 */
function normalizePropertyValue(value: string | undefined): string {
	if (!value) {
		return "";
	}
	return trimWhitespace(stripImportant(value));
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
 * Returns the index after the string starting at `start`. Unterminated strings
 * run until the end of the input. Similar to browsers, an unescaped newline
 * ends the string (as an invalid string) without consuming the newline.
 */
function findStringEnd(value: string, start: number): number {
	const quote = value[start];
	let i = start + 1;
	while (i < value.length) {
		const ch = value[i];
		if (ch === quote) {
			return i + 1;
		}
		if (isNewline(ch)) {
			return i;
		}
		/* skip escaped characters, e.g. \" or an escaped newline */
		i += ch === "\\" ? escapeLength(value, i) : 1;
	}
	return value.length;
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
		return "\u{FFFD}";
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
		return findStringEnd(value, start);
	}
	if (ch === "/" && value[start + 1] === "*") {
		const end = value.indexOf("*/", start + 2);
		return end === -1 ? value.length : end + 2;
	}
	return start + 1;
}

/**
 * Strips a trailing top-level `!important` priority. The keyword is compared
 * after decoding escapes so `!\69mportant` is also stripped. Whitespace (and
 * comments, which have already been replaced with whitespace) is allowed
 * around it.
 */
function stripImportant(value: string): string {
	/* find the last two non-whitespace tokens */
	const stack: string[] = [];
	let prev = -1;
	let last = -1;
	let i = 0;
	while (i < value.length) {
		const end = findTokenEnd(value, i);
		updateBlockStack(stack, value.slice(i, end));
		if (!isWhitespace(value[i])) {
			prev = last;
			last = i;
		}
		i = end;
	}
	/* inside an unclosed block, e.g. `(a !important`, the priority is part of the block */
	if (stack.length > 0 || prev === -1 || value[prev] !== "!") {
		return value;
	}
	/* the last token must be an identifier: `"important"` or `\69mportant\21` are not */
	const { name } = consumeIdent(value, last);
	return importantKeyword.test(name) ? value.slice(0, prev) : value;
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
	return declarations.map(trimWhitespace).filter(Boolean);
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

function getCSSDeclarations(value: string): PropertyValuePair[] {
	return splitDeclarations(value).map((it): PropertyValuePair => {
		/* split on first colon only, the value itself may contain colons */
		const index = findPropertyColon(it);
		const property = index !== -1 ? it.slice(0, index) : it;
		const value = index !== -1 ? it.slice(index + 1) : undefined;
		return [normalizePropertyName(property), normalizePropertyValue(value)];
	});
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
	const pairs = getCSSDeclarations(value);
	return Object.fromEntries(pairs);
}
