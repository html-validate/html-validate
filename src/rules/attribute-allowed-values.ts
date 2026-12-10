import { type Attribute, type HtmlElement } from "../dom";
import { type DOMReadyEvent } from "../event";
import { type Location } from "../location";
import { type MetaAttribute, Validator } from "../meta";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";
import { walk } from "../utils/walk";

type AllowedValues = Pick<MetaAttribute, "enum" | "boolean" | "list">;

export interface RuleContext {
	element: string;
	attribute: string;
	/** The invalid value, or the invalid token for list attributes */
	value: string;
	allowed: AllowedValues;
}

function pick(attr: MetaAttribute): AllowedValues {
	const result: AllowedValues = {};
	if (attr.enum !== undefined) {
		result.enum = attr.enum;
	}
	if (attr.boolean !== undefined) {
		result.boolean = attr.boolean;
	}
	if (attr.list !== undefined) {
		result.list = attr.list;
	}
	return result;
}

function describeValue(context: RuleContext): string[] {
	const { allowed, attribute, element, value } = context;
	if (!allowed.list) {
		return [
			`The \`<${element}>\` element does not allow the attribute \`${attribute}\` to have the value \`"${value}"\`.`,
			"",
			"It must match one of the following:",
		];
	}
	const separator =
		allowed.list === true ? "whitespace-separated" : `\`"${allowed.list}"\`-separated`;
	return [
		`The \`<${element}>\` element does not allow the attribute \`${attribute}\` to contain the token \`"${value}"\`.`,
		"",
		`Each ${separator} token must match one of the following:`,
	];
}

export default class AttributeAllowedValues extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		const docs: RuleDocumentation = {
			description: "Attribute has invalid value.",
			url: ruleDocumentationUrl(__filename),
		};
		const { allowed } = context;
		if (allowed.enum) {
			const allowedList = allowed.enum.map((value) => {
				if (typeof value === "string") {
					return `- \`"${value}"\``;
				}
				if (value instanceof RegExp) {
					return `- \`${value.toString()}\``;
				}
				return `- ${value.name}`;
			});
			docs.description = [...describeValue(context), "", ...allowedList].join("\n");
		} else if (allowed.boolean) {
			docs.description = `The \`<${context.element}>\` attribute \`${context.attribute}\` must be a boolean attribute, e.g. \`<${context.element} ${context.attribute}>\``;
		}

		return docs;
	}

	public setup(): void {
		this.on("dom:ready", (event: DOMReadyEvent) => {
			const doc = event.document;
			walk.depthFirst(doc, (node: HtmlElement) => {
				const meta = node.meta;

				/* ignore rule if element has no meta or meta does not specify attribute
				 * allowed values */
				if (!meta?.attributes) {
					return;
				}

				for (const attr of node.attributes) {
					if (Validator.validateAttribute(attr, meta.attributes)) {
						continue;
					}

					const rule = meta.attributes[attr.key];
					if (this.reportInvalidTokens(node, attr, rule)) {
						continue;
					}

					const value = attr.value ? attr.value.toString() : "";
					const context: RuleContext = {
						element: node.tagName,
						attribute: attr.key,
						value,
						allowed: pick(rule),
					};
					const message = this.getMessage(attr);
					const location = this.getLocation(attr);
					this.report({
						node,
						message,
						location,
						context,
					});
				}
			});
		});
	}

	/**
	 * For list attributes each invalid token is reported individually with the
	 * location of the token.
	 *
	 * @returns `true` if at least one token was reported, `false` if the error
	 * should be reported for the attribute as a whole.
	 */
	private reportInvalidTokens(node: HtmlElement, attr: Attribute, rule: MetaAttribute): boolean {
		const { value, valueLocation } = attr;
		if (!rule.list || rule.boolean || typeof value !== "string" || !valueLocation) {
			return false;
		}

		const tokens = Validator.getAttributeTokens(attr, rule.list);
		let reported = false;
		for (const { item, location } of tokens.iterator()) {
			if (Validator.validateAttributeValue(item, rule)) {
				continue;
			}
			const context: RuleContext = {
				element: node.tagName,
				attribute: attr.key,
				value: item,
				allowed: pick(rule),
			};
			const message = `Attribute "${attr.key}" has invalid value "${item}"`;
			this.report({ node, message, location, context });
			reported = true;
		}
		return reported;
	}

	private getMessage(attr: Attribute): string {
		const { key, value } = attr;
		if (value !== null) {
			return `Attribute "${key}" has invalid value "${value.toString()}"`;
		}
		return `Attribute "${key}" is missing value`;
	}

	private getLocation(attr: Attribute): Location {
		return attr.valueLocation ?? attr.keyLocation;
	}
}
