import { type ElementReadyEvent } from "../event";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";
import { ariaSpecificationUrl, ariaVersionTag, ariaVersionTitle, hasExplicitRole } from "./helper";

export interface RuleContext {
	/** Name of the ARIA attribute, e.g. `aria-invalid` */
	readonly attribute: string;
	/** Whether the attribute is an ARIA state or property */
	readonly kind: "state" | "property";
	/** Resolved role of the element */
	readonly role: string;
	/** `true` if the role is set with the `role` attribute */
	readonly explicit: boolean;
	/** Element tagname */
	readonly tagName: string;
}

export default class NoDeprecatedAriaAttr extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		const { attribute, kind, role, explicit, tagName } = context;
		const ariaVersion = this.getAriaVersion();
		const title = ariaVersionTitle(ariaVersion);
		const roleUrl = ariaSpecificationUrl(ariaVersion, role);
		const attributeUrl = ariaSpecificationUrl(ariaVersion, attribute);
		const deprecatedUrl = ariaSpecificationUrl(ariaVersion, "deprecated");
		const roleDescription = explicit
			? `the [\`${role}\`](${roleUrl}) role set with the \`role\` attribute`
			: `the implicit [\`${role}\`](${roleUrl}) role of \`<${tagName}>\``;
		return {
			description: [
				`The \`${attribute}\` ${kind} is deprecated on ${roleDescription} when configured with ${title}.`,
				"",
				`The role definition marks \`${attribute}\` as deprecated on this role, see the [definition of \`${attribute}\`](${attributeUrl}) for the roles it is intended for.`,
				`[Deprecated](${deprecatedUrl}) features are still supported by user agents but should not be used by authors.`,
				"",
				`Either remove the attribute or use a role where \`${attribute}\` is not deprecated.`,
			].join("\n"),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		const tag = ariaVersionTag(this.getAriaVersion());

		this.on("element:ready", (event: ElementReadyEvent) => {
			const { target } = event;
			const attributes = target.attributes.filter((attr) =>
				attr.key.toLowerCase().startsWith("aria-"),
			);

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
				const property = data.properties[key];
				const state = data.states[key];
				const deprecated = Boolean(property?.deprecated) || Boolean(state?.deprecated);
				if (!deprecated) {
					continue;
				}
				const context: RuleContext = {
					attribute: key,
					kind: property ? "property" : "state",
					role: data.role,
					explicit,
					tagName: target.tagName,
				};
				this.report({
					node: target,
					message: `"${key}" is deprecated on role "${data.role}" (${tag})`,
					location: attr.keyLocation,
					context,
				});
			}
		});
	}
}
