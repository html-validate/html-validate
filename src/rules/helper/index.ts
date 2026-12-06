/* eslint-disable-next-line @typescript-eslint/no-deprecated -- re-exporting, not calling, the deprecated overload */
export { ariaNaming } from "./aria-naming";
export { getAriaAttributeData, getKnownAriaAttributes } from "./aria-attributes";
export { ariaSpecificationUrl, ariaVersionTag, ariaVersionTitle } from "./aria-specification";
export { findPatternAttribute } from "./find-pattern-attribute";
export { isForeign } from "./is-foreign";
export { isInputDisabled } from "./is-input-disabled";
export {
	type IncludeExcludeOptions,
	isKeywordIgnored,
	keywordPatternMatcher,
} from "./is-keyword-ignored";
export { isPatternAttribute } from "./is-pattern-attribute";
export { type TextClassificationOptions, TextClassification, classifyNodeText } from "./text";
export { hasAltText } from "./has-alt-text";
export { hasAriaLabel } from "./has-aria-label";
export { hasExplicitRole } from "./has-explicit-role";
export { partition } from "./partition";
