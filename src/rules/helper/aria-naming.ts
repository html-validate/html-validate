import { type AriaModule, getAriaData } from "@html-validate/w3c-data/aria";
import { type HtmlElement, DynamicValue } from "../../dom";
import { type MetaElement } from "../../meta";

const cacheKeyLegacy = Symbol("aria-naming-legacy");
const cacheKeyData = Symbol("aria-naming");

declare module "../../dom/cache" {
	export interface DOMNodeCache {
		[cacheKeyLegacy]: "allowed" | "prohibited";
		[cacheKeyData]: "allowed" | "prohibited";
	}
}

/* default value is also stored in [[normalizeAriaNaming]] */
const defaultValue = "allowed";

/* `none` and `presentation` are synonyms */
const presentationalRoles = ["none", "presentation"];

/**
 * Determine naming from ARIA role data.
 *
 * `none` and `presentation` are synonyms but the ARIA data only marks one of
 * them as name prohibited (`presentation` in WAI-ARIA 1.2, `none` in 1.3).
 * Both are treated as prohibited if either one is, which matches Chrome
 * treating both roles identically (see the CDP tests in `aria-naming.spec.ts`).
 *
 * @returns `null` if the role is not present in the ARIA data.
 */
function byRoleData(aria: AriaModule, role: string): "allowed" | "prohibited" | null {
	const candidates = presentationalRoles.includes(role) ? presentationalRoles : [role];
	const data = candidates.map((it) => aria.getRoleData(it)).filter((it) => it !== null);
	if (data.length === 0) {
		return null;
	}
	return data.some((it) => it.name.prohibited) ? "prohibited" : "allowed";
}

function byMeta(element: HtmlElement, meta: MetaElement): "allowed" | "prohibited" {
	return meta.aria.naming(element._adapter);
}

/**
 * Returns the normalized metadata property `aria.naming`.
 *
 * - Returns `allowed` if this element allows naming.
 * - Returns `prohibited` if this element does not allow naming.
 * - If the element doesn't have metadata `allowed` is returned.
 *
 * If the element contains an explicit `role` the role is used to determine
 * whenever the element allows naming or not. Otherwise it uses metadata to
 * determine.
 *
 * @public
 * @param element - Element to get `aria.naming` from.
 * @param aria - ARIA data used to determine if an explicit role prohibits
 * naming. Must be the configured ARIA data (`ResolvedConfig.getAriaData()`).
 * The result is cached per element so the ARIA data must not vary between
 * calls for the same element, it is undefined behaviour if it does.
 */
/* eslint-disable-next-line @typescript-eslint/unified-signatures -- the other signature is deprecated, this is not */
export function ariaNaming(element: HtmlElement, aria: AriaModule): "allowed" | "prohibited";

/**
 * Returns the normalized metadata property `aria.naming`.
 *
 * - Returns `allowed` if this element allows naming.
 * - Returns `prohibited` if this element does not allow naming.
 * - If the element doesn't have metadata `allowed` is returned.
 *
 * If the element contains an explicit `role` the role is used to determine
 * whenever the element allows naming or not. Otherwise it uses metadata to
 * determine.
 *
 * @public
 * @deprecated Pass the configured ARIA data (`ResolvedConfig.getAriaData()`)
 * as the second argument. When omitted WAI-ARIA 1.2 data is used. It will be required in the next major version.
 * @param element - Element to get `aria.naming` from.
 */
export function ariaNaming(element: HtmlElement): "allowed" | "prohibited";

export function ariaNaming(element: HtmlElement, aria?: AriaModule): "allowed" | "prohibited" {
	const key = aria ? cacheKeyData : cacheKeyLegacy;
	const cached = element.cacheGet(key);
	if (cached) {
		return cached;
	}
	return element.cacheSet(key, computeNaming(element, aria));
}

function computeNaming(element: HtmlElement, aria?: AriaModule): "allowed" | "prohibited" {
	/* if the element contains an explicit role we use that to determine if naming
	 * is allowed or not */
	const role = element.getAttribute("role")?.value;
	if (role instanceof DynamicValue) {
		return defaultValue;
	}
	if (role && role.trim() !== "") {
		/* fallback roles and case are resolved, if no valid role is present the
		 * attribute is ignored and the element metadata is used instead */
		const { nominalRole } = element;
		if (nominalRole) {
			const result = byRoleData(aria ?? getAriaData("1.2"), nominalRole);
			if (result) {
				return result;
			}
		}
	}

	const meta = element.meta;
	if (!meta) {
		return defaultValue;
	}

	return byMeta(element, meta);
}
