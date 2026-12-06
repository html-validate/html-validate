import { type ElementReadyEvent } from "../event";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";
import {
	ariaSpecificationUrl,
	ariaVersionTag,
	ariaVersionTitle,
	getAriaAttributeData,
	getKnownAriaAttributes,
	hasExplicitRole,
} from "./helper";

export interface RuleContext {
	/** Name of the ARIA attribute, e.g. `aria-checked` */
	readonly attribute: string;
	/** Resolved role of the element */
	readonly role: string;
	/** `true` if the role is set with the `role` attribute */
	readonly explicit: boolean;
	/** Element tagname */
	readonly tagName: string;
}

/**
 * Naming attributes are handled by the `aria-label-misuse` rule.
 */
const ignored = new Set(["aria-label", "aria-labelledby"]);

export default class AriaAllowedAttr extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		const { attribute, role, explicit, tagName } = context;
		const ariaVersion = this.getAriaVersion();
		const title = ariaVersionTitle(ariaVersion);
		const roleUrl = ariaSpecificationUrl(ariaVersion, role);
		const attributeUrl = ariaSpecificationUrl(ariaVersion, attribute);
		const roleDescription = explicit
			? `the [\`${role}\`](${roleUrl}) role set with the \`role\` attribute`
			: `the implicit [\`${role}\`](${roleUrl}) role of \`<${tagName}>\``;
		return {
			description: [
				`The \`${attribute}\` attribute is not supported by ${roleDescription} when configured with ${title}.`,
				"",
				`Each WAI-ARIA role defines which states and properties it supports, see the [definition of \`${attribute}\`](${attributeUrl}) for the roles it can be used on.`,
				"",
				`Either remove the attribute or use a role which supports \`${attribute}\`.`,
			].join("\n"),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		const known = getKnownAriaAttributes(this.getAriaRoles());
		const tag = ariaVersionTag(this.getAriaVersion());

		this.on("element:ready", (event: ElementReadyEvent) => {
			const { target } = event;
			const attributes = target.attributes.filter((attr) => {
				const key = attr.key.toLowerCase();
				return known.has(key) && !ignored.has(key);
			});

			/* no relevant attributes, skip resolving role */
			if (attributes.length === 0) {
				return;
			}

			/* cannot validate when role is unknown */
			const role = target.nominalRole;
			const data = role ? this.getAriaRoleData(role) : null;
			if (!data) {
				return;
			}

			const explicit = hasExplicitRole(target);
			for (const attr of attributes) {
				const key = attr.key.toLowerCase();
				if (getAriaAttributeData(data, key)) {
					continue;
				}
				const context: RuleContext = {
					attribute: key,
					role: data.role,
					explicit,
					tagName: target.tagName,
				};
				this.report({
					node: target,
					message: `"${key}" is not supported on role "${data.role}" (${tag})`,
					location: attr.keyLocation,
					context,
				});
			}
		});
	}
}
