import { type AttributeEvent } from "../event";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";
import {
	ariaSpecificationUrl,
	ariaVersionTag,
	ariaVersionTitle,
	getKnownAriaAttributes,
	isPatternAttribute,
} from "./helper";

export interface RuleContext {
	tagName: string;
	attr: string;
	/** `true` if the attribute is an `aria-*` attribute not defined by the configured WAI-ARIA version */
	aria?: boolean;
}

const skipPatterns: RegExp[] = [/^:/, /^@/, /^ng-/i, /^v-/i, /^x-/i, /^\[/, /^#/];

function isKnownDynamicAttr(attr: string): boolean {
	return skipPatterns.some((pattern) => pattern.test(attr));
}

export default class NoUnknownAttributes extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		if (context.aria) {
			const ariaVersion = this.getAriaVersion();
			const title = ariaVersionTitle(ariaVersion);
			const url = ariaSpecificationUrl(ariaVersion, "state_prop_def");
			return {
				description: [
					`The \`${context.attr}\` attribute is not a known WAI-ARIA state or property when configured with ${title}.`,
					"",
					`Check the attribute for spelling errors, see the [list of states and properties](${url}) for all valid \`aria-*\` attributes.`,
				].join("\n"),
				url: ruleDocumentationUrl(__filename),
			};
		}
		return {
			description: `The \`${context.attr}\` attribute is not a known attribute on \`<${context.tagName}>\`.`,
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		const knownAria = getKnownAriaAttributes(this.getAriaRoles());
		const tag = ariaVersionTag(this.getAriaVersion());

		this.on("attr", (event: AttributeEvent) => {
			const node = event.target;
			const meta = node.meta;

			/* cannot validate without element metadata */
			if (meta === null) {
				return;
			}

			/* attribute is known in element metadata (includes global attributes) */
			const attr = event.key.toLowerCase();
			if (Object.hasOwn(meta.attributes, attr)) {
				return;
			}

			/* aria-* attributes must be defined by the configured WAI-ARIA version */
			if (attr.startsWith("aria-") && !knownAria.has(attr)) {
				this.report({
					node,
					message: `Attribute "${event.key}" is not a known WAI-ARIA state or property (${tag})`,
					location: event.keyLocation,
					context: {
						tagName: node.tagName,
						attr: event.key,
						aria: true,
					},
				});
				return;
			}

			/* attribute matches a dynamic pattern (e.g. data-*, aria-*, on*) */
			if (isPatternAttribute(attr, meta.patternAttributes)) {
				return;
			}

			/* skip attributes matching known framework patterns */
			if (isKnownDynamicAttr(attr)) {
				return;
			}

			this.report({
				node,
				message: `Attribute "${event.key}" is not allowed on <${node.tagName}> element`,
				location: event.keyLocation,
				context: {
					tagName: node.tagName,
					attr: event.key,
				},
			});
		});
	}
}
