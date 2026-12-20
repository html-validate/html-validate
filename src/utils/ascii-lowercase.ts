/**
 * Lowercase ASCII letters only, other characters are kept as-is.
 *
 * @internal
 * @see https://infra.spec.whatwg.org/#ascii-lowercase
 */
export function asciiLowercase(value: string): string {
	return value.replaceAll(/[A-Z]+/g, (match) => match.toLowerCase());
}
