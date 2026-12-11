import { type HtmlElement } from "../../dom";
import { type DOMReadyEvent } from "../../event";
import { type RuleDocumentation, type SchemaObject, Rule, ruleDocumentationUrl } from "../../rule";
import { inAccessibilityTree } from "../helper/a11y";

interface RuleOptions {
	allowEmpty: boolean;
	alias: string | string[];
}

const defaults: RuleOptions = {
	allowEmpty: true,
	alias: [],
};

type AltKind = "missing" | "empty" | "whitespace" | "text";

function classifyAlt(node: HtmlElement): AltKind {
	const alt = node.getAttribute("alt");
	if (!alt) {
		return "missing";
	}
	if (alt.isDynamic) {
		return "text";
	}
	const value = alt.value?.toString() ?? "";
	if (value === "") {
		return "empty";
	}
	return value.trim() === "" ? "whitespace" : "text";
}

export default class H37 extends Rule<void, RuleOptions> {
	public constructor(options: Partial<RuleOptions>) {
		super({ ...defaults, ...options });

		/* ensure alias is array */
		if (!Array.isArray(this.options.alias)) {
			this.options.alias = [this.options.alias];
		}
	}

	public static override schema(): SchemaObject {
		return {
			alias: {
				anyOf: [
					{
						items: {
							type: "string",
						},
						type: "array",
					},
					{
						type: "string",
					},
				],
			},
			allowEmpty: {
				type: "boolean",
			},
		};
	}

	public override documentation(): RuleDocumentation {
		return {
			description:
				"Both HTML5 and WCAG 2.0 requires images to have a alternative text for each image.",
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on("dom:ready", (event: DOMReadyEvent) => {
			const { document } = event;
			const nodes = document.querySelectorAll("img");
			for (const node of nodes) {
				this.validateNode(node);
			}
		});
	}

	private validateNode(node: HtmlElement): void {
		/* ignore images with aria-hidden="true" or role="presentation" */
		if (!inAccessibilityTree(node)) {
			return;
		}

		/* validate plain alt-attribute */
		const kind = classifyAlt(node);
		if (kind === "text" || (kind === "empty" && this.options.allowEmpty)) {
			return;
		}

		/* validate if any non-empty alias is present */
		for (const attr of this.options.alias) {
			if (node.getAttribute(attr)) {
				return;
			}
		}

		const tag = node.annotatedName;
		const alt = node.getAttribute("alt");
		if (!alt) {
			this.report({
				node,
				message: `${tag} is missing required "alt" attribute`,
				location: node.location,
			});
			return;
		}

		const message =
			kind === "whitespace"
				? `${tag} cannot have whitespace-only "alt" attribute`
				: `${tag} cannot have empty "alt" attribute`;
		this.report({
			node,
			message,
			location: alt.keyLocation,
		});
	}
}
