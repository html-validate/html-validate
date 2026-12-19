import { type DynamicValue, normalizePropertyName, parseCssDeclaration } from "../dom";
import { type AttributeEvent } from "../event";
import { type RuleDocumentation, type SchemaObject, Rule, ruleDocumentationUrl } from "../rule";

export interface RuleOptions {
	include: string[] | null;
	exclude: string[] | null;
	allowedProperties: string[];
	allowVariables: boolean;
}

const defaults: RuleOptions = {
	include: null,
	exclude: null,
	allowedProperties: ["display"],
	allowVariables: true,
};

export default class NoInlineStyle extends Rule<void, RuleOptions> {
	/**
	 * `allowedProperties` normalized the same way as parsed declarations so
	 * matching is case-insensitive.
	 */
	private readonly allowedProperties: string[];

	public constructor(options: Partial<RuleOptions>) {
		super({ ...defaults, ...options });
		this.allowedProperties = this.options.allowedProperties.map(normalizePropertyName);
	}

	public static override schema(): SchemaObject {
		return {
			exclude: {
				anyOf: [
					{
						items: {
							type: "string",
						},
						type: "array",
					},
					{
						type: "null",
					},
				],
			},
			include: {
				anyOf: [
					{
						items: {
							type: "string",
						},
						type: "array",
					},
					{
						type: "null",
					},
				],
			},
			allowedProperties: {
				items: {
					type: "string",
				},
				type: "array",
			},
			allowVariables: {
				type: "boolean",
			},
		};
	}

	public override documentation(): RuleDocumentation {
		const { allowVariables, allowedProperties } = this.options;
		const text = [
			"Inline style is not allowed.\n",
			"Inline style is a sign of unstructured CSS. Use class or ID with a separate stylesheet.\n",
		];
		if (allowedProperties.length > 0 || allowVariables) {
			text.push("Under the current configuration the following CSS properties are allowed:\n");
		}
		if (allowedProperties.length > 0) {
			text.push(allowedProperties.map((it) => `- \`${it}\``).join("\n"));
		}
		if (allowVariables) {
			text.push("- CSS variables (custom properties starting with `--`).\n");
		}
		return {
			description: text.join("\n"),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on(
			"attr",
			(event: AttributeEvent) => this.isRelevant(event),
			(event: AttributeEvent) => {
				const { value } = event;

				if (this.allPropertiesAllowed(value)) {
					return;
				}

				this.report({
					node: event.target,
					message: "Inline style is not allowed",
				});
			},
		);
	}

	private isRelevant(event: AttributeEvent): boolean {
		if (event.key !== "style") {
			return false;
		}

		const { include, exclude } = this.options;
		const key = event.originalAttribute ?? event.key;

		/* ignore attributes not present in "include" */
		if (include && !include.includes(key)) {
			return false;
		}

		/* ignore attributes present in "exclude" */
		if (exclude?.includes(key)) {
			return false;
		}

		return true;
	}

	private allPropertiesAllowed(value: string | DynamicValue | null): boolean {
		const { allowedProperties } = this;
		const { allowVariables } = this.options;

		/* quick path: no properties are allowed and variables are not allowed, no need to check each one individually */
		if (allowedProperties.length === 0 && !allowVariables) {
			return false;
		}

		const declarations = Object.keys(parseCssDeclaration(value));
		return (
			declarations.length > 0 &&
			declarations.every((it) => {
				if (allowVariables && it.startsWith("--")) {
					return true;
				}
				return allowedProperties.includes(it);
			})
		);
	}
}
