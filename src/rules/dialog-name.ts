import { type HtmlElement } from "../dom";
import { type DOMReadyEvent } from "../event";
import { type RuleDocumentation, type SchemaObject, Rule, ruleDocumentationUrl } from "../rule";
import { inAccessibilityTree } from "./helper/a11y";
import { hasAccessibleNameFromLabelledby } from "./helper/has-accessible-name";

interface RuleOptions {
	allowTitle: boolean;
}

const defaults: RuleOptions = {
	allowTitle: false,
};

const roles = new Set(["dialog", "alertdialog"]);
const presentationalRoles = new Set(["presentation", "none"]);
const selector = "dialog, [role]";

function hasNonEmptyAttribute(node: HtmlElement, key: string): boolean {
	const value = node.getAttributeValue(key);
	return Boolean(value?.trim());
}

function isDialog(node: HtmlElement): boolean {
	const role = node.nominalRole;
	if (role !== null) {
		/* user agents ignore a presentational role on a native `<dialog>` in some
		 * cases (e.g. when it is focusable), defer to `inAccessibilityTree()` to
		 * determine if the presentational role applies */
		if (presentationalRoles.has(role) && node.is("dialog")) {
			return true;
		}
		return roles.has(role);
	}

	/* `nominalRole` is `null` when none of the explicit role tokens are known
	 * (non-abstract) roles. User agents ignore such tokens and fall back to the
	 * implicit role, so a native `<dialog>` is still a dialog. A dynamic role
	 * cannot be resolved and is ignored. */
	if (!node.is("dialog")) {
		return false;
	}
	const attr = node.getAttribute("role");
	return !attr?.isDynamic;
}

export default class DialogName extends Rule<void, RuleOptions> {
	public constructor(options: Partial<RuleOptions>) {
		super({ ...defaults, ...options });
	}

	public static override schema(): SchemaObject {
		return {
			allowTitle: {
				type: "boolean",
			},
		};
	}

	public override documentation(): RuleDocumentation {
		const { allowTitle } = this.options;
		return {
			description: [
				"Dialogs must have an accessible name so assistive technology can announce what the dialog is about.",
				"The name is not computed from the content of the dialog.",
				"",
				"The following elements / roles are considered dialogs:",
				"",
				"  - `<dialog>`",
				'  - `[role="dialog"]`',
				'  - `[role="alertdialog"]`',
				"",
				"To fix this either:",
				"",
				"  - Add `aria-label`.",
				"  - Add `aria-labelledby` referencing an element with text.",
				...(allowTitle ? ["  - Add `title` (not recommended as a primary method)."] : []),
			].join("\n"),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on("dom:ready", (event: DOMReadyEvent) => {
			/* resolve the role from the (possibly multiple, whitespace separated)
			 * role tokens, an explicit role overrides the implicit one, e.g.
			 * <dialog role="region"> is not a dialog */
			const dialogs = event.document.querySelectorAll(selector).filter(isDialog);
			for (const dialog of dialogs) {
				this.validateDialog(dialog);
			}
		});
	}

	private validateDialog(dialog: HtmlElement): void {
		if (!inAccessibilityTree(dialog)) {
			return;
		}

		if (hasNonEmptyAttribute(dialog, "aria-label") || hasAccessibleNameFromLabelledby(dialog)) {
			return;
		}

		/* accname step 2I: `title` is used as a fallback when neither
		 * `aria-labelledby` nor `aria-label` yields a name, but it is only
		 * accepted when explicitly enabled as it is a poor name source */
		if (this.options.allowTitle && hasNonEmptyAttribute(dialog, "title")) {
			return;
		}

		this.report({
			node: dialog,
			message: "Dialogs must have an accessible name (aria-label or aria-labelledby)",
		});
	}
}
