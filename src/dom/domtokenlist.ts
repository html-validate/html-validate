import { type Location } from "../location";
import { type DynamicValue } from "./dynamic-value";
import { TokenList } from "./tokenlist";

/**
 * List of ASCII whitespace-separated tokens (similar to `DOMTokenList` in browsers),
 * e.g. the `class` attribute. Empty tokens are excluded.
 *
 * @public
 */
export class DOMTokenList extends TokenList {
	public constructor(value: string | DynamicValue | null, location: Location | null) {
		super(value, location, { delimiter: /[\t\n\f\r ]+/, skipEmpty: true });
	}

	/**
	 * Unlike {@link TokenList} inherited array methods such as `filter()` and
	 * `map()` return a `DOMTokenList` (retained for backwards compatibility).
	 * The resulting list has no `value` or token locations.
	 *
	 * Typed as `ArrayConstructor` as required by `Array` (actually returns
	 * `DOMTokenList`), thus marked internal to keep it out of the public API.
	 *
	 * @internal
	 */
	public static override get [Symbol.species](): ArrayConstructor {
		/* the species constructor is only called with the length, which is
		 * handled by the `TokenList` constructor */
		return this as unknown as ArrayConstructor;
	}
}
