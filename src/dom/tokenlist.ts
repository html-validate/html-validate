import { type Location, sliceLocation } from "../location";
import { DynamicValue } from "./dynamic-value";

/**
 * Options for {@link TokenList}.
 *
 * @public
 */
export interface TokenListOptions {
	/**
	 * Delimiter separating tokens, either a literal string or a regular
	 * expression. The regular expression must not match the empty string.
	 */
	readonly delimiter: string | RegExp;

	/**
	 * If `true` ASCII whitespace surrounding each token is removed (the token
	 * location excludes the whitespace).
	 */
	readonly trim?: boolean;

	/**
	 * If `true` empty tokens are excluded from the list (after trimming).
	 */
	readonly skipEmpty?: boolean;
}

interface Result {
	tokens: string[];
	locations: Location[] | null;
}

interface Match {
	index: number;
	length: number;
}

const asciiWhitespace = new Set(["\t", "\n", "\f", "\r", " "]);

type DelimiterMatcher = (text: string, from: number) => Match | null;

/**
 * Create a function to find the next delimiter at or after a given position.
 *
 * Regular expressions are executed on the original text (from the given
 * position) so anchors and lookbehinds see the full value. A private copy is
 * used so the `lastIndex` of the passed expression is not modified.
 */
function createDelimiterMatcher(delimiter: string | RegExp): DelimiterMatcher {
	if (typeof delimiter === "string") {
		return (text, from) => {
			const index = text.indexOf(delimiter, from);
			return index !== -1 ? { index, length: delimiter.length } : null;
		};
	}
	const flags = `${delimiter.flags.replaceAll(/[gy]/g, "")}g`;
	/* eslint-disable-next-line security/detect-non-literal-regexp -- makes copy of existing one only */
	const pattern = new RegExp(delimiter, flags);
	return (text, from) => {
		pattern.lastIndex = from;
		const match = pattern.exec(text);
		if (!match) {
			return null;
		}
		if (match[0].length === 0) {
			throw new Error("TokenList delimiter must not match the empty string");
		}
		return { index: match.index, length: match[0].length };
	};
}

/**
 * Returns the range `[begin, end)` with surrounding ASCII whitespace excluded.
 */
function trimRange(text: string, begin: number, end: number): [number, number] {
	while (begin < end && asciiWhitespace.has(text[begin])) {
		begin++;
	}
	while (end > begin && asciiWhitespace.has(text[end - 1])) {
		end--;
	}
	return [begin, end];
}

/**
 * Yields the range `[begin, end)` of each segment between delimiters.
 */
function* segments(text: string, delimiter: string | RegExp): Generator<[number, number]> {
	const findDelimiter = createDelimiterMatcher(delimiter);
	let begin = 0;
	for (;;) {
		const match = findDelimiter(text, begin);
		if (!match) {
			yield [begin, text.length];
			return;
		}
		yield [begin, match.index];
		begin = match.index + match.length;
	}
}

function parse(text: string, baseLocation: Location | null, options: TokenListOptions): Result {
	const { delimiter, trim = false, skipEmpty = false } = options;
	const tokens: string[] = [];
	const locations: Location[] = [];
	for (const segment of segments(text, delimiter)) {
		const [begin, end] = trim ? trimRange(text, ...segment) : segment;
		if (skipEmpty && begin === end) {
			continue;
		}
		tokens.push(text.slice(begin, end));
		if (baseLocation) {
			locations.push(sliceLocation(baseLocation, begin, end, text));
		}
	}
	return { tokens, locations: baseLocation ? locations : null };
}

/**
 * List of tokens separated by a configurable delimiter, with the source
 * location of each token.
 *
 * Unlike {@link DOMTokenList} empty tokens are retained unless `skipEmpty` is
 * set, e.g. `"a,,b"` with the delimiter `","` yields `["a", "", "b"]` and the
 * empty string yields `[""]`.
 *
 * @public
 * @since %version%
 */
export class TokenList extends Array<string> {
	/**
	 * The original value the tokens were parsed from, or the expression if the
	 * value is dynamic. Empty string if the value is `null`.
	 */
	public readonly value: string;

	private readonly locations: Location[] | null;

	/**
	 * Parse a value into tokens.
	 *
	 * Dynamic and `null` values yield an empty list.
	 *
	 * @param value - Value to parse.
	 * @param location - Source location of the value, used to calculate the
	 * location of each token. If `null` the token locations are not available.
	 * @param options - Options for parsing the value.
	 * @throws Error if the delimiter is an empty string or a regular expression
	 * matching the empty string.
	 */
	public constructor(
		value: string | DynamicValue | null,
		location: Location | null,
		options: TokenListOptions,
	) {
		/* static `Array` methods such as `of()` call the constructor with only the length */
		if (typeof value === "string") {
			/* an empty delimiter would never advance the parser */
			if (options.delimiter === "") {
				throw new Error("TokenList delimiter must not be empty");
			}
			const { tokens, locations } = parse(value, location, options);
			super();
			/* tokens are appended one by one as spreading them into the
			 * constructor would exceed the argument limit for large lists */
			for (const token of tokens) {
				this.push(token);
			}
			this.locations = locations;
		} else {
			/* species constructor (e.g. `map()` in subclasses) passes the requested length */
			const length: unknown = value;
			super(typeof length === "number" ? length : 0);
			this.locations = null;
		}

		if (value instanceof DynamicValue) {
			this.value = value.expr;
		} else if (typeof value === "string") {
			this.value = value;
		} else {
			this.value = "";
		}
	}

	/**
	 * Inherited array methods such as `filter()` and `map()` return plain arrays
	 * as the resulting tokens no longer correspond to the original value.
	 */
	public static override get [Symbol.species](): ArrayConstructor {
		return Array;
	}

	/**
	 * Get a token by index.
	 *
	 * @param n - Index of the token.
	 * @returns The token or `undefined` if the index is out of range.
	 */
	public item(n: number): string | undefined {
		return this[n];
	}

	/**
	 * Get the source location of a token by index.
	 *
	 * @param n - Index of the token.
	 * @returns The location or `undefined` if the index is out of range.
	 * @throws Error if the list was created without a base location.
	 */
	public location(n: number): Location | undefined {
		if (this.locations) {
			return this.locations[n];
		}
		throw new Error("Trying to access token location when base location isn't set");
	}

	/**
	 * Test if the list contains a given token.
	 *
	 * @param token - Token to search for (case-sensitive).
	 * @returns `true` if the token is present in the list.
	 */
	public contains(token: string): boolean {
		return this.includes(token);
	}

	/**
	 * Iterate over all tokens together with their index and source location.
	 *
	 * Requires the list to be created with a base location.
	 *
	 * @throws Error if the list was created without a base location (when the
	 * list is non-empty).
	 */
	public *iterator(): Generator<{ index: number; item: string; location: Location }> {
		for (let index = 0; index < this.length; index++) {
			/* eslint-disable @typescript-eslint/no-non-null-assertion -- as we loop over length this should always be set */
			const item = this.item(index)!;
			const location = this.location(index)!;
			/* eslint-enable @typescript-eslint/no-non-null-assertion */
			yield { index, item, location };
		}
	}
}
