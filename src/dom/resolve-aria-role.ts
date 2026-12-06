import { type NormalizedRole } from "@html-validate/w3c-data/aria";
import { DOMTokenList } from "./domtokenlist";
import { DynamicValue } from "./dynamic-value";
import { type HtmlElement } from "./htmlelement";

/**
 * @internal
 */
export interface ResolvedAriaRole {
	/** ARIA metadata for the resolved role */
	readonly data: NormalizedRole;
	/** `true` if the role is set with the `role` attribute, `false` if it is the implicit role of the element */
	readonly explicit: boolean;
}

function resolveImplicitRole(
	element: HtmlElement,
	getRoleData: (role: string) => NormalizedRole | null,
): ResolvedAriaRole | null {
	const implicitRole = element.meta?.aria.implicitRole(element._adapter);
	const data = implicitRole ? getRoleData(implicitRole) : null;
	return data ? { data, explicit: false } : null;
}

/**
 * Resolve the ARIA role for an element, either the explicit role from the
 * `role` attribute or the implicit role from the element metadata.
 *
 * When the `role` attribute holds multiple tokens the first role defined in
 * the specification is used (fallback roles). Abstract roles are skipped as
 * they cannot be used by authors.
 *
 * An empty, whitespace-only or valueless (e.g. `<nav role>`) `role` attribute
 * falls back to the implicit role.
 *
 * Returns `null` when the role cannot be determined:
 *
 * - the element has no explicit role and no implicit role.
 * - the `role` attribute is dynamic.
 * - the `role` attribute does not contain any non-abstract role defined in
 *   the specification.
 *
 * @internal
 * @param element - Element to resolve role for.
 * @param getRoleData - Callback to get ARIA metadata for a role, typically `Rule.getAriaRoleData()`.
 */
export function resolveAriaRole(
	element: HtmlElement,
	getRoleData: (role: string) => NormalizedRole | null,
): ResolvedAriaRole | null {
	const { role } = element;
	if (role instanceof DynamicValue) {
		return null;
	}

	/* a valueless role attribute (`null`) yields no tokens just as the empty string */
	const explicit = element.hasAttribute("role");
	const tokens = new DOMTokenList(role, null);

	/* empty, whitespace-only or valueless role attribute falls back to the implicit role */
	if (explicit && tokens.length === 0) {
		return resolveImplicitRole(element, getRoleData);
	}

	for (const token of tokens) {
		const data = getRoleData(token.toLowerCase());
		if (data && data.category !== "abstract") {
			return { data, explicit };
		}
	}

	return null;
}
