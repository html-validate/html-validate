import { type HtmlElement } from "../htmlelement";
import { type Combinator, parseCombinator } from "./combinator";
import {
	type Condition,
	createAttributeCondition,
	createClassCondition,
	createIdCondition,
	createPseudoClassCondition,
} from "./condition";
import { type SelectorContext } from "./selector-context";
import { splitCompound } from "./split-compound";

/**
 * @internal
 */
export class Compound {
	public readonly combinator: Combinator;
	public readonly tagName: string;
	/** id required by this compound (from `#id` or `[id=".."]`) or `null` */
	public readonly id: string | null;
	private readonly selector: string;
	private readonly conditions: Condition[];

	public constructor(pattern: string) {
		/* eslint-disable-next-line regexp/no-misleading-capturing-group, regexp/no-super-linear-backtracking -- technical debt */
		const match = /^([+>~-]?)((?:\*|[^#.:[]+)?)([\s\S]*)$/.exec(pattern);
		/* istanbul ignore next: should not happen but throw proper error if it still happens */
		if (!match) {
			throw new Error(`Failed to create selector pattern from "${pattern}"`);
		}
		match.shift(); /* remove full matched string */
		this.selector = pattern;
		this.combinator = parseCombinator(match.shift(), pattern);
		this.tagName = match.shift() || "*"; // eslint-disable-line @typescript-eslint/prefer-nullish-coalescing -- empty string */
		this.conditions = Array.from(splitCompound(match[0]), (it) => this.createCondition(it));
		this.id = findId(this.conditions);
	}

	public match(node: HtmlElement, context: SelectorContext): boolean {
		return node.is(this.tagName) && this.conditions.every((cur) => cur.match(node, context));
	}

	private createCondition(pattern: string): Condition {
		switch (pattern.at(0)) {
			case ".":
				return createClassCondition(pattern.slice(1));
			case "#":
				return createIdCondition(pattern.slice(1));
			case "[":
				return createAttributeCondition(pattern.slice(1, -1));
			case ":":
				return createPseudoClassCondition(pattern.slice(1), this.selector);
			/* istanbul ignore next: fallback solution, splitCompound() only yields
			 * delimiter-prefixed conditions, so this branch is unreachable */
			default:
				throw new Error(`Failed to create selector condition for "${pattern}"`);
		}
	}
}

function findId(conditions: Condition[]): string | null {
	for (const condition of conditions) {
		if (condition.kind === "id") {
			return condition.id;
		}
		if (
			condition.kind === "attribute" &&
			condition.key.toLowerCase() === "id" &&
			condition.op === "=" &&
			condition.value !== undefined
		) {
			return condition.value;
		}
	}
	return null;
}
