import { type Attribute, type HtmlElement, DOMTokenList, DynamicValue, TokenList } from "../dom";
import { decodeCharacterReferences } from "../utils/decode-character-references";
import {
	type CategoryOrTag,
	type MetaAttribute,
	type MetaAttributeNamedRegex,
	type Permitted,
	type PermittedEntry,
	type PermittedGroup,
	type PermittedOrder,
	type RequiredAncestors,
	type RequiredContent,
} from "./element";

const allowedKeys = new Set(["exclude"]);

/**
 * Helper class to validate elements against metadata rules.
 *
 * @internal
 */
/* eslint-disable-next-line @typescript-eslint/no-extraneous-class -- technical debt, should probably be plain functions maybe in an object */
export class Validator {
	/**
	 * Test if element is used in a proper context.
	 *
	 * @param node - Element to test.
	 * @param rules - List of rules.
	 * @returns `true` if element passes all tests.
	 */
	public static validatePermitted(node: HtmlElement, rules: Permitted | null): boolean {
		if (!rules) {
			return true;
		}
		return rules.some((rule) => {
			return this.validatePermittedRule(node, rule);
		});
	}

	/**
	 * Test if an element is used the correct amount of times.
	 *
	 * For instance, a `<table>` element can only contain a single `<tbody>`
	 * child. If multiple `<tbody>` exists this test will fail both nodes.
	 * Note that this is called on the parent but will fail the children violating
	 * the rule.
	 *
	 * @param children - Array of children to validate.
	 * @param rules - List of rules of the parent element.
	 * @returns `true` if the parent element of the children passes the test.
	 */
	public static validateOccurrences(
		children: HtmlElement[],
		rules: Permitted | null,
		cb: (node: HtmlElement, category: string) => void,
	): boolean {
		if (!rules) {
			return true;
		}
		let valid: boolean = true;
		for (const rule of rules) {
			/** @todo handle complex rules and not just plain arrays (but as of now
			 * there is no use-case for it) */
			// istanbul ignore next
			if (typeof rule !== "string") {
				return false;
			}

			// Check if the rule has a quantifier
			const [, category, quantifier] = /^(@?.*?)([*?]?)$/.exec(rule)!; // eslint-disable-line @typescript-eslint/no-non-null-assertion -- will always match
			const limit = category && quantifier && parseQuantifier(quantifier);

			if (!limit) {
				continue;
			}

			const siblings = children.filter((cur) => this.validatePermittedCategory(cur, rule, true));
			if (siblings.length <= limit) {
				continue;
			}

			// fail only the children above the limit (currently limit can only be 1)
			for (const child of siblings.slice(limit)) {
				cb(child, category);
			}
			valid = false;
		}
		return valid;
	}

	/**
	 * Validate elements order.
	 *
	 * Given a parent element with children and metadata containing permitted
	 * order it will validate each children and ensure each one exists in the
	 * specified order.
	 *
	 * For instance, for a `<table>` element the `<caption>` element must come
	 * before a `<thead>` which must come before `<tbody>`.
	 *
	 * @param children - Array of children to validate.
	 */
	public static validateOrder(
		children: HtmlElement[],
		rules: PermittedOrder | null,
		cb: (node: HtmlElement, prev: HtmlElement) => void,
	): boolean {
		if (!rules) {
			return true;
		}
		let i = 0;
		let prev: HtmlElement | null = null;
		for (const node of children) {
			const old = i;
			/* eslint-disable-next-line unicorn/no-computed-property-existence-check -- technical debt */
			while (rules[i] && !this.validatePermittedCategory(node, rules[i], true)) {
				i++;
			}

			if (i >= rules.length) {
				/* Second check is if the order is specified for this element at all. It
				 * will be unspecified in two cases:
				 * - disallowed elements
				 * - elements where the order doesn't matter
				 * In both of these cases no error should be reported. */
				const orderSpecified = rules.some((cur: string) =>
					this.validatePermittedCategory(node, cur, true),
				);
				if (orderSpecified) {
					/* eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- technical debt, should never happen */
					cb(node, prev!);
					return false;
				}

				/* if this element has unspecified order the index is restored so new
				 * elements of the same type can be specified again */
				i = old;
			}
			prev = node;
		}
		return true;
	}

	/**
	 * Validate element ancestors.
	 *
	 * Check if an element has the required set of elements. At least one of the
	 * selectors must match.
	 */
	public static validateAncestors(node: HtmlElement, rules: RequiredAncestors | null): boolean {
		if (!rules || rules.length === 0) {
			return true;
		}

		return rules.some((rule) => node.closest(rule));
	}

	/**
	 * Validate element required content.
	 *
	 * Check if an element has the required set of elements. At least one of the
	 * selectors must match.
	 *
	 * Returns `[]` when valid or a list of required but missing tagnames or
	 * categories.
	 */
	public static validateRequiredContent(
		node: HtmlElement,
		rules: RequiredContent | null,
	): CategoryOrTag[] {
		if (!rules || rules.length === 0) {
			return [];
		}

		return rules.filter((tagName) => {
			const haveMatchingChild = node.childElements.some((child) =>
				this.validatePermittedCategory(child, tagName, false),
			);
			return !haveMatchingChild;
		});
	}

	/**
	 * Test if an attribute has an allowed value and/or format.
	 *
	 * @param attr - Attribute to test.
	 * @param rules - Element attribute metadta.
	 * @returns `true` if attribute passes all tests.
	 */
	public static validateAttribute(
		attr: Attribute,
		rules: Record<string, MetaAttribute | undefined>,
	): boolean {
		const rule = rules[attr.key];
		if (!rule) {
			return true;
		}

		/* consider dynamic values as valid as there is no way to properly test them
		 * while using transformed sources, i.e. it must be tested when running in a
		 * browser instead */
		const value = attr.value;
		if (value instanceof DynamicValue) {
			return true;
		}

		const empty = value === null || value === "";

		/* if boolean is set the value can be either null, empty string or an
		 * ASCII case-insensitive match for the attribute key (already lowercase)
		 * (attribute-boolean-style regulates style) */
		if (rule.boolean) {
			return empty || asciiLowercase(decodeCharacterReferences(value)) === attr.key;
		}

		/* if omit is set the value can be either null or empty string
		 * (attribute-empty style regulates style) */
		if (rule.omit && empty) {
			return true;
		}

		if (rule.list) {
			return this.validateAttributeList(attr, rule.list, rule);
		}

		return this.validateAttributeValue(value, rule);
	}

	/**
	 * Split the value of a list attribute into tokens.
	 *
	 * When using a custom delimiter all tokens are kept as-is, including empty
	 * tokens. An omitted value is the same as the empty string and yields a
	 * single empty token. Dynamic values yield no tokens.
	 *
	 * @param attr - Attribute to tokenize.
	 * @param list - The `list` property from the attribute metadata.
	 * @returns The tokens of the attribute value.
	 */
	public static getAttributeTokens(attr: Attribute, list: true | string): TokenList {
		const { value } = attr;
		if (typeof list === "string") {
			return new TokenList(value ?? "", attr.valueLocation, { delimiter: list });
		}
		return new DOMTokenList(value, attr.valueLocation);
	}

	/**
	 * Validate each token in a list attribute, all tokens must be valid.
	 */
	private static validateAttributeList(
		attr: Attribute,
		list: true | string,
		rule: MetaAttribute,
	): boolean {
		const tokens = this.getAttributeTokens(attr, list);
		return tokens.every((token) => this.validateAttributeValue(token, rule));
	}

	/**
	 * Test if a single value (or a single token of a list attribute) matches
	 * the enumerated values of the attribute metadata.
	 *
	 * Character references are decoded before matching, e.g. `&#115;` is
	 * matched as `s`.
	 *
	 * @param value - Value to test, as written in the source.
	 * @param rule - Attribute metadata.
	 * @returns `true` if the value is allowed.
	 */
	public static validateAttributeValue(value: string | null, rule: MetaAttribute): boolean {
		/* skip attribute if it not have enumerated list */
		if (!rule.enum) {
			return true;
		}

		if (value === null) {
			return false;
		}

		const decoded = decodeCharacterReferences(value);
		const caseInsensitiveValue = asciiLowercase(decoded);

		return rule.enum.some((entry: string | RegExp | MetaAttributeNamedRegex) => {
			if (typeof entry === "string") {
				/* strings matched ASCII case-insensitive */
				return caseInsensitiveValue === asciiLowercase(entry);
			}
			if (entry instanceof RegExp) {
				/* bare RegExp (pre-expansion path, e.g. direct API usage) */
				return entry.test(decoded);
			}
			if (entry.pattern instanceof RegExp) {
				/* named pattern with RegExp */
				return entry.pattern.test(decoded);
			}
			throw new TypeError("RegExp was not precompiled when it should have been");
		});
	}

	private static validatePermittedRule(
		node: HtmlElement,
		rule: PermittedEntry,
		isExclude: boolean = false,
	): boolean {
		if (typeof rule === "string") {
			return this.validatePermittedCategory(node, rule, !isExclude);
		}
		if (Array.isArray(rule)) {
			return rule.every((inner: PermittedEntry) => {
				return this.validatePermittedRule(node, inner, isExclude);
			});
		}
		validateKeys(rule);
		if (rule.exclude) {
			if (Array.isArray(rule.exclude)) {
				return rule.exclude.every((inner: PermittedEntry) => {
					return !this.validatePermittedRule(node, inner, true);
				});
			}
			return !this.validatePermittedRule(node, rule.exclude, true);
		}
		return true;
	}

	/**
	 * Validate node against a content category.
	 *
	 * When matching parent nodes against permitted parents use the superset
	 * parameter to also match for `@flow`. E.g. if a node expects a `@phrasing`
	 * parent it should also allow `@flow` parent since `@phrasing` is a subset of
	 * `@flow`.
	 *
	 * @param node - The node to test against
	 * @param category - Name of category with `@` prefix or tag name.
	 * @param defaultMatch - The default return value when node categories is not known.
	 */
	/* eslint-disable-next-line complexity -- rule does not like switch */
	public static validatePermittedCategory(
		node: HtmlElement,
		category: string,
		defaultMatch: boolean,
	): boolean {
		const [, rawCategory] = /^(@?.*?)[*?]?$/.exec(category)!; // eslint-disable-line @typescript-eslint/no-non-null-assertion -- will always match

		/* match tagName when an explicit name is given */
		if (!rawCategory.startsWith("@")) {
			return node.matches(rawCategory);
		}

		/* if the meta entry is missing assume any content model would match */
		if (!node.meta) {
			return defaultMatch;
		}

		switch (rawCategory) {
			case "@meta":
				return node.meta.metadata as boolean;
			case "@flow":
				return node.meta.flow as boolean;
			case "@sectioning":
				return node.meta.sectioning as boolean;
			case "@heading":
				return node.meta.heading as boolean;
			case "@phrasing":
				return node.meta.phrasing as boolean;
			case "@embedded":
				return node.meta.embedded as boolean;
			case "@interactive":
				return node.meta.interactive as boolean;
			case "@script":
				return Boolean(node.meta.scriptSupporting);
			case "@form":
				return Boolean(node.meta.form);
			default:
				throw new Error(`Invalid content category "${category}"`);
		}
	}
}

/**
 * Lowercase ASCII letters only, other characters are kept as-is.
 *
 * @see https://infra.spec.whatwg.org/#ascii-lowercase
 */
function asciiLowercase(value: string): string {
	return value.replaceAll(/[A-Z]+/g, (match) => match.toLowerCase());
}

function validateKeys(rule: PermittedGroup): void {
	for (const key of Object.keys(rule)) {
		if (allowedKeys.has(key)) {
			continue;
		}

		const str = JSON.stringify(rule);
		throw new Error(`Permitted rule "${str}" contains unknown property "${key}"`);
	}
}

function parseQuantifier(quantifier: string): number | null {
	switch (quantifier) {
		case "?":
			return 1;
		case "*":
			return null;
		// istanbul ignore next
		default:
			throw new Error(`Invalid quantifier "${quantifier}" used`);
	}
}
