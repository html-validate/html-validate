import { type AriaModule, getAriaData } from "@html-validate/w3c-data/aria";
import { type TagCloseToken, type TagOpenToken } from "../lexer";
import { type Location, sliceLocation } from "../location";
import { type MetaElement, MetaCopyableProperty, setMetaProperty } from "../meta/element";
import { type HtmlElementLike } from "../meta/html-element-like";
import { type MetaTable } from "../meta/table";
import { Attribute } from "./attribute";
import { type CSSStyleDeclaration, parseCssDeclaration } from "./css";
import { DOMNode } from "./domnode";
import { DOMTokenList } from "./domtokenlist";
import { DynamicValue } from "./dynamic-value";
import { type NodeClosed, type NodeType, Node } from "./nodetype";
import { resolveAriaRole } from "./resolve-aria-role";
import { generateIdSelector, parseSelector } from "./selector";
import { TextNode } from "./text";

const CHILD_ELEMENTS = Symbol("childElements");
const ROLE = Symbol("role");
const NOMINAL_ROLE = Symbol("nominalRole");
const TABINDEX = Symbol("tabindex");
const ID_TABLE = Symbol("idTable");

declare module "./cache" {
	export interface DOMNodeCache {
		[CHILD_ELEMENTS]: HtmlElement[];
		[ROLE]: string;
		[NOMINAL_ROLE]: string | null;
		[TABINDEX]: number | null;
		[ID_TABLE]: Map<string, readonly HtmlElement[]>;
	}
}

interface HtmlElementDetails {
	nodeType: typeof Node.ELEMENT_NODE;
	tagName: string;
	parent: HtmlElement | null;
	closed: NodeClosed;
	meta: MetaElement | null;
	location: Location;
	aria: AriaModule;
}

interface HtmlElementRootDetails {
	nodeType: typeof Node.DOCUMENT_NODE;
	location: Location;
	aria: AriaModule;
}

/**
 * Returns true if the node is an element node.
 *
 * @public
 */
export function isElementNode(node: DOMNode | null | undefined): node is HtmlElement {
	return node?.nodeType === Node.ELEMENT_NODE;
}

function isInvalidTagName(tagName: string | undefined): tagName is "" | "*" {
	return tagName === "" || tagName === "*";
}

function createAdapter(node: HtmlElement): HtmlElementLike {
	return {
		closest(selectors) {
			return node.closest(selectors)?._adapter;
		},
		getAttribute(name) {
			return node.getAttribute(name)?.value;
		},
		hasAttribute(name) {
			return node.hasAttribute(name);
		},
		matches(selectors) {
			return node.matches(selectors);
		},
	};
}

/**
 * @public
 */
export class HtmlElement extends DOMNode {
	public readonly tagName: string;
	public readonly voidElement: boolean;
	public readonly depth: number;
	public closed: NodeClosed;
	protected readonly attr: Record<string, Attribute[]>;
	private metaElement: MetaElement | null;
	private annotation: string | null;
	private _parent: HtmlElement | null;
	private _ownerDocument: HtmlElement | null;
	private _endTagLocation: Location | null;
	private _implicit: boolean;
	private readonly ariaData: AriaModule;

	/** @internal */
	public readonly _adapter: HtmlElementLike;

	private constructor(details: HtmlElementDetails | HtmlElementRootDetails);
	private constructor(details: {
		nodeType: NodeType;
		tagName?: string;
		parent?: HtmlElement | null;
		closed?: NodeClosed;
		meta?: MetaElement | null;
		location: Location;
		aria: AriaModule;
	}) {
		const {
			nodeType,
			tagName,
			parent = null,
			closed = Node.CLOSED_END_TAG,
			meta = null,
			location,
			aria,
		} = details;
		super(nodeType, tagName, location);

		if (isInvalidTagName(tagName)) {
			throw new Error(`The tag name provided ("${tagName}") is not a valid name`);
		}

		this.tagName = tagName ?? "#document";
		this._parent = null;
		this.attr = {};
		this.metaElement = meta ?? null;
		this.closed = closed;
		this.voidElement = meta ? Boolean(meta.void) : false;
		this.depth = 0;
		this.annotation = null;
		this._ownerDocument = null;
		this._endTagLocation = null;
		this._implicit = false;
		this.ariaData = aria;
		this._adapter = createAdapter(this);

		if (!parent) {
			return;
		}

		parent.append(this);

		/* calculate depth in domtree */
		let cur: HtmlElement = parent;
		while (cur.parent) {
			this.depth++;
			cur = cur.parent;
		}
	}

	/**
	 * Manually create a new element. This is primary useful for test-cases. While
	 * the API is public it is not meant for general consumption and is not
	 * guaranteed to be stable across versions.
	 *
	 * Use at your own risk. Prefer to use [[Parser]] to parse a string of markup
	 * instead.
	 *
	 * @public
	 * @since 8.22.0
	 * @param tagName - Element tagname.
	 * @param location - Element location.
	 * @param details - Additional element details. `aria` must be the configured
	 * ARIA data (`ResolvedConfig.getAriaData()`).
	 */
	public static createElement(
		tagName: string,
		location: Location,
		details: {
			closed?: NodeClosed;
			meta?: MetaElement | null;
			parent?: HtmlElement;
			aria: AriaModule;
		},
	): HtmlElement;

	/**
	 * Manually create a new element without passing ARIA data. This is primary
	 * useful for test-cases. While the API is public it is not meant for general
	 * consumption and is not guaranteed to be stable across versions.
	 *
	 * Use at your own risk. Prefer to use [[Parser]] to parse a string of markup
	 * instead.
	 *
	 * @public
	 * @since 8.22.0
	 * @deprecated Pass the configured ARIA data (`ResolvedConfig.getAriaData()`)
	 * as `details.aria`. When omitted it defaults to WAI-ARIA 1.2. It will be
	 * required in the next major version.
	 * @param tagName - Element tagname.
	 * @param location - Element location.
	 * @param details - Additional element details.
	 */
	public static createElement(
		tagName: string,
		location: Location,
		details?: {
			closed?: NodeClosed;
			meta?: MetaElement | null;
			parent?: HtmlElement;
		},
	): HtmlElement;

	public static createElement(
		tagName: string,
		location: Location,
		details: {
			closed?: NodeClosed;
			meta?: MetaElement | null;
			parent?: HtmlElement;
			aria?: AriaModule;
		} = {},
	): HtmlElement {
		const {
			closed = Node.CLOSED_END_TAG,
			meta = null,
			parent = null,
			aria = getAriaData("1.2"),
		} = details;
		return new HtmlElement({
			nodeType: Node.ELEMENT_NODE,
			tagName,
			parent,
			closed,
			meta,
			location,
			aria,
		});
	}

	/**
	 * @internal
	 */
	public static rootNode(location: Location, aria: AriaModule): HtmlElement {
		const root = new HtmlElement({
			nodeType: Node.DOCUMENT_NODE,
			location,
			aria,
		});
		root.setAnnotation("#document");
		return root;
	}

	/**
	 * @internal
	 *
	 * @param options - `aria` is the ARIA data module for the configured ARIA
	 * version, `namespace` is appended to the tagName if given.
	 */
	public static fromTokens(
		startToken: TagOpenToken,
		endToken: TagCloseToken,
		parent: HtmlElement | null,
		metaTable: MetaTable | null,
		options: { aria: AriaModule; namespace?: string },
	): HtmlElement {
		const { aria, namespace = "" } = options;
		const name = startToken.data[2];
		if (!name) {
			throw new Error("tagName cannot be empty");
		}

		const tagName = namespace ? `${namespace}:${name}` : name;
		const meta = metaTable ? metaTable.getMetaFor(tagName) : null;
		const open = startToken.data[1] !== "/";
		const closed = isClosed(endToken, meta);

		/* location contains position of '<' so strip it out */
		const location = sliceLocation(startToken.location, 1);

		return new HtmlElement({
			nodeType: Node.ELEMENT_NODE,
			tagName,
			parent: open ? parent : null,
			closed,
			meta,
			location,
			aria,
		});
	}

	/**
	 * Location of the tag name in the start tag, e.g. `div` in `<div>`.
	 *
	 * Alias of {@link DOMNode.location}.
	 *
	 * @public
	 * @since 11.17.0
	 */
	public get startTagLocation(): Location {
		return this.location;
	}

	/**
	 * Location of the tag name in the end tag, e.g. `div` in `</div>`.
	 *
	 * Is `null` if the element has no end tag in the source, e.g. void elements,
	 * self-closed elements and elements closed implicitly.
	 *
	 * @public
	 * @since 11.17.0
	 */
	public get endTagLocation(): Location | null {
		return this._endTagLocation;
	}

	/**
	 * @internal
	 */
	public _setEndTagLocation(location: Location | null): void {
		this._endTagLocation = location;
	}

	/**
	 * True for elements opened by the parser without a start tag in the source,
	 * their `location` refers to the tag that triggered the implicit open.
	 *
	 * @internal
	 */
	public get implicit(): boolean {
		return this._implicit;
	}

	/**
	 * @internal
	 */
	public _setImplicit(implicit: boolean): void {
		this._implicit = implicit;
	}

	/**
	 * Returns annotated name if set or defaults to `<tagName>`.
	 *
	 * E.g. `my-annotation` or `<div>`.
	 */
	public get annotatedName(): string {
		if (this.annotation) {
			return this.annotation;
		}
		return `<${this.tagName}>`;
	}

	/**
	 * Get list of IDs referenced by `aria-labelledby`.
	 *
	 * If the attribute is unset or empty this getter returns null.
	 * If the attribute is dynamic the original {@link DynamicValue} is returned.
	 *
	 * @public
	 */
	public get ariaLabelledby(): string[] | DynamicValue | null {
		const attr = this.getAttribute("aria-labelledby");
		if (!attr?.value) {
			return null;
		}
		if (attr.value instanceof DynamicValue) {
			return attr.value;
		}
		const list = new DOMTokenList(attr.value, attr.valueLocation);
		return list.length > 0 ? Array.from(list) : null;
	}

	/**
	 * Similar to childNodes but only elements.
	 */
	public get childElements(): HtmlElement[] {
		const cached = this.cacheGet(CHILD_ELEMENTS);
		if (cached !== undefined) {
			return cached;
		}
		return this.cacheSet(CHILD_ELEMENTS, this.childNodes.filter(isElementNode));
	}

	/**
	 * Find the first ancestor matching a selector.
	 *
	 * Implementation of DOM specification of Element.closest(selectors).
	 */
	public closest(selectors: string): HtmlElement | null {
		/* eslint-disable-next-line @typescript-eslint/no-this-alias -- false positive*/
		let node: HtmlElement | null = this;
		while (node) {
			if (node.matches(selectors)) {
				return node;
			}
			node = node.parent;
		}
		return null;
	}

	/**
	 * Generate a DOM selector for this element. The returned selector will be
	 * unique inside the current document.
	 */
	public override generateSelector(): string | null {
		/* root element cannot have a selector as it isn't a proper element */
		if (this.isRootElement()) {
			return null;
		}

		const parts = [];

		let root: HtmlElement;
		/* eslint-disable-next-line @typescript-eslint/no-this-alias -- false positive */
		for (root = this; root.parent; root = root.parent) {
			/* .. */
		}

		// eslint-disable-next-line @typescript-eslint/no-this-alias -- false positive
		for (let cur: HtmlElement = this; cur.parent; cur = cur.parent) {
			/* if a unique id is present, use it and short-circuit */
			if (cur.id) {
				const selector = generateIdSelector(cur.id);
				const matches = root.querySelectorAll(selector);
				if (matches.length === 1) {
					parts.push(selector);
					break;
				}
			}

			const parent = cur.parent;
			const child = parent.childElements;
			const index = child.findIndex((it) => it.unique === cur.unique);
			const numOfType = child.filter((it) => it.is(cur.tagName)).length;
			const solo = numOfType === 1;

			/* if this is the only tagName in this level of siblings nth-child isn't needed */
			if (solo) {
				parts.push(cur.tagName.toLowerCase());
				continue;
			}

			/* this will generate the worst kind of selector but at least it will be accurate (optimizations welcome) */
			parts.push(`${cur.tagName.toLowerCase()}:nth-child(${String(index + 1)})`);
		}

		return parts.toReversed().join(" > ");
	}

	/**
	 * Tests if this element has given tagname.
	 *
	 * If passing "*" this test will pass if any tagname is set.
	 */
	public is(tagName: string): boolean {
		return tagName === "*" || this.tagName.toLowerCase() === tagName.toLowerCase();
	}

	/**
	 * Load new element metadata onto this element.
	 *
	 * Do note that semantics such as `void` cannot be changed (as the element has
	 * already been created). In addition the element will still "be" the same
	 * element, i.e. even if loading meta for a `<p>` tag upon a `<div>` tag it
	 * will still be a `<div>` as far as the rest of the validator is concerned.
	 *
	 * In fact only certain properties will be copied onto the element:
	 *
	 * - content categories (flow, phrasing, etc)
	 * - required attributes
	 * - attribute allowed values
	 * - permitted/required elements
	 *
	 * Properties *not* loaded:
	 *
	 * - inherit
	 * - deprecated
	 * - foreign
	 * - void
	 * - implicitClosed
	 * - optionalEnd
	 * - optionalEndExcludedParents
	 * - scriptSupporting
	 * - deprecatedAttributes
	 *
	 * Changes to element metadata will only be visible after `element:ready` (and
	 * the subsequent `dom:ready` event).
	 */
	public loadMeta(meta: MetaElement): void {
		this.metaElement ??= {} as MetaElement;
		for (const key of MetaCopyableProperty) {
			const value = meta[key];
			if (value !== undefined) {
				setMetaProperty(this.metaElement, key, value);
			} else {
				/* eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- technical debt */
				delete this.metaElement[key];
			}
		}
	}

	/**
	 * Match this element against given selectors. Returns true if any selector
	 * matches.
	 *
	 * Implementation of DOM specification of Element.matches(selectors).
	 */
	public matches(selectorList: string): boolean {
		return selectorList.split(",").some((it) => {
			const selector = parseSelector(it.trim());
			return selector.matchElement(this);
		});
	}

	public get meta(): MetaElement | null {
		return this.metaElement;
	}

	/**
	 * Returns true if this element is labelable according to its metadata.
	 *
	 * @public
	 * @since 11.22.0
	 */
	public get isLabelable(): boolean {
		const labelable = this.metaElement?.labelable;
		if (typeof labelable === "function") {
			return labelable(this._adapter);
		}
		return Boolean(labelable);
	}

	public get parent(): HtmlElement | null {
		return this._parent;
	}

	/**
	 * Get current role for this element (explicit with `role` attribute or mapped
	 * with implicit role).
	 *
	 * @since 8.9.1
	 */
	public get role(): string | DynamicValue | null {
		const cached = this.cacheGet(ROLE);
		if (cached !== undefined) {
			return cached;
		}

		const role = this.getAttribute("role");
		if (role) {
			return this.cacheSet(ROLE, role.value);
		}

		if (this.metaElement) {
			const { aria } = this.metaElement;
			const implicitRole = aria.implicitRole(this._adapter);
			return this.cacheSet(ROLE, implicitRole);
		}

		return this.cacheSet(ROLE, null);
	}

	/**
	 * Get the nominal ARIA role for this element, resolved from the role
	 * tokens supported by the configured ARIA specification.
	 *
	 * Unlike {@link HtmlElement.role} this resolves the role against the
	 * configured ARIA specification:
	 *
	 * - When the `role` attribute holds multiple tokens the first role defined in
	 *   the specification is used (fallback roles).
	 * - Abstract and unknown roles are skipped.
	 * - An empty, whitespace-only or valueless `role` attribute falls back to the
	 *   implicit role.
	 *
	 * Role conflicts are not resolved: `role="presentation"` or `role="none"` is
	 * returned as-is even when the element is focusable or has global ARIA
	 * attributes (where user agents would ignore the presentational role and
	 * use the implicit role instead). Callers needing this must handle it
	 * themselves.
	 *
	 * Returns `null` when the role cannot be fully determined, e.g. when the
	 * `role` attribute is dynamic, when no valid role is present or when the
	 * element has neither an explicit nor an implicit role.
	 *
	 * @public
	 * @since 11.27.0
	 */
	public get nominalRole(): string | null {
		const cached = this.cacheGet(NOMINAL_ROLE);
		if (cached !== undefined) {
			return cached;
		}

		const resolved = resolveAriaRole(this, (role) => this.ariaData.getRoleData(role));
		return this.cacheSet(NOMINAL_ROLE, resolved?.data.role ?? null);
	}

	/**
	 * Set annotation for this element.
	 */
	public setAnnotation(text: string): void {
		this.annotation = text;
	}

	/**
	 * Set attribute. Stores all attributes set even with the same name.
	 *
	 * @param key - Attribute name
	 * @param value - Attribute value. Use `null` if no value is present.
	 * @param location - location of full attribute (key, delimiter, quotes and value).
	 * @param keyLocation - Location of the attribute name.
	 * @param valueLocation - Location of the attribute value (excluding quotation)
	 * @param originalAttribute - If attribute is an alias for another attribute
	 * (dynamic attributes) set this to the original attribute name.
	 */
	/* eslint-disable-next-line @typescript-eslint/max-params -- technical debt */
	public setAttribute(
		key: string,
		value: string | DynamicValue | null,
		location: Location,
		keyLocation: Location,
		valueLocation: Location | null,
		originalAttribute?: string,
	): void {
		key = key.toLowerCase();

		const attr = new Attribute(key, value, location, keyLocation, valueLocation, originalAttribute);
		const list = this.attr[key] as Attribute[] | undefined;
		if (list) {
			list.push(attr);
		} else {
			this.attr[key] = [attr];
		}
	}

	/**
	 * Get parsed tabindex for this element.
	 *
	 * - If `tabindex` attribute is not present `null` is returned.
	 * - If attribute value is omitted or the empty string `null` is returned.
	 * - If attribute value cannot be parsed `null` is returned.
	 * - If attribute value is dynamic `0` is returned.
	 * - Otherwise the parsed value is returned.
	 *
	 * This property does *NOT* take into account if the element have a default
	 * `tabindex` (such as `<input>` have). Instead use the `focusable` metadata
	 * property to determine this.
	 *
	 * @public
	 * @since 8.16.0
	 */
	public get tabIndex(): number | null {
		const cached = this.cacheGet(TABINDEX);
		if (cached !== undefined) {
			return cached;
		}

		const tabindex = this.getAttribute("tabindex");
		if (!tabindex) {
			return this.cacheSet(TABINDEX, null);
		}

		if (tabindex.value === null || tabindex.value === "") {
			return this.cacheSet(TABINDEX, null);
		}

		if (tabindex.value instanceof DynamicValue) {
			return this.cacheSet(TABINDEX, 0);
		}

		const parsed = Math.trunc(Number(tabindex.value));
		if (Number.isNaN(parsed)) {
			return this.cacheSet(TABINDEX, null);
		}

		return this.cacheSet(TABINDEX, parsed);
	}

	/**
	 * Read-only property with the type of the text content of this
	 * element.
	 *
	 * @internal
	 */
	public get textType(): "text" | "script" | "css" {
		const tagName = this.tagName.toLowerCase();
		if (tagName === "script") {
			return "script";
		}
		if (tagName === "style") {
			return "css";
		}
		return "text";
	}

	/**
	 * Get a list of all attributes on this node.
	 */
	public get attributes(): Attribute[] {
		return Object.values(this.attr).reduce((result, cur) => {
			return result.concat(cur);
		}, []);
	}

	public hasAttribute(key: string): boolean {
		key = key.toLowerCase();
		return Object.hasOwn(this.attr, key);
	}

	/**
	 * Get attribute.
	 *
	 * By default only the first attribute is returned but if the code needs to
	 * handle duplicate attributes the `all` parameter can be set to get all
	 * attributes with given key.
	 *
	 * This usually only happens when code contains duplicate attributes (which
	 * `no-dup-attr` will complain about) or when a static attribute is combined
	 * with a dynamic, consider:
	 *
	 * <p class="foo" dynamic-class="bar">
	 *
	 * @param key - Attribute name
	 * @param all - Return single or all attributes.
	 */
	public getAttribute(key: string): Attribute | null;
	public getAttribute(key: string, all: true): Attribute[];
	public getAttribute(key: string, all: boolean = false): Attribute | Attribute[] | null {
		key = key.toLowerCase();
		if (Object.hasOwn(this.attr, key)) {
			const matches = this.attr[key];
			return all ? matches : matches[0];
		}
		return all ? [] : null;
	}

	/**
	 * Get attribute value.
	 *
	 * Returns the attribute value if present.
	 *
	 * - Missing attributes return `null`.
	 * - Boolean attributes return `null`.
	 * - `DynamicValue` returns attribute expression.
	 *
	 * @param key - Attribute name
	 * @returns Attribute value or null.
	 */
	public getAttributeValue(key: string): string | null {
		const attr = this.getAttribute(key);
		if (attr) {
			return attr.value !== null ? attr.value.toString() : null;
		}
		return null;
	}

	/**
	 * Add text as a child node to this element.
	 *
	 * @since v11.5.4
	 * @param text - Text to add.
	 * @param location - Source code location of this text.
	 */
	public appendText(text: string | { dynamic: string }, location: Location): void;

	/**
	 * Add text as a child node to this element.
	 *
	 * @deprecated `appendText()` with `DynamicValue` is not safe to use, use `appendText({ dynamic: "expr" })` instead.
	 * @since v11.5.4
	 * @param text - Text to add.
	 * @param location - Source code location of this text.
	 */
	/* eslint-disable-next-line @typescript-eslint/unified-signatures -- this signature is deprecated, the other is not */
	public appendText(text: DynamicValue, location: Location): void;

	public appendText(text: string | DynamicValue | { dynamic: string }, location: Location): void {
		if (typeof text !== "string") {
			if ("dynamic" in text) {
				text = new DynamicValue(text.dynamic);
			} else {
				/* handle when a receiving a `DynamicValue` from a different
				 * implementation, e.g. we're running in ESM but a plugin was loaded
				 * with CJS */
				text = new DynamicValue(text.expr);
			}
		}
		this.childNodes.push(new TextNode(text, location));
	}

	/**
	 * Return a list of all known classes on the element. Dynamic values are
	 * ignored.
	 */
	public get classList(): DOMTokenList {
		if (!this.hasAttribute("class")) {
			return new DOMTokenList(null, null);
		}
		const classes = this.getAttribute("class", true)
			.filter((attr) => attr.isStatic)
			.map((attr) => attr.value)
			.join(" ");
		return new DOMTokenList(classes, null);
	}

	/**
	 * Get element ID if present.
	 */
	public get id(): string | null {
		return this.getAttributeValue("id");
	}

	/**
	 * The document this element belongs to, or `null` if it has no owner.
	 *
	 * The document root itself returns `null`.
	 *
	 * @public
	 * @since 11.23.0
	 */
	public get ownerDocument(): HtmlElement | null {
		return this._ownerDocument;
	}

	/**
	 * Parsed declarations from the inline `style` attribute.
	 *
	 * Property names are lowercased (except custom properties), comments are
	 * removed and values have surrounding CSS whitespace trimmed and
	 * `!important` stripped. Values are otherwise returned as written.
	 * Dynamic values yield an empty object.
	 */
	public get style(): CSSStyleDeclaration {
		const attr = this.getAttribute("style");
		return parseCssDeclaration(attr?.value);
	}

	/**
	 * Returns the first child element or null if there are no child elements.
	 */
	public get firstElementChild(): HtmlElement | null {
		const children = this.childElements;
		return children.length > 0 ? children[0] : null;
	}

	/**
	 * Returns the last child element or null if there are no child elements.
	 */
	public get lastElementChild(): HtmlElement | null {
		const children = this.childElements;
		return children.length > 0
			? /* eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- it is checked right before this */
				children.at(-1)!
			: null;
	}

	public get siblings(): HtmlElement[] {
		return this.parent ? this.parent.childElements : [this];
	}

	public get previousSibling(): HtmlElement | null {
		const i = this.siblings.findIndex((node) => node.unique === this.unique);
		return i >= 1 ? this.siblings[i - 1] : null;
	}

	public get nextSibling(): HtmlElement | null {
		const i = this.siblings.findIndex((node) => node.unique === this.unique);
		return i <= this.siblings.length - 2 ? this.siblings[i + 1] : null;
	}

	public getElementsByTagName(tagName: string): HtmlElement[] {
		const matches: HtmlElement[] = [];
		this.collectByTagName(tagName, matches);
		return matches;
	}

	private collectByTagName(tagName: string, matches: HtmlElement[]): void {
		for (const node of this.childElements) {
			if (node.is(tagName)) {
				matches.push(node);
			}
			node.collectByTagName(tagName, matches);
		}
	}

	/**
	 * Get all elements in the owner document with an `id` attribute matching
	 * given value, in document order.
	 *
	 * Returns `null` if the lookup table is not available (i.e. before
	 * `dom:ready` or when the element is not attached to a document).
	 *
	 * The lookup table is built once, on first use, and is never invalidated:
	 * the DOM must not be mutated after `dom:ready` (the same assumption the
	 * rest of the node cache makes). The returned array is shared with the
	 * cache and must not be modified.
	 *
	 * @internal
	 */
	public _getElementsById(id: string): readonly HtmlElement[] | null {
		const document = this.isRootElement() ? this : this.ownerDocument;
		if (!document?.cacheEnabled) {
			return null;
		}
		const table =
			document.cacheGet(ID_TABLE) ?? document.cacheSet(ID_TABLE, buildIdTable(document));
		return table.get(id) ?? [];
	}

	public querySelector(selector: string): HtmlElement | null {
		const it = this.querySelectorImpl(selector);
		const next = it.next();
		if (next.done) {
			return null;
		}
		return next.value;
	}

	public querySelectorAll(selector: string): HtmlElement[] {
		const it = this.querySelectorImpl(selector);
		const unique = new Set(it);
		return Array.from(unique);
	}

	private *querySelectorImpl(selectorList: string): IterableIterator<HtmlElement> {
		if (!selectorList) {
			return;
		}
		for (const selectorString of selectorList.split(/(?<!\\),\s*/)) {
			const selector = parseSelector(selectorString);
			yield* selector.match(this);
		}
	}

	/**
	 * Evaluates callbackk on all descendants, returning true if any are true.
	 *
	 * @internal
	 */
	public someChildren(callback: (node: HtmlElement) => boolean): boolean {
		return this.childElements.some(visit);

		function visit(node: HtmlElement): boolean {
			if (callback(node)) {
				return true;
			}
			return node.childElements.some(visit);
		}
	}

	/**
	 * Evaluates callbackk on all descendants, returning true if all are true.
	 *
	 * @internal
	 */
	public everyChildren(callback: (node: HtmlElement) => boolean): boolean {
		return this.childElements.every(visit);

		function visit(node: HtmlElement): boolean {
			if (!callback(node)) {
				return false;
			}
			return node.childElements.every(visit);
		}
	}

	/**
	 * Visit all nodes from this node and down. Breadth first.
	 *
	 * The first node for which the callback evaluates to true is returned.
	 *
	 * @internal
	 */
	public find(callback: (node: HtmlElement) => boolean): HtmlElement | null {
		function visit(node: HtmlElement): HtmlElement | null {
			if (callback(node)) {
				return node;
			}
			for (const child of node.childElements) {
				const match = child.find(callback);
				if (match) {
					return match;
				}
			}
			return null;
		}

		return visit(this);
	}

	public override append(node: DOMNode): void {
		super.append(node);
		this.cacheRemove(CHILD_ELEMENTS);
	}

	public override insertBefore(node: DOMNode, reference: DOMNode | null): void {
		super.insertBefore(node, reference);
		this.cacheRemove(CHILD_ELEMENTS);
	}

	public override removeChild<T extends DOMNode>(node: T): T {
		return super.removeChild(node);
	}

	/**
	 * @internal
	 */
	public override _setParent(node: DOMNode | null): DOMNode | null {
		const oldParent = this._parent;
		if (node instanceof HtmlElement) {
			const ownerDocument = node.isRootElement() ? node : node.ownerDocument;
			this.setOwnerDocument(ownerDocument);
		}
		this._parent = node instanceof HtmlElement ? node : null;
		oldParent?.cacheRemove(CHILD_ELEMENTS);
		return oldParent;
	}

	private setOwnerDocument(ownerDocument: HtmlElement | null): void {
		if (this._ownerDocument && this._ownerDocument !== ownerDocument) {
			throw new Error("DOMException: cannot reassign ownerDocument");
		}
		if (!ownerDocument || this._ownerDocument === ownerDocument) {
			return;
		}
		this.assignOwnerDocument(ownerDocument);
	}

	private assignOwnerDocument(ownerDocument: HtmlElement): void {
		this._ownerDocument ??= ownerDocument;
		for (const child of this.childElements) {
			child.assignOwnerDocument(ownerDocument);
		}
	}
}

/* indexes every `id` attribute (including duplicates and dynamic values) so it is a superset for both `#id` and `[id=".."]` */
function buildIdTable(document: HtmlElement): Map<string, readonly HtmlElement[]> {
	const table = new Map<string, HtmlElement[]>();
	/* eslint-disable-next-line unicorn/prefer-query-selector -- this is used by the implementation of querySelector() */
	for (const element of document.getElementsByTagName("*")) {
		for (const attr of element.getAttribute("id", true)) {
			if (attr.value === null) {
				continue;
			}
			const key = attr.value.toString();
			const list = table.get(key);
			if (!list) {
				table.set(key, [element]);
			} else if (list.at(-1) !== element) {
				list.push(element);
			}
		}
	}
	return table;
}

function isClosed(endToken: TagCloseToken, meta: MetaElement | null): NodeClosed {
	let closed: NodeClosed = Node.CLOSED_OPEN;

	if (meta?.void) {
		closed = Node.CLOSED_VOID_OMITTED;
	}

	if (endToken.data[0] === "/>") {
		closed = Node.CLOSED_VOID_SELF_CLOSED;
	}

	return closed;
}
