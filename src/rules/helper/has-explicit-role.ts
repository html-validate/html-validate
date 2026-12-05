import { type HtmlElement } from "../../dom";

/**
 * Returns `true` if the element has an explicit role set with the `role`
 * attribute.
 *
 * An empty, whitespace-only or valueless `role` attribute is not considered
 * explicit as it falls back to the implicit role (see
 * `HtmlElement.nominalRole`).
 *
 * @internal
 */
export function hasExplicitRole(element: HtmlElement): boolean {
	const value = element.getAttributeValue("role");
	return value !== null && value.trim() !== "";
}
