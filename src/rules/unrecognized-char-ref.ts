import { type HtmlElement, Node } from "../dom";
import entityTable from "../elements/entities.json";
import { type AttributeEvent, type ElementReadyEvent } from "../event";
import { type Location, sliceLocation } from "../location";
import { type RuleDocumentation, type SchemaObject, Rule, ruleDocumentationUrl } from "../rule";

export interface RuleContext {
	entity: string;
	terminated: boolean;
}

interface RuleOptions {
	ignoreCase: boolean;
	requireSemicolon: boolean;
}

interface EntityMatch {
	/** original regex match object */
	match: RegExpMatchArray;
	/** normalized character reference */
	entity: string;
	/** raw/original character reference (that is, exactly as the user entered it) */
	raw: string;
	/** `true` if the character reference was terminated with a `;` */
	terminated: boolean;
}

const defaults: RuleOptions = {
	ignoreCase: false,
	requireSemicolon: true,
};

const regexp = /&(?:[\da-z]+|#x?[\da-f]+)([^\da-z]|$)/gi;
const entities = Object.keys(entityTable);
const lowercaseEntities = entities.map((it) => it.toLowerCase());

/* longest first so the longest matching prefix wins, same as browsers */
function getLegacyEntities(list: string[]): string[] {
	return list.filter((it) => !it.endsWith(";")).toSorted((a, b) => b.length - a.length);
}

const legacyEntities = getLegacyEntities(entities);
const lowercaseLegacyEntities = getLegacyEntities(lowercaseEntities);

function isNumerical(entity: string): boolean {
	return entity.startsWith("&#");
}

/**
 * Check if a character reference appears after a query (`?`) or fragment (`#`) delimiter.
 *
 * Character references appearing after these delimiters are part of URL query strings
 * or fragments and should allow unescaped ampersands.
 *
 * @param delimiterIndex - Index of the first `?` or `#` character, or -1 if none found
 * @param match - The character reference match to check
 * @returns `true` if the match appears after a query or fragment delimiter
 */
function isAfterQueryOrFragment(delimiterIndex: number, match: EntityMatch): boolean {
	/* istanbul ignore next -- match.index is always set when using exec() */
	const matchIndex = match.match.index ?? 0;
	return delimiterIndex !== -1 && matchIndex > delimiterIndex;
}

function getLocation(
	location: Location | null,
	entity: string,
	match: RegExpMatchArray,
): Location | null {
	/* istanbul ignore next: never happens in practive */
	const index = match.index ?? 0;
	return sliceLocation(location, index, index + entity.length);
}

function getDescription(context: RuleContext, options: RuleOptions): string {
	const url = "https://html.spec.whatwg.org/multipage/named-characters.html";
	let message: string;
	if (context.terminated) {
		message = `Unrecognized character reference \`${context.entity}\`.`;
	} else {
		message = `Character reference \`${context.entity}\` must be terminated by a semicolon.`;
	}

	return [
		message,
		`HTML5 defines a set of [valid character references](${url}) but this is not a valid one.`,
		"",
		"Ensure that:",
		"",
		"1. The character is one of the listed names.",
		...(options.ignoreCase ? [] : ["1. The case is correct (names are case sensitive)."]),
		...(options.requireSemicolon ? ["1. The name is terminated with a `;`."] : []),
	].join("\n");
}

export default class UnknownCharReference extends Rule<RuleContext, RuleOptions> {
	public constructor(options: Partial<RuleOptions>) {
		super({ ...defaults, ...options });
	}

	public static override schema(): SchemaObject {
		return {
			ignoreCase: {
				type: "boolean",
			},
			requireSemicolon: {
				type: "boolean",
			},
		};
	}

	public override documentation(context: RuleContext): RuleDocumentation {
		return {
			description: getDescription(context, this.options),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on("element:ready", (event: ElementReadyEvent) => {
			const node = event.target;

			/* ignore <script> and <style> as its content is not HTML */
			if (node.textType !== "text") {
				return;
			}

			/* only iterate over direct descendants */
			for (const child of node.childNodes) {
				if (child.nodeType !== Node.TEXT_NODE) {
					continue;
				}
				this.findCharacterReferences(node, child.textContent, child.location, {
					isAttribute: false,
				});
			}
		});

		this.on("attr", (event: AttributeEvent) => {
			/* boolean attributes has no value so nothing to validate */
			if (!event.value) {
				return;
			}

			this.findCharacterReferences(event.target, event.value.toString(), event.valueLocation, {
				isAttribute: true,
			});
		});
	}

	private get entities(): string[] {
		if (this.options.ignoreCase) {
			return lowercaseEntities;
		}
		return entities;
	}

	private findCharacterReferences(
		node: HtmlElement,
		text: string,
		location: Location | null,
		{ isAttribute }: { isAttribute: boolean },
	): void {
		const delimiter = text.search(/[#?]/);
		for (const match of this.getMatches(text)) {
			const allowUnterminated = isAttribute && isAfterQueryOrFragment(delimiter, match);
			this.validateCharacterReference(node, location, match, {
				allowUnterminated,
				isAttribute,
			});
		}
	}

	private validateCharacterReference(
		node: HtmlElement,
		location: Location | null,
		entityMatch: EntityMatch,
		{ allowUnterminated, isAttribute }: { allowUnterminated: boolean; isAttribute: boolean },
	): void {
		const { requireSemicolon } = this.options;
		const { match, entity, raw, terminated } = entityMatch;

		/* assume numeric entities are valid for now */
		if (isNumerical(entity)) {
			return;
		}

		/* special case: when attributes use query parameters (`?`) or URL fragments
		 * "hash" (`#`) we skip checking unterminated character references that
		 * appear after the delimiter */
		if (!terminated && allowUnterminated) {
			return;
		}

		const found = this.entities.includes(entity);

		/* ignore if this is a known character reference name */
		if (found && (terminated || !requireSemicolon)) {
			return;
		}

		if (!terminated) {
			/* flag if the entity name is known (found in the list, or valid with a
			 * semicolon)—otherwise it is plain text with an ampersand (e.g. “Q&A”,
			 * “&c.”) rather than an attempted character reference */
			const name = this.findUnterminatedName(entity, { found, isAttribute });
			if (name) {
				const entityLocation = getLocation(location, name, match);
				const message = `Character reference "{{ entity }}" must be terminated by a semicolon`;
				const context: RuleContext = {
					entity: raw.slice(0, name.length),
					terminated: false,
				};
				this.report({
					node,
					message,
					location: entityLocation,
					context,
				});
			}
			return;
		}

		const entityLocation = getLocation(location, entity, match);
		const message = `Unrecognized character reference "{{ entity }}"`;
		const context: RuleContext = {
			entity: raw,
			terminated: true,
		};
		this.report({
			node,
			message,
			location: entityLocation,
			context,
		});
	}

	private findUnterminatedName(
		entity: string,
		{ found, isAttribute }: { found: boolean; isAttribute: boolean },
	): string | undefined {
		/* in text browsers decode the longest legacy reference prefix even when
		 * followed by more characters (`&section` is rendered as `§ion` and
		 * `&notin` as `¬in`) but in attributes it is left as-is if followed by
		 * alphanumerics */
		if (!isAttribute && this.options.requireSemicolon) {
			const list = this.options.ignoreCase ? lowercaseLegacyEntities : legacyEntities;
			const legacy = list.find((it) => entity.startsWith(it));
			if (legacy) {
				return legacy;
			}
		}

		if (found || this.entities.includes(`${entity};`)) {
			return entity;
		}
		return undefined;
	}

	private *getMatches(text: string): IterableIterator<EntityMatch> {
		let match: RegExpMatchArray | null;
		do {
			match = regexp.exec(text);
			if (!match) {
				continue;
			}
			const terminator = match[1]; // === ";" ? match[1] : "";
			const terminated = terminator === ";";
			const needSlice = terminator !== ";" && terminator.length > 0;
			const entity = needSlice ? match[0].slice(0, -1) : match[0];
			if (this.options.ignoreCase) {
				yield { match, entity: entity.toLowerCase(), raw: entity, terminated };
			} else {
				yield { match, entity, raw: entity, terminated };
			}
		} while (match);
	}
}
