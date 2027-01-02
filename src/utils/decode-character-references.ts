import entities from "../elements/entities.json";

const REPLACEMENT_CHARACTER = "\u{FFFD}";

const namedReferences: Partial<Record<string, string>> = entities;

/* length of the longest named reference, excluding the leading "&" */
const maxNameLength = Math.max(...Object.keys(entities).map((it) => it.length - 1));

/**
 * Numeric character references in the C1 control range are replaced with the
 * windows-1252 character, same as browsers.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#numeric-character-reference-end-state
 */
const c1Replacements: Partial<Record<number, number>> = {
	0x80: 0x20ac,
	0x82: 0x201a,
	0x83: 0x0192,
	0x84: 0x201e,
	0x85: 0x2026,
	0x86: 0x2020,
	0x87: 0x2021,
	0x88: 0x02c6,
	0x89: 0x2030,
	0x8a: 0x0160,
	0x8b: 0x2039,
	0x8c: 0x0152,
	0x8e: 0x017d,
	0x91: 0x2018,
	0x92: 0x2019,
	0x93: 0x201c,
	0x94: 0x201d,
	0x95: 0x2022,
	0x96: 0x2013,
	0x97: 0x2014,
	0x98: 0x02dc,
	0x99: 0x2122,
	0x9a: 0x0161,
	0x9b: 0x203a,
	0x9c: 0x0153,
	0x9e: 0x017e,
	0x9f: 0x0178,
};

/* the semicolon is optional for numeric references, named references are
 * matched (case-sensitive) by the longest prefix of the alphanumeric run */
const characterReference = /&(?:#x([\da-f]+);?|#(\d+);?|([\da-z]+;?))/gi;

const alphanumeric = /^[\da-z]$/i;

function decodeCodePoint(codePoint: number): string {
	const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
	if (codePoint === 0 || codePoint > 0x10ffff || isSurrogate) {
		return REPLACEMENT_CHARACTER;
	}
	return String.fromCodePoint(c1Replacements[codePoint] ?? codePoint);
}

/**
 * Decode the longest named character reference that is a prefix of `name`.
 *
 * In attribute values a legacy reference (one without the trailing
 * semicolon) followed by `=` or an alphanumeric character is kept as-is, for
 * historical reasons.
 *
 * @param match - The matched text, starting with `&`.
 * @param name - The alphanumeric run following `&`, including an optional `;`.
 * @param following - The character following the match.
 */
function decodeNamedReference(match: string, name: string, following: string): string {
	for (let length = Math.min(name.length, maxNameLength); length > 0; length--) {
		const characters = namedReferences[`&${name.slice(0, length)}`];
		if (characters === undefined) {
			continue;
		}
		const rest = name.slice(length);
		const next = rest === "" ? following : rest.charAt(0);
		if (!name.slice(0, length).endsWith(";") && (next === "=" || alphanumeric.test(next))) {
			return match;
		}
		return characters + rest;
	}
	return match;
}

/**
 * Decode the character references (numeric and named) in an attribute value
 * the same way an HTML parser does. Text that is not a valid character
 * reference, such as an ambiguous ampersand, is kept as-is.
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html#character-reference-state
 * @param text - Attribute value as written in the source.
 * @returns The decoded value.
 */
export function decodeCharacterReferences(text: string): string {
	if (!text.includes("&")) {
		return text;
	}
	return text.replaceAll(
		characterReference,
		(
			match: string,
			hex: string | undefined,
			decimal: string | undefined,
			name: string | undefined,
			offset: number,
		): string => {
			if (hex !== undefined) {
				return decodeCodePoint(Number.parseInt(hex, 16));
			}
			if (decimal !== undefined) {
				return decodeCodePoint(Number(decimal));
			}
			const following = text.charAt(offset + match.length);
			return decodeNamedReference(match, String(name), following);
		},
	);
}
