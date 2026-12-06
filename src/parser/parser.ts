import { type AriaModule } from "@html-validate/w3c-data/aria";
import { type ResolvedConfig } from "../config";
import { type Source } from "../context";
import { type ProcessAttributeCallback, type ProcessElementContext } from "../context/source";
import { DOMTree, HtmlElement, Node } from "../dom";
import {
	type AttributeEvent,
	type Event,
	type EventCallback,
	type ListenEventMap,
	type TagEndEvent,
	type TriggerEventMap,
	EventHandler,
} from "../event";
import {
	type AttrNameToken,
	type AttrValueToken,
	type CommentToken,
	type ConditionalToken,
	type DirectiveToken,
	type DoctypeOpenToken,
	type DoctypeValueToken,
	type TagCloseToken,
	type TagOpenToken,
	type Token,
	type TokenStream,
	Lexer,
	TokenType,
} from "../lexer";
import { type Location, sliceLocation } from "../location";
import { type MetaElement, type MetaTable } from "../meta";
import { type AttributeData } from "./attribute-data";
import { parseConditionalComment } from "./conditional-comment";
import { ParserError } from "./parser-error";

/**
 * Returns `true` if the element described by `meta` statically (i.e.
 * unconditionally) belongs to the given content category.
 *
 * Elements whose category membership depends on runtime attribute values
 * (function-valued properties) are conservatively treated as not belonging
 * to the category, since we cannot know at parse time which attributes will
 * be present.
 *
 * In addition to the standard `@category` selectors, the following composite
 * selectors are supported for use in `implicitClosed`:
 *
 * - `@flow-not-meta`: Statically flow content that is not also metadata
 *   content. Used to determine when `<head>` should implicitly close: a `<p>`
 *   or `<div>` triggers the close, but `<script>` or `<style>` (which are
 *   both flow and metadata) do not.
 */
function isStaticTrue(value: unknown): boolean {
	return value === true;
}

function matchesContentCategory(meta: MetaElement, category: string): boolean {
	switch (category) {
		case "@meta":
			return isStaticTrue(meta.metadata);
		case "@flow":
			return isStaticTrue(meta.flow);
		case "@flow-not-meta":
			return isStaticTrue(meta.flow) && !isStaticTrue(meta.metadata);
		case "@sectioning":
			return isStaticTrue(meta.sectioning);
		case "@heading":
			return isStaticTrue(meta.heading);
		case "@phrasing":
			return isStaticTrue(meta.phrasing);
		case "@embedded":
			return isStaticTrue(meta.embedded);
		case "@interactive":
			return isStaticTrue(meta.interactive);
		default:
			return false;
	}
}

/**
 * Returns `true` if the parent matches the given tag name, `@category`, or
 * `@custom-element` selector (see `optionalEndExcludedParents`).
 */
function matchesParent(parent: HtmlElement, selector: string): boolean {
	if (selector === "@custom-element") {
		/* autonomous custom element names must contain a hyphen; the reserved
		 * hyphenated names are SVG and MathML elements, which are foreign here */
		return parent.tagName.includes("-") && !parent.meta?.foreign;
	}
	if (!selector.startsWith("@")) {
		return parent.is(selector);
	}
	return parent.meta ? matchesContentCategory(parent.meta, selector) : false;
}

/**
 * Returns `true` if the element’s parent is listed in its
 * `optionalEndExcludedParents`, i.e., its end tag must not be omitted.
 */
function hasExcludedParent(element: HtmlElement): boolean {
	const excluded = element.meta?.optionalEndExcludedParents;
	const { parent } = element;
	if (!excluded || !parent || parent.isRootElement()) {
		return false;
	}
	return excluded.some((entry) => matchesParent(parent, entry));
}

/**
 * Returns `true` if the element’s end tag may be omitted, either because
 * its `implicitClosed` list includes its own tag name (e.g. `<li>`, `<td>`)
 * or because `optionalEnd` is set, and the parent isn’t listed in
 * `optionalEndExcludedParents` (e.g. `<p>` as last child of `<a>`).
 *
 * @internal
 */
export function canOmitEndTag(element: HtmlElement): boolean {
	if (!element.meta) {
		return false;
	}
	const { implicitClosed, optionalEnd } = element.meta;
	const isOmittable = Boolean(implicitClosed?.includes(element.tagName)) || Boolean(optionalEnd);
	return isOmittable && !hasExcludedParent(element);
}

function isAttrValueToken(token?: Token): token is AttrValueToken {
	return token?.type === TokenType.ATTR_VALUE;
}

function svgShouldRetainTag(foreignTagName: string, tagName: string): boolean {
	return foreignTagName === "svg" && ["title", "desc"].includes(tagName);
}

function isValidDirective(
	action: string,
): action is "enable" | "disable" | "disable-block" | "disable-next" {
	const validActions = ["enable", "disable", "disable-block", "disable-next"];
	return validActions.includes(action);
}

function parseDirectiveData(directive: string): [data: string, separator: string, comment: string] {
	const separatorIndex = directive.search(/--|:/);
	if (separatorIndex === -1) {
		return [directive, "", ""];
	}
	const separatorLength = directive.startsWith("--", separatorIndex) ? 2 : 1;
	const data = directive.slice(0, separatorIndex).trimEnd();
	const comment = directive.slice(separatorIndex + separatorLength).trimStart();
	const separator = directive.slice(data.length, directive.length - comment.length);
	return [data, separator, comment];
}

/**
 * Parse HTML document into a DOM tree.
 *
 * @public
 */
export class Parser {
	private readonly event: EventHandler;
	private readonly metaTable: MetaTable;
	private readonly ariaData: AriaModule;
	private currentNamespace: string = "";
	private dom: DOMTree;

	/**
	 * Create a new parser instance.
	 *
	 * @public
	 * @param config - Configuration
	 */
	public constructor(config: ResolvedConfig) {
		this.event = new EventHandler();
		this.dom = null as unknown as DOMTree;
		this.metaTable = config.getMetaTable();
		this.ariaData = config.getAriaData();
	}

	/**
	 * Parse HTML markup.
	 *
	 * @public
	 * @param source - HTML markup.
	 * @returns DOM tree representing the HTML markup.
	 */
	public parseHtml(source: string | Source): HtmlElement {
		if (typeof source === "string") {
			source = {
				data: source,
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
			};
		}

		/* trigger starting event */
		this.trigger("parse:begin", {
			location: null,
		});

		/* reset DOM in case there are multiple calls in the same session */
		const treeLocation = {
			filename: source.filename,
			offset: source.offset,
			line: source.line,
			column: source.column,
			size: 0,
		};
		this.dom = new DOMTree(treeLocation, this.ariaData);

		/* trigger any rules waiting for DOM load event */
		this.trigger("dom:load", {
			source,
			location: null,
		});

		const lexer = new Lexer();
		const tokenStream = lexer.tokenize(source);

		/* consume all tokens from the stream */
		let it = this.next(tokenStream);
		while (!it.done) {
			const token = it.value;
			this.consume(source, token, tokenStream);
			it = this.next(tokenStream);
		}

		/* resolve any dynamic meta element properties */
		this.dom.resolveMeta(this.metaTable);

		/* enable cache on root element, all children already have cached enabled */
		this.dom.root.cacheEnable();

		/* trigger any rules waiting for DOM ready */
		this.trigger("dom:ready", {
			document: this.dom,
			source,

			/* disable location for this event so rules can use implicit node location
			 * instead */
			location: null,
		});

		/* trigger ending event */
		this.trigger("parse:end", {
			location: null,
		});

		return this.dom.root;
	}

	/**
	 * Detect optional end tag.
	 *
	 * Some tags have optional end tags (e.g. <ul><li>foo<li>bar</ul> is
	 * valid). The parser handles this by checking if the element on top of the
	 * stack when is allowed to omit.
	 */
	/**
	 * Check whether a given element would be implicitly closed by an incoming
	 * start tag. Used both in `closeOptional` and in the multi-level lookahead.
	 */
	private wouldCloseElement(token: TagOpenToken, element: HtmlElement): boolean {
		if (!element.meta) {
			return false;
		}
		const implicitClosed = element.meta.implicitClosed;
		if (!implicitClosed) {
			return false;
		}
		const tagName = token.data[2];
		const incomingMeta = this.metaTable.getMetaFor(tagName);
		return implicitClosed.some((entry) => {
			if (!entry.startsWith("@")) {
				return entry === tagName;
			}
			return incomingMeta ? matchesContentCategory(incomingMeta, entry) : false;
		});
	}

	/**
	 * Walk up the active stack to find the parent element that will remain
	 * after all multi-level implicit closes triggered by the incoming start tag.
	 * For a single-level close this is equivalent to `getActive().parent`.
	 */
	private getParentAfterImplicitClose(token: TagOpenToken): HtmlElement {
		let current = this.dom.getActive();
		while (!current.isRootElement() && this.wouldCloseElement(token, current)) {
			const { parent } = current;
			/* istanbul ignore next -- an active element can only lack a parent if the
			 * DOM stack has been manually corrupted or an element was detached. */
			if (!parent) {
				break;
			}
			current = parent;
		}
		return current;
	}

	private closeOptional(token: TagOpenToken): boolean {
		const active = this.dom.getActive();

		/* if the element doesn't have metadata it cannot have optional end
		 * tags. Period. */
		if (!active.meta) {
			return false;
		}

		const open = !token.data[1];

		if (open) {
			/* a new element is opened, check if the new element should close the
			 * previous; entries may be explicit tag names or @category strings */
			return this.wouldCloseElement(token, active);
		}
		return this.closeOptionalEndTag(token, active);
	}

	/**
	 * Check whether the active element can be implicitly closed by an incoming
	 * end tag. The end tag may close a direct parent or any ancestor, as long as
	 * every intermediate element can also have its end tag omitted.
	 * This handles cases like `</table>` implicitly closing `<td>`, `<tr>`, `<tbody>`.
	 */
	private closeOptionalEndTag(token: TagOpenToken, active: HtmlElement): boolean {
		const tagName = token.data[2];

		/* if we are explicitly closing the active element, ignore implicit */
		if (active.is(tagName)) {
			return false;
		}

		if (!canOmitEndTag(active)) {
			return false;
		}

		let ancestor = active.parent;
		while (ancestor && !ancestor.isRootElement()) {
			if (ancestor.is(tagName)) {
				return true;
			}
			if (!canOmitEndTag(ancestor)) {
				return false;
			}
			ancestor = ancestor.parent;
		}
		return false;
	}

	/**
	 * Check whether an intermediary element (e.g. `<head>` or `<body>`) should
	 * be implicitly opened before the incoming element is inserted under
	 * `parent`.
	 *
	 * If the parent's metadata defines an `implicitOpen` rule that matches the
	 * incoming element, a new `HtmlElement` for the intermediary is created and
	 * returned (with `parent` as its parent). The caller is responsible for
	 * pushing it onto the active stack and firing the relevant events.
	 *
	 * Returns `null` when no implicit open is required.
	 */
	private peekImplicitOpen(token: TagOpenToken, parent: HtmlElement | null): HtmlElement | null {
		if (!parent?.meta?.implicitOpen) {
			return null;
		}

		const tagName = token.data[2];
		const incomingMeta = this.metaTable.getMetaFor(tagName);

		for (const entry of parent.meta.implicitOpen) {
			const matches = entry.for.some((selector) => {
				if (!selector.startsWith("@")) {
					return selector === tagName;
				}
				return incomingMeta ? matchesContentCategory(incomingMeta, selector) : false;
			});

			if (matches) {
				const intermediaryMeta = this.metaTable.getMetaFor(entry.open);
				const element = HtmlElement.createElement(entry.open, token.location, {
					closed: Node.CLOSED_OPEN,
					meta: intermediaryMeta,
					parent,
					aria: this.ariaData,
				});
				element._setImplicit(true);
				return element;
			}
		}

		return null;
	}

	/**
	 * @internal
	 */
	/* eslint-disable-next-line complexity -- there isn't really a good other way to structure this method (that is still readable) */
	private consume(source: Source, token: Token, tokenStream: TokenStream): void {
		switch (token.type) {
			case TokenType.UNICODE_BOM:
				/* ignore */
				break;

			case TokenType.TAG_OPEN:
				this.consumeTag(source, token, tokenStream);
				break;

			case TokenType.WHITESPACE:
				this.trigger("whitespace", {
					text: token.data[0],
					location: token.location,
				});
				this.appendText(token.data[0], token.location);
				break;

			case TokenType.DIRECTIVE:
				this.consumeDirective(token);
				break;

			case TokenType.CONDITIONAL:
				this.consumeConditional(token);
				break;

			case TokenType.COMMENT:
				this.consumeComment(token);
				break;

			case TokenType.DOCTYPE_OPEN:
				this.consumeDoctype(token, tokenStream);
				break;

			case TokenType.TEXT:
			case TokenType.TEMPLATING:
			case TokenType.SCRIPT:
			case TokenType.STYLE:
				this.appendText(token.data[0], token.location);
				break;

			case TokenType.EOF:
				this.closeTree(source, token.location);
				break;
		}
	}

	/**
	 * @internal
	 */
	/* eslint-disable-next-line complexity -- technical debt, chould be refactored a bit */
	protected consumeTag(source: Source, startToken: TagOpenToken, tokenStream: TokenStream): void {
		const tokens = Array.from(
			this.consumeUntil(tokenStream, TokenType.TAG_CLOSE, startToken.location),
		);
		const endToken = tokens.at(-1) as TagCloseToken;
		const isStartTag = !startToken.data[1];

		/* baseParent is the parent as determined by the optional-close logic.
		 * For start tags we walk up through all levels that will be implicitly
		 * closed (multi-level), so the node is created with the correct parent
		 * from the outset. For close tags we walk up to the element being
		 * explicitly closed (the matching tagName ancestor). */
		let baseParent: HtmlElement;
		if (isStartTag) {
			baseParent = this.getParentAfterImplicitClose(startToken);
		} else {
			const tagName = startToken.data[2];
			let cur = this.dom.getActive();
			while (!cur.isRootElement() && !cur.is(tagName)) {
				const { parent } = cur;
				/* istanbul ignore next -- an active element can only lack a parent if the
				 * DOM stack has been manually corrupted or an element was detached. */
				if (!parent) {
					break;
				}
				cur = parent;
			}
			baseParent = cur;
		}

		/* for start tags, pre-create any intermediary element that should be
		 * implicitly opened (e.g. <head>/<body> under <html>).  This must happen
		 * before the actual node is created so that the node's parent is set
		 * correctly from the start. */
		const implicitParent = isStartTag ? this.peekImplicitOpen(startToken, baseParent) : null;
		const parent = implicitParent ?? baseParent;

		const node = HtmlElement.fromTokens(startToken, endToken, parent, this.metaTable, {
			aria: this.ariaData,
			namespace: this.currentNamespace,
		});
		const isClosing = !isStartTag || node.closed !== Node.CLOSED_OPEN;
		const isForeign = node.meta?.foreign;

		/* Close any elements that are implicitly closed by the incoming tag before
		 * continuing to process it. Loops to handle multi-level chains, e.g.:
		 * - start tag `<tbody>` implicitly closes `<th>`, `<tr>`, `<thead>` in sequence
		 * - end tag `</table>` implicitly closes `<td>`, `<tr>`, `<tbody>` in sequence */
		while (this.closeOptional(startToken)) {
			const active = this.dom.getActive();
			active.closed = Node.CLOSED_IMPLICIT_CLOSED;
			this.closeElement(source, node, active, startToken.location);
			this.dom.popActive();
		}

		if (isStartTag) {
			/* push the implicitly opened intermediary before the actual element;
			 * use the incoming token's location as a proxy since the implicit
			 * element has no tag of its own */
			if (implicitParent) {
				this.dom.pushActive(implicitParent);
				this.trigger("tag:start", {
					target: implicitParent,
					location: startToken.location,
				});
				this.trigger("tag:ready", {
					target: implicitParent,
					location: startToken.location,
				});
			}
			this.dom.pushActive(node);
			this.trigger("tag:start", {
				target: node,
				location: startToken.location,
			});
		}

		for (let i = 0; i < tokens.length; i++) {
			const token = tokens[i];
			switch (token.type) {
				case TokenType.WHITESPACE:
					/* eslint-disable-next-line unicorn/no-break-in-nested-loop -- technical debt */
					break;
				case TokenType.ATTR_NAME:
					this.consumeAttribute(source, node, token, tokens[i + 1]);
					/* eslint-disable-next-line unicorn/no-break-in-nested-loop -- technical debt */
					break;
			}
		}

		/* emit tag:ready unless this is a end tag */
		if (isStartTag) {
			this.trigger("tag:ready", {
				target: node,
				location: endToken.location,
			});
		}

		if (isClosing) {
			const active = this.dom.getActive();

			/* if this is not an open tag it is a close tag and thus we force it to be
			 * one, in case it is detected as void */
			if (!isStartTag) {
				node.closed = Node.CLOSED_END_TAG;
			}

			const mismatched = !active.is(node.tagName);

			/* if this element is closed with an end tag but is would it will not be
			 * closed again (it is already closed automatically since it is
			 * void). Closing again will have side-effects as it will close the parent
			 * and cause a mess later. */
			const voidClosed = !isStartTag && node.voidElement;

			/* set before closeElement() so tag:end listeners can see it; location
			 * covers the tag name only, skipping "</" */
			if (!isStartTag && !mismatched && !voidClosed) {
				active._setEndTagLocation(sliceLocation(startToken.location, 2));
			}

			this.closeElement(source, node, active, endToken.location);

			if (!voidClosed && !mismatched) {
				this.dom.popActive();
			}
		} else if (isForeign) {
			/* consume the body of the foreign element so it won't be part of the
			 * document (only the root foreign element is).  */
			this.discardForeignBody(source, node.tagName, tokenStream, startToken.location);
		}
	}

	/**
	 * @internal
	 */
	private closeElement(
		source: Source,
		node: HtmlElement | null,
		active: HtmlElement,
		location: Location,
	): void {
		/* call processElement hook */
		this.processElement(active, source);

		/* trigger event for the closing of the element (the </> tag)*/
		const event: TagEndEvent = {
			target: node,
			previous: active,
			location,
		};
		this.trigger("tag:end", event);

		if (node && !active.is(node.tagName) && active.closed !== Node.CLOSED_IMPLICIT_CLOSED) {
			return;
		}

		/* trigger event for for an element being fully constructed. Special care
		 * for void elements explicit closed <input></input> */
		/* istanbul ignore next -- closeElement() only reaches this point for a
		 * real element; root mismatch cases return before the element-ready event. */
		if (!active.isRootElement()) {
			this.trigger("element:ready", {
				target: active,
				location: active.location,
			});
		}
	}

	private processElement(node: HtmlElement, source: Source): void {
		const processElement = source.hooks?.processElement;
		if (processElement) {
			const metaTable = this.metaTable;
			const context: ProcessElementContext = {
				getMetaFor(this: void, tagName: string): MetaElement | null {
					return metaTable.getMetaFor(tagName);
				},
			};
			processElement.call(context, node);
		}

		/* enable cache on node now that it is fully constructed, must be done
		 * after the hook as it might modify the element */
		node.cacheEnable();
	}

	/**
	 * Discard tokens until the end tag for the foreign element is found.
	 *
	 * @internal
	 */
	private discardForeignBody(
		source: Source,
		foreignTagName: string,
		tokenStream: TokenStream,
		errorLocation: Location,
	): void {
		/* consume elements until the end tag for this foreign element is found */
		let nested = 1;
		let startToken: TagOpenToken | undefined;
		let endToken: TagCloseToken | undefined;
		do {
			/* search for tags */
			const tokens = Array.from(this.consumeUntil(tokenStream, TokenType.TAG_OPEN, errorLocation));
			const [last] = tokens.slice(-1) as [TagOpenToken];
			const [, tagClosed, tagName] = last.data;

			/* special case: SVG <title> and <desc> should be intact as it affects accessibility */
			if (!tagClosed && svgShouldRetainTag(foreignTagName, tagName)) {
				const oldNamespace = this.currentNamespace;
				this.currentNamespace = "svg";
				this.consumeTag(source, last, tokenStream);
				this.consumeUntilMatchingTag(source, tokenStream, tagName);
				this.currentNamespace = oldNamespace;
				continue;
			}

			/* keep going unless the new tag matches the foreign root element */
			if (tagName.toLowerCase() !== foreignTagName.toLowerCase()) {
				continue;
			}

			/* locate end token and determine if this is a self-closed tag */
			const endTokens = Array.from(
				this.consumeUntil(tokenStream, TokenType.TAG_CLOSE, last.location),
			);
			endToken = endTokens.at(-1) as TagCloseToken;
			const selfClosed = endToken.data[0] === "/>";

			/* since foreign element may be nested keep a count for the number of
			 * opened/closed elements */
			if (tagClosed) {
				startToken = last;
				nested--;
			} else if (!selfClosed) {
				nested++;
			}
		} while (nested > 0);

		/* istanbul ignore next: this should never happen because `consumeUntil`
		 * would have thrown errors however TypeScript does not know that */
		if (!startToken || !endToken) {
			return;
		}

		const active = this.dom.getActive();
		const node = HtmlElement.fromTokens(startToken, endToken, active, this.metaTable, {
			aria: this.ariaData,
		});

		active._setEndTagLocation(sliceLocation(startToken.location, 2));
		this.closeElement(source, node, active, endToken.location);
		this.dom.popActive();
	}

	/**
	 * @internal
	 */
	private consumeAttribute(
		source: Source,
		node: HtmlElement,
		token: AttrNameToken,
		next?: Token,
	): void {
		const { meta } = node;
		const keyLocation = this.getAttributeKeyLocation(token);
		const valueLocation = this.getAttributeValueLocation(next);
		const location = this.getAttributeLocation(token, next);
		const haveValue = isAttrValueToken(next);
		const attrData: AttributeData = {
			key: token.data[1],
			value: null,
			quote: null,
		};

		if (haveValue) {
			const [, , value, quote] = next.data;
			attrData.value = value;
			attrData.quote = quote ?? null;
		}

		/* get callback to process attributes, default is to just return attribute
		 * data right away but a transformer may override it to allow aliasing
		 * attributes, e.g ng-attr-foo or v-bind:foo */
		let processAttribute: ProcessAttributeCallback = (
			attr: AttributeData,
		): Iterable<AttributeData> => [attr];
		if (source.hooks?.processAttribute) {
			processAttribute = source.hooks.processAttribute;
		}

		/* handle deprecated callbacks */
		let iterator: Iterable<AttributeData>;
		const legacy = processAttribute.call({}, attrData);
		if (typeof legacy[Symbol.iterator] !== "function") {
			/* AttributeData */
			iterator = [attrData];
		} else {
			/* Iterable<AttributeData> */
			iterator = legacy;
		}

		/* process attribute(s) */
		for (const attr of iterator) {
			const event: AttributeEvent = {
				target: node,
				key: attr.key,
				value: attr.value,
				quote: attr.quote,
				originalAttribute: attr.originalAttribute,
				location,
				keyLocation,
				valueLocation,
				meta: meta?.attributes[attr.key] ?? null,
			};
			this.trigger("attr", event);
			node.setAttribute(
				attr.key,
				attr.value,
				location,
				keyLocation,
				valueLocation,
				attr.originalAttribute,
			);
		}
	}

	/**
	 * Takes attribute key token an returns location.
	 */
	private getAttributeKeyLocation(token: AttrNameToken): Location {
		return token.location;
	}

	/**
	 * Take attribute value token and return a new location referring to only the
	 * value.
	 *
	 * foo="bar"    foo='bar'    foo=bar    foo      foo=""
	 *      ^^^          ^^^         ^^^    (null)   (null)
	 */
	private getAttributeValueLocation(token?: Token): Location | null {
		if (token?.type !== TokenType.ATTR_VALUE || token.data[2] === "") {
			return null;
		}
		const quote = token.data[3];
		if (quote) {
			return sliceLocation(token.location, 2, -1);
		}
		return sliceLocation(token.location, 1);
	}

	/**
	 * Take attribute key and value token an returns a new location referring to
	 * an aggregate location covering key, quotes if present and value.
	 */
	private getAttributeLocation(key: AttrNameToken, value?: Token): Location {
		const begin = key.location;
		const end = value?.type === TokenType.ATTR_VALUE ? value.location : undefined;
		return {
			filename: begin.filename,
			line: begin.line,
			column: begin.column,
			size: begin.size + (end?.size ?? 0),
			offset: begin.offset,
		};
	}

	/**
	 * @internal
	 */
	protected consumeDirective(token: DirectiveToken): void {
		const [text, preamble, prefix, action, separator1, directive, postamble] = token.data;
		const hasStartBracket = preamble.includes("[");
		const hasEndBracket = postamble.startsWith("]");
		if (hasStartBracket && !hasEndBracket) {
			this.trigger("parse:error", {
				location: sliceLocation(token.location, preamble.length - 1, -postamble.length),
				message: `Missing end bracket "]" on directive "${text}"`,
			});
			return;
		}
		if (!isValidDirective(action)) {
			const begin = preamble.length;
			const end = preamble.length + prefix.length + action.length;
			this.trigger("parse:error", {
				location: sliceLocation(token.location, begin, -text.length + end),
				message: `Unknown directive "${action}"`,
			});
			return;
		}

		const [data, separator2, comment] = parseDirectiveData(directive);

		/* <!-- [html-validate-action options -- comment] -->
		 *       ^             ^      ^          ^--------------- comment offset
		 *       |             |      \-------------------------- options offset
		 *       |             \--------------------------------- action offset
		 *       \----------------------------------------------- prefix offset
		 */
		const actionOffset = preamble.length + prefix.length;
		const optionsOffset = actionOffset + action.length + separator1.length;
		const commentOffset = optionsOffset + data.length + separator2.length;

		const location = sliceLocation(token.location, preamble.length - 1, -postamble.length + 1);
		const actionLocation = sliceLocation(
			token.location,
			actionOffset,
			actionOffset + action.length,
		);
		const optionsLocation = data
			? sliceLocation(token.location, optionsOffset, optionsOffset + data.length)
			: undefined;
		const commentLocation = comment
			? sliceLocation(token.location, commentOffset, commentOffset + comment.length)
			: undefined;

		this.trigger("directive", {
			action,
			data,
			comment: comment || "",
			location,
			actionLocation,
			optionsLocation,
			commentLocation,
		});
	}

	/**
	 * Consumes conditional comment in tag form.
	 *
	 * See also the related [[consumeCommend]] method.
	 *
	 * @internal
	 */
	private consumeConditional(token: ConditionalToken): void {
		const element = this.dom.getActive();
		this.trigger("conditional", {
			condition: token.data[1],
			location: token.location,
			parent: element,
		});
	}

	/**
	 * Consumes comment token.
	 *
	 * Tries to find IE conditional comments and emits conditional token if
	 * found. See also the related [[consumeConditional]] method.
	 *
	 * @internal
	 */
	private consumeComment(token: CommentToken): void {
		const comment = token.data[0];
		const element = this.dom.getActive();
		for (const conditional of parseConditionalComment(comment, token.location)) {
			this.trigger("conditional", {
				condition: conditional.expression,
				location: conditional.location,
				parent: element,
			});
		}
	}

	/**
	 * Consumes doctype tokens. Emits doctype event.
	 *
	 * @internal
	 */
	private consumeDoctype(startToken: DoctypeOpenToken, tokenStream: TokenStream): void {
		const tokens = Array.from(
			this.consumeUntil(tokenStream, TokenType.DOCTYPE_CLOSE, startToken.location),
		);
		/* first token is the doctype, second is the closing ">" */
		const doctype: DoctypeValueToken = tokens[0] as DoctypeValueToken;
		const value = doctype.data[0];
		this.dom.doctype = value;
		this.trigger("doctype", {
			tag: startToken.data[1],
			value,
			valueLocation: tokens[0].location,
			location: startToken.location,
		});
	}

	/**
	 * Return a list of tokens found until the expected token was found.
	 *
	 * @internal
	 * @param errorLocation - What location to use if an error occurs
	 */
	protected *consumeUntil(
		tokenStream: TokenStream,
		search: TokenType,
		errorLocation: Location,
	): IterableIterator<Token> {
		let it = this.next(tokenStream);
		while (!it.done) {
			const token = it.value;
			yield token;
			if (token.type === search) {
				return;
			}
			it = this.next(tokenStream);
		}
		throw new ParserError(
			errorLocation,
			`stream ended before ${TokenType[search]} token was found`,
		);
	}

	/**
	 * Consumes tokens until a matching close-tag is found. Tags are appended to
	 * the document.
	 *
	 * @internal
	 */
	private consumeUntilMatchingTag(
		source: Source,
		tokenStream: TokenStream,
		searchTag: string,
	): void {
		const searchTagLower = searchTag.toLowerCase();
		let numOpen = 1;
		let it = this.next(tokenStream);
		while (!it.done) {
			const token = it.value;
			this.consume(source, token, tokenStream);
			if (token.type === TokenType.TAG_OPEN) {
				const [, close, tagName] = token.data;
				if (tagName.toLowerCase() === searchTagLower) {
					if (close) {
						numOpen--;
					} else {
						numOpen++;
					}
					if (numOpen === 0) {
						return;
					}
				}
			}
			it = this.next(tokenStream);
		}
	}

	private next(tokenStream: TokenStream): IteratorResult<Token> {
		const it = tokenStream.next();
		if (!it.done) {
			const token = it.value;
			this.trigger("token", {
				location: token.location,
				/* eslint-disable-next-line @typescript-eslint/no-deprecated -- technical debt */
				type: token.type,
				/* eslint-disable-next-line @typescript-eslint/no-deprecated -- technical debt */
				data: Array.from(token.data),
				token,
			});
		}
		return it;
	}

	/**
	 * Listen on events.
	 *
	 * @public
	 * @param event - Event name.
	 * @param listener - Event callback.
	 * @returns A function to unregister the listener.
	 */
	public on<K extends keyof ListenEventMap>(
		event: K,
		listener: (event: string, data: ListenEventMap[K]) => void,
	): () => void;
	public on(event: string, listener: EventCallback): () => void;
	public on(event: string, listener: EventCallback): () => void {
		return this.event.on(event, listener);
	}

	/**
	 * Listen on single event. The listener is automatically unregistered once the
	 * event has been received.
	 *
	 * @public
	 * @param event - Event name.
	 * @param listener - Event callback.
	 * @returns A function to unregister the listener.
	 */
	public once<K extends keyof ListenEventMap>(
		event: K,
		listener: (event: string, data: ListenEventMap[K]) => void,
	): () => void;
	public once(event: string, listener: EventCallback): () => void;
	public once(event: string, listener: EventCallback): () => void {
		return this.event.once(event, listener);
	}

	/**
	 * Defer execution. Will call function sometime later.
	 *
	 * @internal
	 * @param cb - Callback to execute later.
	 */
	public defer(cb: () => void): void {
		this.event.once("*", cb);
	}

	/**
	 * Trigger event.
	 *
	 * @internal
	 * @param event - Event name
	 * @param data - Event data
	 */
	public trigger<K extends keyof TriggerEventMap>(event: K, data: TriggerEventMap[K]): void;
	public trigger(event: string, data: Event | { location: undefined }): void {
		if (data.location === undefined) {
			throw new Error("Triggered event must contain location");
		}
		this.event.trigger(event, data);
	}

	/**
	 * @internal
	 */
	public getEventHandler(): EventHandler {
		return this.event;
	}

	/**
	 * Appends a text node to the current element on the stack.
	 */
	private appendText(text: string, location: Location): void {
		this.dom.getActive().appendText(text, location);
	}

	/**
	 * Trigger close events for any still open elements.
	 */
	private closeTree(source: Source, location: Location): void {
		const documentElement = this.dom.root;
		let active = this.dom.getActive();
		while (!active.isRootElement()) {
			if ((active.meta?.implicitClosed || active.meta?.optionalEnd) && !hasExcludedParent(active)) {
				active.closed = Node.CLOSED_IMPLICIT_CLOSED;
				this.closeElement(source, documentElement, active, location);
			} else {
				this.closeElement(source, null, active, location);
			}
			this.dom.popActive();
			active = this.dom.getActive();
		}
	}
}
