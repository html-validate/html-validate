import {
	type NormalizedProperty,
	type NormalizedRole,
	type NormalizedState,
} from "@html-validate/w3c-data/aria";

/**
 * Get the set of all ARIA states and properties used by any of the given
 * roles. Typically used to tell known ARIA attributes apart from unknown
 * `aria-*` attributes.
 *
 * @internal
 * @param roles - Roles to collect states and properties from, typically `Rule.getAriaRoles()`.
 */
export function getKnownAriaAttributes(roles: Iterable<NormalizedRole>): Set<string> {
	const result = new Set<string>();
	for (const role of roles) {
		for (const key of Object.keys(role.properties)) {
			result.add(key);
		}
		for (const key of Object.keys(role.states)) {
			result.add(key);
		}
	}
	return result;
}

/**
 * Get metadata for an ARIA state or property on the given role, including
 * states and properties inherited from superclass roles.
 *
 * @internal
 * @param role - Role metadata.
 * @param attribute - Name of the ARIA state or property, e.g. `aria-invalid`.
 * @returns Metadata for the state or property, or `undefined` if it is not supported by the role.
 */
export function getAriaAttributeData(
	role: NormalizedRole,
	attribute: string,
): NormalizedProperty | NormalizedState | undefined {
	return role.properties[attribute] ?? role.states[attribute];
}
