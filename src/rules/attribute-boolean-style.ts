import { type Attribute, type HtmlElement } from "../dom";
import { type AttributeEvent, type DOMReadyEvent } from "../event";
import { type Location } from "../location";
import { type MetaAttribute } from "../meta/element";
import { type RuleDocumentation, type SchemaObject, Rule, ruleDocumentationUrl } from "../rule";
import { asciiLowercase } from "../utils/ascii-lowercase";
import { decodeCharacterReferences } from "../utils/decode-character-references";
import { walk } from "../utils/walk";

interface RuleOptions {
	style: "omit" | "empty" | "name";
	ignoreCase: boolean;
}

const defaults: RuleOptions = {
	style: "omit",
	ignoreCase: false,
};

/**
 * @param attr - Attribute to test.
 * @param key - Attribute name as written in the source (`attr.key` is always
 * lowercase).
 */
type checkFunction = (attr: Attribute, key: string) => boolean;

export default class AttributeBooleanStyle extends Rule<void, RuleOptions> {
	private hasInvalidStyle: checkFunction;

	public constructor(options: Partial<RuleOptions>) {
		super({ ...defaults, ...options });
		this.hasInvalidStyle = parseStyle(this.options.style, this.options.ignoreCase);
	}

	public static override schema(): SchemaObject {
		return {
			style: {
				enum: ["empty", "name", "omit"],
				type: "string",
			},
			ignoreCase: {
				type: "boolean",
			},
		};
	}

	public override documentation(): RuleDocumentation {
		return {
			description: "Require a specific style when writing boolean attributes.",
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		/* attribute names are lowercased in the DOM, track the original name as
		 * written in the source (keyed by key location as it is shared between
		 * the event and the DOM attribute) */
		const originalKey = new WeakMap<Location, string>();
		this.on("attr", (event: AttributeEvent) => {
			if (!event.originalAttribute) {
				originalKey.set(event.keyLocation, event.key);
			}
		});

		this.on("dom:ready", (event: DOMReadyEvent) => {
			const doc = event.document;
			walk.depthFirst(doc, (node: HtmlElement) => {
				const meta = node.meta;

				/* ignore rule if element has no meta or meta does not specify attribute
				 * allowed values */
				if (!meta?.attributes) {
					return;
				}

				/* check all boolean attributes */
				for (const attr of node.attributes) {
					if (!this.isBoolean(attr, meta.attributes)) {
						continue;
					}

					/* ignore attribute if it is aliased by a dynamic value,
					 * e.g. ng-required or v-bind:required, since it will probably have a
					 * value despite the target attribute is a boolean. The framework is
					 * assumed to handle it properly */
					if (attr.originalAttribute) {
						continue;
					}

					const key = originalKey.get(attr.keyLocation) ?? attr.key;
					if (this.hasInvalidStyle(attr, key)) {
						this.report({
							node,
							message: reportMessage(key, this.options.style),
							location: attr.keyLocation,
						});
					}
				}
			});
		});
	}

	public isBoolean(attr: Attribute, rules: Record<string, MetaAttribute>): boolean {
		const meta = rules[attr.key] as MetaAttribute | undefined;
		return Boolean(meta?.boolean);
	}
}

function parseStyle(style: string, ignoreCase: boolean): checkFunction {
	switch (style.toLowerCase()) {
		case "omit":
			return (attr: Attribute) => attr.value !== null;
		case "empty":
			return (attr: Attribute) => attr.value !== "";
		case "name":
			/* attr.key is already lowercase */
			if (ignoreCase) {
				return (attr: Attribute) =>
					typeof attr.value !== "string" ||
					asciiLowercase(decodeCharacterReferences(attr.value)) !== attr.key;
			}
			return (attr: Attribute, key: string) =>
				typeof attr.value !== "string" || decodeCharacterReferences(attr.value) !== key;
		/* istanbul ignore next: covered by schema validation */
		default:
			throw new Error(`Invalid style "${style}" for "attribute-boolean-style" rule`);
	}
}

function reportMessage(key: string, style: string): string {
	switch (style.toLowerCase()) {
		case "omit":
			return `Attribute "${key}" should omit value`;
		case "empty":
			return `Attribute "${key}" value should be empty string`;
		case "name":
			return `Attribute "${key}" should be set to ${key}="${key}"`;
	}
	/* istanbul ignore next: the above switch should cover all cases */
	return "";
}
