/* used when calling require('htmlvalidate'); */

export {
	type AriaAttribute,
	type AriaModule,
	type AriaRole,
	type AttributeKind,
	type AttributeType,
	type NormalizedAttribute,
	type NormalizedProperty as NormalizedAriaProperty,
	type NormalizedPropertyTable as NormalizedAriaPropertyTable,
	type NormalizedRole as NormalizedAriaRole,
	type NormalizedState as NormalizedAriaState,
	type NormalizedStateTable as NormalizedAriaStateTable,
	type RoleCategory as AriaRoleCategory,
} from "@html-validate/w3c-data/aria";

export {
	type Autofix,
	type AutofixFn,
	type TextEdit,
	type TextEditInsert,
	type TextEditRemove,
	type TextEditReplace,
	TextEditKind,
	/* eslint-disable-next-line @typescript-eslint/no-deprecated -- re-exporting, not calling, the deprecated overload */
	autofixCollectEdits,
	createAutofix,
	isAutofix,
} from "./autofix";
export { type AttributeData } from "./parser";
export {
	type AriaVersion,
	type ConfigData,
	type LoadedPlugin,
	type ResolvedConfigData,
	type Resolver,
	type ResolverOptions,
	type RuleConfig,
	type RuleOptions,
	type RuleSeverity,
	type StaticResolver,
	type StaticResolverMap,
	type TransformMap,
	Config,
	ConfigError,
	ConfigLoader,
	ResolvedConfig,
	Severity,
	configPresets,
	defineConfig,
	staticResolver,
} from "./config";
export { StaticConfigLoader } from "./config/loaders/static";
export {
	type CSSStyleDeclaration,
	type DOMInternalID,
	type DOMNodeCache,
	type NodeClosed,
	type NodeType,
	type TokenListOptions,
	Attribute,
	DOMNode,
	DOMTokenList,
	DOMTree,
	DynamicValue,
	HtmlElement,
	Node,
	TextNode,
	TokenList,
} from "./dom";
export { type EventDump, type RuleBlocker, type TokenDump } from "./engine";
export {
	type UserErrorData,
	NestedError,
	SchemaValidationError,
	UserError,
	WrappedError,
	isUserError,
} from "./error";
export { type ErrorDescriptor } from "./error-descriptor";
export { type ErrorFixer } from "./error-fixer";
export * from "./event";
export { type FlatConfig, type FlatConfigObject, FlatCompat } from "./flat-config";
export { version } from "./generated/package-json";
export {
	type AttrNameToken,
	type AttrValueToken,
	type BaseToken,
	type CommentToken,
	type ConditionalToken,
	type DirectiveToken,
	type DoctypeCloseToken,
	type DoctypeOpenToken,
	type DoctypeValueToken,
	type EOFToken,
	type ScriptToken,
	type StyleToken,
	type TagCloseToken,
	type TagOpenToken,
	type TemplatingToken,
	type TextToken,
	type Token,
	type TokenStream,
	type TokenType,
	type UnicodeBOMToken,
	type WhitespaceToken,
} from "./lexer";
export { type Message, type MessageRelated, type MessageRelatedElement } from "./message";
export {
	type CategoryOrTag,
	type DeprecatedElement,
	type FormAssociated,
	type HtmlElementLike,
	type ImplicitOpenEntry,
	type MetaAria,
	type MetaAttribute,
	type MetaAttributeAllowedCallback,
	type MetaAttributeNamedRegex,
	type MetaAttributeRequiredCallback,
	type MetaCategoryCallback,
	type MetaData,
	type MetaDataTable,
	type MetaElement,
	type MetaFocusableCallback,
	type MetaImplicitRoleCallback,
	type MetaLabelableCallback,
	type MetaLookupableProperty,
	type MetaPermittedCallback,
	type MetaSubmitButtonCallback,
	type MetaTextContentCallback,
	type MetadataHelper,
	type NormalizedMetaAria,
	type NormalizedPatternAttribute,
	type Permitted,
	type PermittedAttribute,
	type PermittedEntry,
	type PermittedGroup,
	type PermittedOrder,
	type RequiredAncestors,
	type RequiredContent,
	MetaCopyableProperty,
	MetaTable,
	TextContent,
	defineMetadata,
	metadataHelper,
} from "./meta";
export { type RuleConstructor, type RuleDocumentation, type SchemaObject, Rule } from "./rule";
export { default as builtinRules } from "./rules";
export {
	type IncludeExcludeOptions,
	type TextClassificationOptions,
	TextClassification,
	/* eslint-disable-next-line @typescript-eslint/no-deprecated -- re-exporting, not calling, the deprecated overload */
	ariaNaming,
	classifyNodeText,
	keywordPatternMatcher,
} from "./rules/helper";
export {
	type ProcessAttributeCallback,
	type ProcessElementCallback,
	type ProcessElementContext,
	type Source,
	type SourceHooks,
} from "./context";
export { type Location, sliceLocation } from "./location";
export { type DeferredMessage, type Report, type Result, Reporter } from "./reporter";
export {
	type TransformContext,
	type TransformFS,
	type Transformer,
	type TransformerChainedResult,
	type TransformerEntry,
	type TransformerResult,
} from "./transform";
export { type Plugin, type SchemaValidationPatch, definePlugin } from "./plugin";
export { Parser } from "./parser";
export {
	type EventPerformanceEntry,
	type PerformanceResult,
	type RulePerformanceEntry,
	PerformanceTracker,
} from "./performance";
export { type CompatibilityOptions } from "./utils/compatibility-check";
export { ruleExists } from "./utils/rule-exists";
export { type Walk, walk } from "./utils/walk";
