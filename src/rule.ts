import { type AriaModule, type AriaRole, type NormalizedRole } from "@html-validate/w3c-data/aria";
import Ajv, { type ErrorObject, type SchemaObject, type ValidateFunction } from "ajv";
import ajvSchemaDraft from "ajv/lib/refs/json-schema-draft-06.json";
import { type AriaVersion, type ConfigData, type ResolvedConfig } from "./config";
import { Severity } from "./config/severity";
import { type DOMNode } from "./dom";
import { type RuleBlocker } from "./engine/rule-blocker";
import { SchemaValidationError } from "./error";
import { type ErrorDescriptor } from "./error-descriptor";
import { type Event, type ListenEventMap } from "./event";
import { type Location } from "./location";
import { type MetaElement, type MetaLookupableProperty, type MetaTable } from "./meta";
import { type Parser } from "./parser";
import { type PerformanceTracker } from "./performance";
import { type Reporter } from "./reporter";
import { type IncludeExcludeOptions, isKeywordIgnored } from "./rules/helper";
import { ajvRegexpKeyword } from "./schema/keywords";
import { getRuleUrl } from "./utils/get-rule-url.mjs";
import { interpolate } from "./utils/interpolate";

export { type SchemaObject } from "ajv";

const ajv = (() => {
	const ajv = new Ajv({ strict: true, strictTuples: true, strictTypes: true });
	ajv.addMetaSchema(ajvSchemaDraft);
	ajv.addKeyword(ajvRegexpKeyword);
	return ajv;
})();

/**
 * @public
 */
export interface RuleDocumentation {
	description: string;
	url?: string;
}

/**
 * @public
 */
export interface RuleConstructor<T, U> {
	/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- should explicitly accept anything */
	new (options?: any): Rule<T, U>;
	schema(): SchemaObject | null | undefined;
	readonly fixable: boolean;
}

/**
 * Get (cached) schema validator for rule options.
 *
 * @param ruleId - Rule ID used as key for schema lookups.
 * @param properties - Uncompiled schema.
 */
function getSchemaValidator(ruleId: string, properties: SchemaObject): ValidateFunction {
	const $id = `rule/${ruleId}`;

	const cached = ajv.getSchema($id);
	if (cached) {
		return cached;
	}

	const schema = {
		$id,
		type: "object",
		additionalProperties: false,
		properties,
	};

	return ajv.compile(schema);
}

function isErrorDescriptor<T>(
	value:
		| [ErrorDescriptor<T>]
		| [DOMNode | null, string, (Location | null | undefined)?]
		| [DOMNode | null, string, Location | null | undefined, T],
): value is [ErrorDescriptor<T>] {
	return Boolean(value[0] && (value[0] as unknown as Record<string, unknown>)["message"]);
}

function unpackErrorDescriptor<T>(
	value:
		| [ErrorDescriptor<T>]
		| [DOMNode | null, string, (Location | null | undefined)?]
		| [DOMNode | null, string, Location | null | undefined, T],
): ErrorDescriptor<T> {
	if (isErrorDescriptor(value)) {
		return value[0];
	}
	const [node, message, location, context] = value;
	return { node, message, location, context };
}

/**
 * @public
 */
export abstract class Rule<ContextType = void, OptionsType = void> {
	private reporter: Reporter;
	private parser: Parser;
	private meta: MetaTable;
	private ariaVersion: AriaVersion;
	private ariaData: AriaModule;
	private enabled: boolean; // rule enabled/disabled, irregardless of severity
	private blockers: RuleBlocker[];
	private severity: Severity; // rule severity
	private event: Event;
	private tracker: PerformanceTracker | null;

	/**
	 * Rule name. Defaults to filename without extension but can be overwritten by
	 * subclasses.
	 */
	public name: string;

	/**
	 * Rule options.
	 */
	public readonly options: OptionsType;

	public constructor(options: OptionsType) {
		/* faux initialization, properly initialized by init(). This is to keep TS happy without adding null-checks everywhere */
		this.reporter = null as unknown as Reporter;
		this.parser = null as unknown as Parser;
		this.meta = null as unknown as MetaTable;
		this.ariaVersion = null as unknown as AriaVersion;
		this.ariaData = null as unknown as AriaModule;
		this.event = null as unknown as Event;

		this.options = options;
		this.enabled = true;
		this.blockers = [];
		this.severity = Severity.DISABLED;
		this.name = "";
		this.tracker = null;
	}

	public getSeverity(): Severity {
		return this.severity;
	}

	/**
	 * Get the configured ARIA specification version.
	 *
	 * @public
	 * @since 11.21.0
	 * @returns The configured ARIA version, including `latest` when configured.
	 */
	public getAriaVersion(): AriaVersion {
		return this.ariaVersion;
	}

	/**
	 * Get the configured ARIA data.
	 *
	 * @internal
	 * @returns The ARIA data module for the configured ARIA version.
	 */
	public getAriaData(): AriaModule {
		return this.ariaData;
	}

	/**
	 * Check if an ARIA role is defined in the configured specification version.
	 *
	 * @param role - Role name to check.
	 * @returns `true` if the role is defined.
	 *
	 * @public
	 * @since 11.20.0
	 */
	public isValidAriaRole(role: string): role is AriaRole {
		return this.ariaData.isValidRole(role);
	}

	/**
	 * Get ARIA metadata for a role in the configured specification version.
	 *
	 * @param role - Role name to look up.
	 * @returns Role metadata.
	 *
	 * @public
	 * @since 11.20.0
	 */
	public getAriaRoleData(role: AriaRole): NormalizedRole;

	/**
	 * Get ARIA metadata for a role in the configured specification version.
	 *
	 * @param role - Role name to look up.
	 * @returns Role metadata, or `null` if the role is not defined.
	 *
	 * @public
	 * @since 11.20.0
	 */
	public getAriaRoleData(role: string): NormalizedRole | null;

	public getAriaRoleData(role: string): NormalizedRole | null {
		return this.ariaData.getRoleData(role);
	}

	/**
	 * Iterate over ARIA role metadata in the configured specification version.
	 *
	 * @public
	 * @since 11.21.0
	 * @param predicate - Optional predicate selecting roles to yield.
	 * @returns A generator yielding role metadata. The predicate is evaluated lazily.
	 */
	public *getAriaRoles(
		predicate: (role: NormalizedRole) => boolean = () => true,
	): Generator<NormalizedRole, void, unknown> {
		for (const role of Object.values(this.ariaData.default)) {
			if (!role) {
				continue;
			}
			if (!predicate(role)) {
				continue;
			}
			yield role;
		}
	}

	public setServerity(severity: Severity): void {
		this.severity = severity;
	}

	/**
	 * Block this rule from generating errors. Pass in an id generated by
	 * `createBlocker`. Can be unblocked by {@link Rule.unblock}.
	 *
	 * A blocked rule is similar to disabling it but it will still receive parser
	 * events. A list of all blockers is passed to the `rule:error` event.
	 *
	 * @internal
	 */
	public block(id: RuleBlocker): void {
		this.blockers.push(id);
	}

	/**
	 * Unblock a rule previously blocked by {@link Rule.block}.
	 *
	 * @internal
	 */
	public unblock(id: RuleBlocker): void {
		this.blockers = this.blockers.filter((it) => it !== id);
	}

	public setEnabled(enabled: boolean): void {
		this.enabled = enabled;
	}

	/**
	 * Returns `true` if rule is deprecated.
	 *
	 * Overridden by subclasses.
	 */
	public get deprecated(): boolean {
		return false;
	}

	/**
	 * Test if rule is enabled.
	 *
	 * To be considered enabled the enabled flag must be true and the severity at
	 * least warning.
	 *
	 * @internal
	 */
	public isEnabled(node?: DOMNode | null): boolean {
		return this.enabled && this.severity >= Severity.WARN && (!node || node.ruleEnabled(this.name));
	}

	/**
	 * Test if rule is enabled.
	 *
	 * To be considered enabled the enabled flag must be true and the severity at
	 * least warning.
	 *
	 * @internal
	 */
	public isBlocked(node?: DOMNode | null): boolean {
		if (this.blockers.length > 0) {
			return true;
		}
		if (node && node.ruleBlockers(this.name).length > 0) {
			return true;
		}
		return false;
	}

	/**
	 * Get a list of all blockers currently active this rule.
	 *
	 * @internal
	 */
	public getBlockers(node?: DOMNode | null): RuleBlocker[] {
		return [...this.blockers, ...(node ? node.ruleBlockers(this.name) : [])];
	}

	/**
	 * Check if keyword is being ignored by the current rule configuration.
	 *
	 * This method requires the [[RuleOption]] type to include two properties:
	 *
	 * - include: string[] | null
	 * - exclude: string[] | null
	 *
	 * This methods checks if the given keyword is included by "include" but not
	 * excluded by "exclude". If any property is unset it is skipped by the
	 * condition. Usually the user would use either one but not both but there is
	 * no limitation to use both but the keyword must satisfy both conditions. If
	 * either condition fails `true` is returned.
	 *
	 * For instance, given `{ include: ["foo"] }` the keyword `"foo"` would match
	 * but not `"bar"`.
	 *
	 * Similarly, given `{ exclude: ["foo"] }` the keyword `"bar"` would match but
	 * not `"foo"`.
	 *
	 * @param keyword - Keyword to match against `include` and `exclude` options.
	 * @param matcher - Optional function to compare items with.
	 * @returns `true` if keyword is not present in `include` or is present in
	 * `exclude`.
	 */
	public isKeywordIgnored(
		this: { options: IncludeExcludeOptions },
		keyword: string,
		matcher: (list: string[], it: string) => boolean = (list, it) => list.includes(it),
	): boolean {
		return isKeywordIgnored(this.options, keyword, matcher);
	}

	/**
	 * Get [[MetaElement]] for the given tag. If no specific metadata is present
	 * the global metadata is returned or null if no global is present.
	 *
	 * @public
	 * @returns A shallow copy of metadata.
	 */
	public getMetaFor(tagName: string): MetaElement | null {
		return this.meta.getMetaFor(tagName);
	}

	/**
	 * Find all tags which has enabled given property.
	 */
	public getTagsWithProperty(propName: MetaLookupableProperty): string[] {
		return this.meta.getTagsWithProperty(propName);
	}

	/**
	 * Find tag matching tagName or inheriting from it.
	 */
	public getTagsDerivedFrom(tagName: string): string[] {
		return this.meta.getTagsDerivedFrom(tagName);
	}

	/**
	 * JSON schema for rule options.
	 *
	 * Rules should override this to return an object with JSON schema to validate
	 * rule options. If `null` or `undefined` is returned no validation is
	 * performed.
	 */
	public static schema(): SchemaObject | null | undefined {
		return null;
	}

	/**
	 * Whether this rule supports autofixing or not.
	 *
	 * Rules must override this to `true` before supplying the `fix` callback when reporting errors.
	 */
	public static readonly fixable: boolean = false;

	/**
	 * Report a new error.
	 *
	 * Rule must be enabled both globally and on the specific node for this to
	 * have any effect.
	 */
	public report(error: ErrorDescriptor<ContextType>): void;

	/**
	 * Report a new error.
	 *
	 * Rule must be enabled both globally and on the specific node for this to
	 * have any effect.
	 *
	 * @deprecated Pass in an error descriptor object instead
	 */
	public report(node: DOMNode | null, message: string, location?: Location | null): void;

	/**
	 * Report a new error.
	 *
	 * Rule must be enabled both globally and on the specific node for this to
	 * have any effect.
	 *
	 * @deprecated Pass in an error descriptor object instead
	 */
	public report(
		node: DOMNode | null,
		message: string,
		location: Location | null | undefined,
		context: ContextType,
	): void;

	public report(
		...args:
			| [ErrorDescriptor<ContextType>]
			| [DOMNode | null, string]
			| [DOMNode | null, string, (Location | null | undefined)?]
			| [DOMNode | null, string, Location | null | undefined, ContextType]
	): void {
		const { node, message, location, context, related, fix, suggestions } =
			unpackErrorDescriptor(args);
		const ctor = this.constructor as RuleConstructor<ContextType, OptionsType>;
		if (fix && !ctor.fixable) {
			throw new Error(
				`Rule "${this.name}" reported a fix but is not marked as fixable. Set 'static fixable = true' on the rule class.`,
			);
		}
		const enabled = this.isEnabled(node);
		const blocked = this.isBlocked(node);
		const where = this.findLocation({ node, location, event: this.event });
		this.parser.trigger("rule:error", {
			location: where,
			ruleId: this.name,
			enabled,
			blockers: this.getBlockers(node),
		});
		if (!enabled || blocked) {
			return;
		}
		const interpolated = interpolate(message, context ?? {});
		this.reporter.add({
			rule: this,
			message: interpolated,
			severity: this.severity,
			node,
			location: where,
			related,
			fix,
			suggestions,
			context,
		});
	}

	private findLocation(src: {
		node: DOMNode | null;
		location?: Location | null;
		event: Event | null;
	}): Location {
		if (src.location) {
			return src.location;
		}
		if (src.event?.location) {
			return src.event.location;
		}
		if (src.node?.location) {
			return src.node.location;
		}
		/* technical debt: filename is omitted when it shouldn't */
		return {
			line: 1,
			column: 1,
			offset: 0,
			size: 1,
		} as Location;
	}

	/**
	 * Listen for events.
	 *
	 * Adding listeners can be done even if the rule is disabled but for the
	 * events to be delivered the rule must be enabled.
	 *
	 * If the optional filter callback is used it must be a function taking an
	 * event of the same type as the listener. The filter is called before the
	 * listener and if the filter returns false the event is discarded.
	 *
	 * @param event - Event name
	 * @param filter - Optional filter function. Callback is only called if filter functions return true.
	 * @param callback - Callback to handle event.
	 * @returns A function to unregister the listener
	 */
	public on<K extends keyof ListenEventMap>(
		event: K,
		callback: (event: ListenEventMap[K]) => void,
	): () => void;
	public on<K extends keyof ListenEventMap>(
		event: K,
		filter: (event: ListenEventMap[K]) => boolean,
		callback: (event: ListenEventMap[K]) => void,
	): () => void;
	public on(
		event: string,
		...args: [(event: Event) => void] | [(event: Event) => boolean, (event: Event) => void]
	): () => void {
		const callback = args.pop() as (event: Event) => void;
		const filter = (args.pop() as ((event: Event) => boolean) | undefined) ?? (() => true);

		return this.parser.on(event, (_event: string, data: Event) => {
			if (!this.isEnabled() || !filter(data)) {
				return;
			}
			this.event = data;
			const { tracker } = this;
			if (tracker) {
				const start = performance.now();
				callback(data);
				const end = performance.now();
				tracker.trackRule(this.name, end - start);
			} else {
				callback(data);
			}
		});
	}

	/**
	 * Called by [[Engine]] when initializing the rule.
	 *
	 * Do not override this, use the `setup` callback instead.
	 *
	 * @internal
	 */
	public init(parser: Parser, reporter: Reporter, severity: number, config: ResolvedConfig): void {
		this.parser = parser;
		this.reporter = reporter;
		/* eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- technical debt */
		this.severity = severity;
		this.meta = config.getMetaTable();
		this.ariaVersion = config.getAriaVersion();
		this.ariaData = config.getAriaData();
	}

	/**
	 * Set (or clear) the performance tracker.
	 *
	 * @internal
	 */
	public setTracker(tracker: PerformanceTracker | null): void {
		this.tracker = tracker;
	}

	/**
	 * Validate rule options against schema. Throws error if object does not validate.
	 *
	 * For rules without schema this function does nothing.
	 *
	 * @throws {@link SchemaValidationError}
	 * Thrown when provided options does not validate against rule schema.
	 *
	 * @param cls - Rule class (constructor)
	 * @param ruleId - Rule identifier
	 * @param jsonPath - JSON path from which [[options]] can be found in [[config]]
	 * @param options - User configured options to be validated
	 * @param filename - Filename from which options originated
	 * @param config - Configuration from which options originated
	 *
	 * @internal
	 */
	/* eslint-disable-next-line @typescript-eslint/max-params -- technical debt */
	public static validateOptions(
		cls: RuleConstructor<unknown, unknown> | undefined,
		ruleId: string,
		jsonPath: string,
		options: unknown,
		filename: string | null,
		config: ConfigData,
	): void {
		if (!cls) {
			return;
		}

		const schema = cls.schema();
		if (!schema) {
			return;
		}

		const isValid = getSchemaValidator(ruleId, schema);
		if (isValid(options)) {
			return;
		}

		/* istanbul ignore next: it is always set when validation fails */
		const errors = isValid.errors ?? [];
		const mapped = errors.map((error: ErrorObject) => {
			error.instancePath = `${jsonPath}${error.instancePath}`;
			return error;
		});
		throw new SchemaValidationError(filename, `Rule configuration error`, config, schema, mapped);
	}

	/**
	 * Rule setup callback.
	 *
	 * Override this to provide rule setup code.
	 */
	public abstract setup(): void;

	/**
	 * Rule documentation callback.
	 *
	 * Called when requesting additional documentation for a rule. Some rules
	 * provide additional context to provide context-aware suggestions.
	 *
	 * @public
	 * @virtual
	 * @param context - Error context given by a reported error.
	 * @returns Rule documentation and URL with additional details or `null` if no
	 * additional documentation is available.
	 */
	public documentation(_context: ContextType): RuleDocumentation | null {
		return null;
	}
}

/**
 * @internal
 */
export function ruleDocumentationUrl(filename: string): string {
	return getRuleUrl(filename);
}
