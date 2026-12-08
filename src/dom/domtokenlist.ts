import { type Location } from "../location";
import { type DynamicValue } from "./dynamic-value";
import { TokenList } from "./tokenlist";

/**
 * List of whitespace-separated tokens (similar to `DOMTokenList` in browsers),
 * e.g. the `class` attribute. Empty tokens are excluded.
 *
 * @public
 */
export class DOMTokenList extends TokenList {
	public constructor(value: string | DynamicValue | null, location: Location | null) {
		super(value, location, { delimiter: /[\t\n\r ]+/, skipEmpty: true });
	}
}
