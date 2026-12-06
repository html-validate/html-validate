import { getAriaData } from "@html-validate/w3c-data/aria";
import { beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { Config } from "../config";
import { type Source } from "../context";
import { type TagCloseToken, type TagOpenToken, type Token, TokenType } from "../lexer";
import { type Location } from "../location";
import { type MetaData, type MetaElement, MetaTable } from "../meta";
import { Parser } from "../parser";
import { processAttribute } from "../transform/mocks/attribute";
import { DynamicValue } from "./dynamic-value";
import { Attribute, HtmlElement, Node } from ".";

const aria = getAriaData("1.2");

interface LocationSpec {
	column: number;
	size: number;
}

function createLocation({ column, size }: LocationSpec): Location {
	return {
		filename: "filename",
		offset: column - 1,
		line: 1,
		column,
		size,
	};
}

describe("HtmlElement", () => {
	let document: HtmlElement;
	let parser: Parser;
	const location = createLocation({ column: 1, size: 4 });

	beforeAll(async () => {
		const resolvedConfig = await Config.empty().resolve();
		parser = new Parser(resolvedConfig);
	});

	beforeEach(() => {
		const markup = /* HTML */ `
			<div id="parent">
				<ul>
					<li class="foo" dynamic-class="expr">foo</li>
					<li class="bar baz" id="spam" title="ham">bar</li>
				</ul>
				<p class="bar">spam</p>
				<span class="baz">flux</span>
			</div>
		`;
		const source: Source = {
			data: markup,
			filename: "inline",
			line: 1,
			column: 1,
			offset: 0,
			hooks: {
				processAttribute,
			},
		};
		document = parser.parseHtml(source);
	});

	describe("fromTokens()", () => {
		function createTokens(
			tagName: string,
			open: boolean = true,
			selfClose: boolean = false,
		): [TagOpenToken, TagCloseToken] {
			const slash = open ? "" : "/";
			const startToken: Token = {
				type: TokenType.TAG_OPEN,
				data: [`<${slash}${tagName}`, slash, tagName],
				location,
			};
			const endToken: Token = {
				type: TokenType.TAG_CLOSE,
				data: [selfClose ? "/>" : ">"],
				location,
			};
			return [startToken, endToken];
		}

		it("should create HtmlElement from tokens", () => {
			expect.assertions(4);
			const [startToken, endToken] = createTokens("foo"); // <foo>
			const node = HtmlElement.fromTokens(startToken, endToken, null, null, { aria });
			expect(node.nodeName).toBe("foo");
			expect(node.tagName).toBe("foo");
			expect(node.location).toEqual({
				filename: "filename",
				offset: 1,
				line: 1,
				column: 2,
				size: 3,
			});
			expect(node.closed).toEqual(Node.CLOSED_OPEN);
		});

		it("should throw error if tagname is missing", () => {
			expect.assertions(1);
			const [startToken, endToken] = createTokens(""); // <foo>
			expect(() => {
				HtmlElement.fromTokens(startToken, endToken, null, null, { aria });
			}).toThrow("tagName cannot be empty");
		});

		it("should set parent for opening tag", () => {
			expect.assertions(2);
			const [startToken1, endToken1] = createTokens("foo", true); //  <foo>
			const [startToken2, endToken2] = createTokens("foo", false); // </foo>
			const parent = HtmlElement.createElement("parent", location, { aria });
			const open = HtmlElement.fromTokens(startToken1, endToken1, parent, null, { aria });
			const close = HtmlElement.fromTokens(startToken2, endToken2, parent, null, { aria });
			expect(open.parent).toBeDefined();
			expect(close.parent).toBeNull();
		});

		it("should set metadata", () => {
			expect.assertions(1);
			const [startToken, endToken] = createTokens("foo"); // <foo>
			const foo: MetaData = mockEntry();
			const table = new MetaTable();
			table.loadFromObject({ foo });
			const node = HtmlElement.fromTokens(startToken, endToken, null, table, { aria });
			expect(node.meta).toEqual(expect.objectContaining(foo));
		});

		it("should set closed for omitted end tag", () => {
			expect.assertions(1);
			const [startToken, endToken] = createTokens("foo"); // <foo>
			const foo: MetaData = mockEntry({ void: true });
			const table = new MetaTable();
			table.loadFromObject({ foo });
			const node = HtmlElement.fromTokens(startToken, endToken, null, table, { aria });
			expect(node.closed).toEqual(Node.CLOSED_VOID_OMITTED);
		});

		it("should set closed for self-closed end tag", () => {
			expect.assertions(1);
			const [startToken, endToken] = createTokens("foo", true, true); // <foo/>
			const node = HtmlElement.fromTokens(startToken, endToken, null, null, { aria });
			expect(node.closed).toEqual(Node.CLOSED_VOID_SELF_CLOSED);
		});

		it("should append namespace if given", () => {
			expect.assertions(3);
			const [startToken, endToken] = createTokens("title"); // <title>
			const title: MetaData = mockEntry();
			const svgTitle: MetaData = mockEntry();
			const table = new MetaTable();
			table.loadFromObject({ title, "svg:title": svgTitle });
			const node = HtmlElement.fromTokens(startToken, endToken, null, table, {
				aria,
				namespace: "svg",
			});
			expect(node.nodeName).toBe("svg:title");
			expect(node.tagName).toBe("svg:title");
			expect(node.meta).toEqual(
				expect.objectContaining({
					tagName: "svg:title",
				}),
			);
		});
	});

	describe("annotatedName", () => {
		it("should use annotation if set", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("my-element", location, { aria });
			node.setAnnotation("my annotation");
			expect(node.annotatedName).toBe("my annotation");
		});

		it("should default to <tagName>", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("my-element", location, { aria });
			expect(node.annotatedName).toBe("<my-element>");
		});
	});

	describe("ariaLabelledby", () => {
		it("should return list of id's", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			node.setAttribute("aria-labelledby", "foo bar baz", location, location, location);
			expect(node.ariaLabelledby).toEqual(["foo", "bar", "baz"]);
		});

		it("should trim whitespace", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			node.setAttribute("aria-labelledby", " foo bar ", location, location, location);
			expect(node.ariaLabelledby).toEqual(["foo", "bar"]);
		});

		it("should return dynamic attribute as is", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			const attr = new DynamicValue("expr");
			node.setAttribute("aria-labelledby", attr, location, location, location);
			expect(node.ariaLabelledby).toBe(attr);
		});

		it("should return null if attribute is unset", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			expect(node.ariaLabelledby).toBeNull();
		});

		it("should return null if attribute is empty", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			node.setAttribute("aria-labelledby", "", location, location, location);
			expect(node.ariaLabelledby).toBeNull();
		});

		it("should return null if attribute is whitespace only", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("div", location, { aria });
			node.setAttribute("aria-labelledby", " ", location, location, location);
			expect(node.ariaLabelledby).toBeNull();
		});
	});

	it("rootNode()", () => {
		expect.assertions(4);
		const node = HtmlElement.rootNode(location, aria);
		expect(node.isRootElement()).toBeTruthy();
		expect(node.nodeType).toEqual(Node.DOCUMENT_NODE);
		expect(node.nodeName).toBe("#document");
		expect(node.tagName).toBe("#document");
	});

	describe("ownerDocument", () => {
		it("should return the document root for parsed elements", () => {
			expect.assertions(3);
			const element = document.querySelector("li");
			expect(document.ownerDocument).toBeNull();
			expect(element).not.toBeNull();
			expect(element?.ownerDocument).toBe(document);
		});

		it("should return null for a detached element", () => {
			expect.assertions(1);
			const element = HtmlElement.createElement("div", location, { aria });
			expect(element.ownerDocument).toBeNull();
		});

		it("should stay unowned when attached to an ownerless parent", () => {
			expect.assertions(2);
			const parent = HtmlElement.createElement("div", location, { aria });
			const child = HtmlElement.createElement("span", location, { parent, aria });
			expect(child.parent).toBe(parent);
			expect(child.ownerDocument).toBeNull();
		});

		it("should assign ownership when an unowned subtree is attached", () => {
			expect.assertions(2);
			const root = HtmlElement.rootNode(location, aria);
			const parent = HtmlElement.createElement("div", location, { aria });
			const child = HtmlElement.createElement("span", location, { parent, aria });
			root.append(parent);
			expect(parent.ownerDocument).toBe(root);
			expect(child.ownerDocument).toBe(root);
		});

		it("should not reassign ownership to an already-owned descendant", () => {
			expect.assertions(3);
			const root = HtmlElement.rootNode(location, aria);
			const parent = HtmlElement.createElement("div", location, { parent: root, aria });
			const child = HtmlElement.createElement("span", location, { parent: root, aria });
			parent.append(child);
			expect(parent.ownerDocument).toBe(root);
			expect(child.ownerDocument).toBe(root);
			expect(child.parent).toBe(parent);
		});

		it("should throw when attaching an owned node to an ownerless parent", () => {
			expect.assertions(5);
			const ownerDocument = HtmlElement.rootNode(location, aria);
			const parent = HtmlElement.createElement("div", location, { aria });
			const child = HtmlElement.createElement("span", location, { parent: ownerDocument, aria });
			expect(() => {
				parent.append(child);
			}).toThrow("DOMException: cannot reassign ownerDocument");
			expect(parent.childNodes).toHaveLength(0);
			expect(child.parent).toBe(ownerDocument);
			expect(ownerDocument.firstChild).toBe(child);
			expect(child.ownerDocument).toBe(ownerDocument);
		});

		it("should throw when appending an owned node into another document", () => {
			expect.assertions(5);
			const ownerDocument = HtmlElement.rootNode(location, aria);
			const destination = HtmlElement.rootNode(location, aria);
			const element = HtmlElement.createElement("div", location, { parent: ownerDocument, aria });
			expect(() => {
				destination.append(element);
			}).toThrow("DOMException: cannot reassign ownerDocument");
			expect(destination.childNodes).toHaveLength(0);
			expect(element.parent).toBe(ownerDocument);
			expect(ownerDocument.firstChild).toBe(element);
			expect(element.ownerDocument).toBe(ownerDocument);
		});

		it("should throw before inserting an owned node into another document", () => {
			expect.assertions(5);
			const ownerDocument = HtmlElement.rootNode(location, aria);
			const destination = HtmlElement.rootNode(location, aria);
			const element = HtmlElement.createElement("div", location, { parent: ownerDocument, aria });
			expect(() => {
				destination.insertBefore(element, null);
			}).toThrow("DOMException: cannot reassign ownerDocument");
			expect(destination.childNodes).toHaveLength(0);
			expect(element.parent).toBe(ownerDocument);
			expect(ownerDocument.firstChild).toBe(element);
			expect(element.ownerDocument).toBe(ownerDocument);
		});
	});

	it("id property should return element id", () => {
		expect.assertions(1);
		const el = HtmlElement.createElement("foo", location, { aria });
		el.setAttribute("id", "bar", location, location, null);
		expect(el.id).toBe("bar");
	});

	it("id property should return null if no id attribute exists", () => {
		expect.assertions(1);
		const el = HtmlElement.createElement("foo", location, { aria });
		expect(el.id).toBeNull();
	});

	describe("{first,last}ChildElement", () => {
		let root: HtmlElement;
		let a: HtmlElement;
		let b: HtmlElement;
		let c: HtmlElement;

		beforeAll(() => {
			root = HtmlElement.createElement("root", location, { aria });
			a = HtmlElement.createElement("a", location, { parent: root, aria });
			b = HtmlElement.createElement("b", location, { parent: root, aria });
			c = HtmlElement.createElement("c", location, { parent: root, aria });
		});

		it("firstElementChild should return first child element", () => {
			expect.assertions(1);
			expect(root.firstElementChild).toEqual(a);
		});

		it("firstElementChild should return null if there are no child elements", () => {
			expect.assertions(1);
			expect(b.firstElementChild).toBeNull();
		});

		it("lastElementChild should return last child element", () => {
			expect.assertions(1);
			expect(root.lastElementChild).toEqual(c);
		});

		it("lastElementChild should return null if there are no child elements", () => {
			expect.assertions(1);
			expect(b.lastElementChild).toBeNull();
		});
	});

	it("previousSibling should return node before this node", () => {
		expect.assertions(3);
		const root = HtmlElement.createElement("root", location, { aria });
		const a = HtmlElement.createElement("a", location, { parent: root, aria });
		const b = HtmlElement.createElement("b", location, { parent: root, aria });
		const c = HtmlElement.createElement("c", location, { parent: root, aria });
		expect(c.previousSibling).toEqual(b);
		expect(b.previousSibling).toEqual(a);
		expect(a.previousSibling).toBeNull();
	});

	it("nextSibling should return node after this node", () => {
		expect.assertions(3);
		const root = HtmlElement.createElement("root", location, { aria });
		const a = HtmlElement.createElement("a", location, { parent: root, aria });
		const b = HtmlElement.createElement("b", location, { parent: root, aria });
		const c = HtmlElement.createElement("c", location, { parent: root, aria });
		expect(a.nextSibling).toEqual(b);
		expect(b.nextSibling).toEqual(c);
		expect(c.nextSibling).toBeNull();
	});

	describe("siblings", () => {
		it("should return list of siblings", () => {
			expect.assertions(1);
			expect.assertions(3);
			const root = HtmlElement.createElement("root", location, { aria });
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: root, aria });
			expect(a.siblings).toEqual([a, b, c]);
			expect(b.siblings).toEqual([a, b, c]);
			expect(c.siblings).toEqual([a, b, c]);
		});

		it("should handle detached elements", () => {
			expect.assertions(1);
			const element = HtmlElement.createElement("span", location, { aria });
			expect(element.siblings).toEqual([element]);
		});
	});

	describe("attributes getter", () => {
		it("should return list of all attributes", () => {
			expect.assertions(2);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("foo", "a", location, location, location);
			node.setAttribute("bar", "b", location, location, location);
			expect(node.attributes).toEqual([expect.any(Attribute), expect.any(Attribute)]);
			expect(node.attributes).toEqual([
				expect.objectContaining({ key: "foo", value: "a" }),
				expect.objectContaining({ key: "bar", value: "b" }),
			]);
		});

		it("should handle duplicated or aliased attributes", () => {
			expect.assertions(2);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("foo", "a", location, location, location);
			node.setAttribute("foo", "b", location, location, location);
			expect(node.attributes).toEqual([expect.any(Attribute), expect.any(Attribute)]);
			expect(node.attributes).toEqual([
				expect.objectContaining({ key: "foo", value: "a" }),
				expect.objectContaining({ key: "foo", value: "b" }),
			]);
		});
	});

	it("hasAttribute()", () => {
		expect.assertions(2);
		const node = HtmlElement.createElement("foo", location, { aria });
		node.setAttribute("foo", "", location, location, null);
		expect(node.hasAttribute("foo")).toBeTruthy();
		expect(node.hasAttribute("bar")).toBeFalsy();
	});

	describe("getAttribute()", () => {
		it("should get attribute", () => {
			expect.assertions(3);
			const node = HtmlElement.createElement("foo", location, { aria });
			const keyLocation = createLocation({ column: 1, size: 3 });
			const valueLocation = createLocation({ column: 5, size: 5 });
			node.setAttribute("foo", "value", location, keyLocation, valueLocation);
			expect(node.getAttribute("foo")).toBeInstanceOf(Attribute);
			expect(node.getAttribute("foo")).toEqual({
				key: "foo",
				value: "value",
				location,
				keyLocation,
				valueLocation,
			});
			expect(node.getAttribute("bar")).toBeNull();
		});

		it("should return first instance if attribute is duplicated", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const keyLocation = createLocation({ column: 1, size: 3 });
			const valueLocation = createLocation({ column: 5, size: 5 });
			node.setAttribute("foo", "a", location, keyLocation, valueLocation);
			node.setAttribute("foo", "b", location, keyLocation, valueLocation);
			expect(node.getAttribute("foo")).toEqual(
				expect.objectContaining({
					key: "foo",
					value: "a",
				}),
			);
		});

		it("should get duplicated attributes if requested", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const keyLocation = createLocation({ column: 1, size: 3 });
			const valueLocation = createLocation({ column: 5, size: 5 });
			node.setAttribute("foo", "a", location, keyLocation, valueLocation);
			node.setAttribute("foo", "b", location, keyLocation, valueLocation);
			expect(node.getAttribute("foo", true)).toEqual([
				expect.objectContaining({
					key: "foo",
					value: "a",
				}),
				expect.objectContaining({
					key: "foo",
					value: "b",
				}),
			]);
		});

		it("should ignore case", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const keyLocation = createLocation({ column: 1, size: 3 });
			const valueLocation = createLocation({ column: 5, size: 5 });
			node.setAttribute("foo", "bar", location, keyLocation, valueLocation);
			expect(node.getAttribute("FOO")).toEqual(
				expect.objectContaining({
					key: "foo",
					value: "bar",
				}),
			);
		});
	});

	describe("getAttributeValue", () => {
		it("should get attribute value", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("bar", "value", location, location, null);
			expect(node.getAttributeValue("bar")).toBe("value");
		});

		it("should get attribute expression for dynamic values", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const dynamic = new DynamicValue("{{ interpolated }}");
			node.setAttribute("bar", dynamic, location, location, null);
			expect(node.getAttributeValue("bar")).toBe("{{ interpolated }}");
		});

		it("should return null for missing attributes", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			expect(node.getAttributeValue("bar")).toBeNull();
		});

		it("should return null for boolean attributes", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("bar", null, location, location, null);
			expect(node.getAttributeValue("bar")).toBeNull();
		});
	});

	describe("classList", () => {
		it("should return list of classes", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("class", "foo bar baz", location, location, null);
			expect(Array.from(node.classList)).toEqual(["foo", "bar", "baz"]);
		});

		it("should return empty list when class is missing", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			expect(Array.from(node.classList)).toEqual([]);
		});

		it("should handle duplicate (or aliased) class attribute", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("class", "foo", location, location, null);
			node.setAttribute("class", "bar", location, location, null);
			expect(Array.from(node.classList)).toEqual(["foo", "bar"]);
		});

		it("should ignore dynamic values", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.setAttribute("class", new DynamicValue("dynamic"), location, location, null);
			expect(Array.from(node.classList)).toEqual([]);
		});
	});

	describe("appendText()", () => {
		it("should add text to element", () => {
			expect.assertions(2);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.appendText("foo", location);
			node.appendText("bar", location);
			expect(node.childNodes).toHaveLength(2);
			expect(node.textContent).toBe("foobar");
		});

		it("should handle dynamic text", () => {
			expect.assertions(2);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.appendText({ dynamic: "expr" }, location);
			expect(node.childNodes).toHaveLength(1);
			expect(node.textContent).toBe("expr");
		});

		it("should handle DynamicValue (deprecated)", () => {
			expect.assertions(2);
			const node = HtmlElement.createElement("foo", location, { aria });
			/* eslint-disable-next-line @typescript-eslint/no-deprecated -- need to ensure deprecated function still works as intended */
			node.appendText(new DynamicValue("expr"), location);
			expect(node.childNodes).toHaveLength(1);
			expect(node.textContent).toBe("expr");
		});
	});

	describe("should calculate depth", () => {
		it("for nodes without parent", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			expect(node.depth).toBe(0);
		});

		it("for nodes in a tree", () => {
			expect.assertions(4);
			expect(document.querySelector("#parent")!.depth).toBe(0);
			expect(document.querySelector("ul")!.depth).toBe(1);
			expect(document.querySelector("li.foo")!.depth).toBe(2);
			expect(document.querySelector("li.bar")!.depth).toBe(2);
		});
	});

	describe("closest()", () => {
		let node: HtmlElement;

		beforeAll(async () => {
			const resolvedConfig = await Config.empty().resolve();
			const parser = new Parser(resolvedConfig);
			document = parser.parseHtml(`
				<div id="1" class="x">
					<div id="2" class="x">
						<p id="3" class="x"></p>
					</div>
				</div>`);
			node = document.querySelector("p")!;
		});

		it("should return first parent matching the selector", () => {
			expect.assertions(1);
			expect(node.closest("div")?.id).toBe("2");
		});

		it("should return itself if matching the selector", () => {
			expect.assertions(1);
			expect(node.closest(".x")?.id).toBe("3");
		});

		it("should return null if no element matches the selector", () => {
			expect.assertions(1);
			expect(node.closest(".y")).toBeNull();
		});

		it("should match the adapter against selectors", () => {
			expect.assertions(4);
			expect(node._adapter.matches("div > p")).toBe(true);
			expect(node._adapter.matches("div > div > p")).toBe(true);
			expect(node._adapter.matches("span, p.x")).toBe(true);
			expect(node._adapter.matches("span, div > span")).toBe(false);
		});
	});

	describe("generateSelector()", () => {
		let parser: Parser;

		beforeAll(async () => {
			const resolvedConfig = await Config.empty().resolve();
			parser = new Parser(resolvedConfig);
		});

		it("should generate a unique selector", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<i>a</i>
					<p>b</p>
					<i>c</i>
					<p>d</p>
				</div>
			`);
			const el = document.querySelector("div")!.childElements[3];
			expect(el.generateSelector()).toBe("div > p:nth-child(4)");
		});

		it("should use id if a unique id is present", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("#foo > p");
		});

		it("should not use id if id is not unique", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo">
						<p></p>
					</div>
					<div id="foo"></div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("div > div:nth-child(1) > p");
		});

		it("should handle colon in id", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo:">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("#foo\\: > p");
		});

		it("should handle space in id", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo ">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("#foo\\  > p");
		});

		it("should handle bracket in id", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo[bar]">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("#foo\\[bar\\] > p");
		});

		it("should handle leading digits in id by replacing with [id=...]", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="123">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe('[id="123"] > p');
		});

		it("should escape special characters", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`
				<div>
					<div id="foo+b[a]r/baz">
						<p></p>
					</div>
				</div>
			`);
			const el = document.querySelector("p")!;
			expect(el.generateSelector()).toBe("#foo\\+b\\[a\\]r\\/baz > p");
		});

		it("should normalize tagnames", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`<dIV></DIv>`);
			const el = document.querySelector("div")!;
			expect(el.generateSelector()).toBe("div");
		});

		it("root element should not receive selector", () => {
			expect.assertions(1);
			const el = HtmlElement.rootNode(location, aria);
			expect(el.generateSelector()).toBeNull();
		});
	});

	describe("is()", () => {
		it("should match tagname", () => {
			expect.assertions(2);
			const el = HtmlElement.createElement("foo", location, { aria });
			expect(el.is("foo")).toBeTruthy();
			expect(el.is("bar")).toBeFalsy();
		});

		it("should match case-insensitive", () => {
			expect.assertions(4);
			const a = HtmlElement.createElement("foo", location, { aria });
			const b = HtmlElement.createElement("BAR", location, { aria });
			expect(a.is("foo")).toBeTruthy();
			expect(a.is("FOO")).toBeTruthy();
			expect(b.is("bar")).toBeTruthy();
			expect(b.is("BAR")).toBeTruthy();
		});

		it("should match any tag when using asterisk", () => {
			expect.assertions(1);
			const el = HtmlElement.createElement("foo", location, { aria });
			expect(el.is("*")).toBeTruthy();
		});
	});

	describe("loadMeta()", () => {
		let node: HtmlElement;
		const original = {
			inherit: "foo",
			flow: true,
		} as MetaElement;

		beforeEach(() => {
			node = HtmlElement.createElement("my-element", location, { meta: original, aria });
		});

		it("should overwrite copyable properties", () => {
			expect.assertions(1);
			node.loadMeta({ flow: false } as MetaElement);
			expect(node.meta?.flow).toBe(false);
		});

		it("should not overwrite non-copyable properties", () => {
			expect.assertions(1);
			node.loadMeta({ inherit: "bar" } as MetaElement);
			expect(node.meta?.inherit).toBe("foo");
		});

		it("should remove missing properties", () => {
			expect.assertions(1);
			node.loadMeta({} as MetaElement);
			expect(node.meta?.flow).toBeUndefined();
		});

		it("should handle when original meta is null", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("my-element", location, { aria });
			node.loadMeta({ flow: false } as MetaElement);
			expect(node.meta?.flow).toBe(false);
		});
	});

	describe("getElementsByTagName()", () => {
		it("should find elements", () => {
			expect.assertions(3);
			/* eslint-disable-next-line unicorn/prefer-query-selector -- testcases to ensure getElementsByTagName() works correctly */
			const nodes = document.getElementsByTagName("li");
			expect(nodes).toHaveLength(2);
			expect(nodes[0].getAttributeValue("class")).toBe("foo");
			expect(nodes[1].getAttributeValue("class")).toBe("bar baz");
		});

		it("should support universal selector", () => {
			expect.assertions(2);
			/* eslint-disable-next-line unicorn/prefer-query-selector -- testcases to ensure getElementsByTagName() works correctly */
			const tagNames = document.getElementsByTagName("*").map((cur: HtmlElement) => cur.tagName);
			expect(tagNames).toHaveLength(6);
			expect(tagNames).toEqual(["div", "ul", "li", "li", "p", "span"]);
		});
	});

	describe("matches()", () => {
		it("should return true if element matches given selector", () => {
			expect.assertions(3);
			const node = document.querySelector("#spam")!;
			expect(node.matches("ul > li")).toBeTruthy();
			expect(node.matches("li.baz")).toBeTruthy();
			expect(node.matches("#parent li")).toBeTruthy();
		});

		it("should return false if element does not match given selector", () => {
			expect.assertions(3);
			const node = document.querySelector("#spam")!;
			expect(node.matches("div > li")).toBeFalsy();
			expect(node.matches("li.foo")).toBeFalsy();
			expect(node.matches("#ham li")).toBeFalsy();
		});
	});

	describe("role", () => {
		it("should return explicitly set role", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <div role="banner"></div> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("div")!;
			expect(element.role).toBe("banner");
		});

		it("should return implicit role", () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<ul>
					<li></li>
				</ul>
			`;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("li")!;
			expect(element.role).toBe("listitem");
		});

		it("should handle elements without metadata", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any></any> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("any")!;
			expect(element.role).toBeNull();
		});

		it("should cache result", () => {
			expect.assertions(4);
			const markup = /* HTML */ ` <img /> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("img")!;
			const spy = jest.spyOn(element, "getAttribute");
			expect(element.role).toBe("img");
			expect(spy).toHaveBeenCalled();
			spy.mockClear();
			expect(element.role).toBe("img");
			expect(spy).not.toHaveBeenCalled();
		});
	});

	describe("nominalRole", () => {
		function parse(markup: string): HtmlElement {
			const source: Source = {
				data: markup,
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				hooks: {
					processAttribute,
				},
			};
			const document = parser.parseHtml(source);
			return document.querySelector("#target")!;
		}

		it("should return explicit role", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" role="banner"></div> `);
			expect(element.nominalRole).toBe("banner");
		});

		it("should return implicit role", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ `
				<ul>
					<li id="target"></li>
				</ul>
			`);
			expect(element.nominalRole).toBe("listitem");
		});

		it("should use first defined role as fallback", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" role="foobar button link"></div> `);
			expect(element.nominalRole).toBe("button");
		});

		it("should ignore case of explicit role", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" role="BUTTON"></div> `);
			expect(element.nominalRole).toBe("button");
		});

		it("should skip abstract roles", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" role="widget button"></div> `);
			expect(element.nominalRole).toBe("button");
		});

		it("should fall back to implicit role for valueless role attribute", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <nav id="target" role></nav> `);
			expect(element.nominalRole).toBe("navigation");
		});

		it("should fall back to implicit role for empty role attribute", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ `
				<ul>
					<li id="target" role=" "></li>
				</ul>
			`);
			expect(element.nominalRole).toBe("listitem");
		});

		it("should return null when role attribute only contains unknown roles", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" role="foobar"></div> `);
			expect(element.nominalRole).toBeNull();
		});

		it("should return null when role attribute is dynamic", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <div id="target" dynamic-role="expr"></div> `);
			expect(element.nominalRole).toBeNull();
		});

		it("should return null for elements without metadata", () => {
			expect.assertions(1);
			const element = parse(/* HTML */ ` <any id="target"></any> `);
			expect(element.nominalRole).toBeNull();
		});

		it("should use configured ARIA version", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <div id="target" role="comment"></div> `;
			const config12 = await Config.fromObject([], { aria: "1.2" });
			const config13 = await Config.fromObject([], { aria: "1.3" });
			const aria12 = await config12.resolve();
			const aria13 = await config13.resolve();
			const element12 = new Parser(aria12).parseHtml(markup).querySelector("#target")!;
			const element13 = new Parser(aria13).parseHtml(markup).querySelector("#target")!;
			expect(element12.nominalRole).toBeNull();
			expect(element13.nominalRole).toBe("comment");
		});

		it("should cache result", () => {
			expect.assertions(4);
			const element = parse(/* HTML */ ` <div id="target" role="foobar button"></div> `);
			const spy = jest.spyOn(element, "hasAttribute");
			expect(element.nominalRole).toBe("button");
			expect(spy).toHaveBeenCalled();
			spy.mockClear();
			expect(element.nominalRole).toBe("button");
			expect(spy).not.toHaveBeenCalled();
		});

		it("should cache null result", () => {
			expect.assertions(4);
			const element = parse(/* HTML */ ` <div id="target" role="foobar"></div> `);
			const spy = jest.spyOn(element, "hasAttribute");
			expect(element.nominalRole).toBeNull();
			expect(spy).toHaveBeenCalled();
			spy.mockClear();
			expect(element.nominalRole).toBeNull();
			expect(spy).not.toHaveBeenCalled();
		});
	});

	describe("isLabelable", () => {
		it("should return true when metadata marks the element labelable", () => {
			expect.assertions(1);
			const element = HtmlElement.createElement("button", location, {
				meta: { labelable: true } as MetaElement,
				aria,
			});
			expect(element.isLabelable).toBe(true);
		});

		it("should evaluate labelable metadata callbacks", () => {
			expect.assertions(2);
			const element = HtmlElement.createElement("custom-element", location, {
				meta: {
					labelable(node) {
						return node.hasAttribute("data-labelable");
					},
				} as MetaElement,
				aria,
			});
			expect(element.isLabelable).toBe(false);
			element.setAttribute("data-labelable", null, location, location, null);
			expect(element.isLabelable).toBe(true);
		});

		it("should return false when metadata is missing", () => {
			expect.assertions(1);
			const element = HtmlElement.createElement("custom-element", location, { aria });
			expect(element.isLabelable).toBe(false);
		});
	});

	describe("tabIndex", () => {
		it("should return null if tabindex attribute is missing", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any></any> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("any")!;
			expect(element.tabIndex).toBeNull();
		});

		it("should return null if tabindex value is omitted", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any tabindex></any> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("any")!;
			expect(element.tabIndex).toBeNull();
		});

		it("should return null if tabindex value is empty string", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any tabindex=""></any> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("any")!;
			expect(element.tabIndex).toBeNull();
		});

		it("should return null if tabindex value is invalid string", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any tabindex="invalid"></any> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("any")!;
			expect(element.tabIndex).toBeNull();
		});

		it("should return 0 if tabindex is dynamic", () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <any dynamic-tabindex="foo"></any> `;
			const source: Source = {
				data: markup,
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				hooks: {
					processAttribute,
				},
			};
			const document = parser.parseHtml(source);
			const element = document.querySelector("any")!;
			expect(element.tabIndex).toBe(0);
		});

		it("should return parsed value", () => {
			expect.assertions(3);
			const markup = /* HTML */ `
				<any id="a" tabindex="-1"></any>
				<any id="b" tabindex="0"></any>
				<any id="c" tabindex="1"></any>
			`;
			const document = parser.parseHtml(markup);
			const a = document.querySelector("#a")!;
			const b = document.querySelector("#b")!;
			const c = document.querySelector("#c")!;
			expect(a.tabIndex).toBe(-1);
			expect(b.tabIndex).toBe(0);
			expect(c.tabIndex).toBe(1);
		});

		it("should cache result", () => {
			expect.assertions(4);
			const markup = /* HTML */ ` <div tabindex="0" /> `;
			const document = parser.parseHtml(markup);
			const element = document.querySelector("div")!;
			const spy = jest.spyOn(element, "getAttribute");
			expect(element.tabIndex).toBe(0);
			expect(spy).toHaveBeenCalled();
			spy.mockClear();
			expect(element.tabIndex).toBe(0);
			expect(spy).not.toHaveBeenCalled();
		});
	});

	describe("textType", () => {
		it("should return text by default", () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<div></div>

				<!-- prettier-ignore -->
				<DIV></DIV>
			`;
			const document = parser.parseHtml(markup);
			const [element1, element2] = document.querySelectorAll("div");
			expect(element1.textType).toBe("text");
			expect(element2.textType).toBe("text");
		});

		it("should return script for <script> element", () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<script></script>

				<!-- prettier-ignore -->
				<SCRIPT></SCRIPT>
			`;
			const document = parser.parseHtml(markup);
			const [element1, element2] = document.querySelectorAll("script");
			expect(element1.textType).toBe("script");
			expect(element2.textType).toBe("script");
		});

		it("should return css for <style> element", () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<style></style>

				<!-- prettier-ignore -->
				<STYLE></STYLE>
			`;
			const document = parser.parseHtml(markup);
			const [element1, element2] = document.querySelectorAll("style");
			expect(element1.textType).toBe("css");
			expect(element2.textType).toBe("css");
		});
	});

	describe("querySelector()", () => {
		it("should find element by tagname", () => {
			expect.assertions(2);
			const el = document.querySelector("ul")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("ul");
		});

		it("should find element by #id", () => {
			expect.assertions(3);
			const el = document.querySelector("#parent")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("div");
			expect(el.getAttributeValue("id")).toBe("parent");
		});

		it("should find element by .class", () => {
			expect.assertions(3);
			const el = document.querySelector(".foo")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("foo");
		});

		it("should find element by [attr]", () => {
			expect.assertions(3);
			const el = document.querySelector("[title]")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("bar baz");
		});

		it('should find element by [attr=".."]', () => {
			expect.assertions(3);
			const el = document.querySelector('[class="foo"]')!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("foo");
		});

		it("should find element with compound selector", () => {
			expect.assertions(3);
			const el = document.querySelector(".bar.baz#spam")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("bar baz");
		});

		it("should find element with descendant combinator", () => {
			expect.assertions(3);
			const el = document.querySelector("ul .bar")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("bar baz");
		});

		it("should find element with child combinator", () => {
			expect.assertions(3);
			const el = document.querySelector("div > .bar")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("p");
			expect(el.getAttributeValue("class")).toBe("bar");
		});

		it("should find element with multiple child combinators", () => {
			expect.assertions(3);
			const el = document.querySelector("#parent > ul > li")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("foo");
		});

		it("should find element with adjacent sibling combinator", () => {
			expect.assertions(3);
			const el = document.querySelector("li + li")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("li");
			expect(el.getAttributeValue("class")).toBe("bar baz");
		});

		it("should find element with general sibling combinator", () => {
			expect.assertions(3);
			const el = document.querySelector("ul ~ .baz")!;
			expect(el).toBeInstanceOf(HtmlElement);
			expect(el.tagName).toBe("span");
			expect(el.getAttributeValue("class")).toBe("baz");
		});

		it("should find element with :scope", async () => {
			expect.assertions(1);
			const markup = `
				<h1 id="first"></h1>
				<section>
					<div><h1 id="second"></h1></div>
					<h1 id="third"></h1>
					<div><h1 id="forth"></h1></div>
				</section>
				<h1 id="fifth"></h1>`;
			const resolvedConfig = await Config.empty().resolve();
			const parser = new Parser(resolvedConfig);
			const document = parser.parseHtml(markup);
			const section = document.querySelector("section")!;
			const el = section.querySelectorAll(":scope > h1");
			expect(el.map((it) => it.id)).toEqual(["third"]);
		});

		it("should handle escaped comma", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <div id="foo,bar"></div> `;
			const resolvedConfig = await Config.empty().resolve();
			const parser = new Parser(resolvedConfig);
			const document = parser.parseHtml(markup);
			const el = document.querySelector("#foo\\,bar");
			expect(el?.tagName).toBe("div");
			expect(el?.id).toBe("foo,bar");
		});

		it("should return null if nothing matches", () => {
			expect.assertions(1);
			const el = document.querySelector("foobar");
			expect(el).toBeNull();
		});

		it("should return null if selector is empty", () => {
			expect.assertions(1);
			const el = document.querySelector("");
			expect(el).toBeNull();
		});
	});

	describe("querySelectorAll()", () => {
		it("should find multiple elements", () => {
			expect.assertions(5);
			const el = document.querySelectorAll(".bar");
			expect(el).toHaveLength(2);
			expect(el[0]).toBeInstanceOf(HtmlElement);
			expect(el[1]).toBeInstanceOf(HtmlElement);
			expect(el[0].tagName).toBe("li");
			expect(el[1].tagName).toBe("p");
		});

		it("should handle multiple selectors", () => {
			expect.assertions(4);
			const el = document.querySelectorAll(".bar, li");
			el.sort(
				(a: HtmlElement, b: HtmlElement) => a.unique - b.unique,
			); /* selector may give results in any order */
			expect(el).toHaveLength(3);
			expect(el[0].tagName).toBe("li");
			expect(el[1].tagName).toBe("li");
			expect(el[2].tagName).toBe("p");
		});

		it("should handle escaped comma", async () => {
			expect.assertions(3);
			const markup = /* HTML */ ` <div id="foo,bar"></div> `;
			const resolvedConfig = await Config.empty().resolve();
			const parser = new Parser(resolvedConfig);
			const document = parser.parseHtml(markup);
			const el = document.querySelectorAll("#foo\\,bar");
			expect(el).toHaveLength(1);
			expect(el[0].tagName).toBe("div");
			expect(el[0].id).toBe("foo,bar");
		});

		it("should return [] when nothing matches", () => {
			expect.assertions(1);
			const el = document.querySelectorAll("missing");
			expect(el).toEqual([]);
		});

		it("should return [] if selector is empty", () => {
			expect.assertions(1);
			const el = document.querySelectorAll("");
			expect(el).toEqual([]);
		});
	});

	describe("someChildren()", () => {
		it("should return true if any child node evaluates to true", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			/* eslint-disable-next-line @typescript-eslint/no-unused-vars -- for consistency */
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			const result = root.someChildren((node: HtmlElement) => node.tagName === c.tagName);
			expect(result).toBeTruthy();
		});

		it("should return false if no child node evaluates to true", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			/* eslint-disable @typescript-eslint/no-unused-vars -- for consistency */
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			/* eslint-enable @typescript-eslint/no-unused-vars */
			const result = root.someChildren(() => false);
			expect(result).toBeFalsy();
		});

		it("should short-circuit when first node evalutes to true", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			/* eslint-disable-next-line @typescript-eslint/no-unused-vars -- for consistency */
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			const order: string[] = [];
			root.someChildren((node: HtmlElement) => {
				order.push(node.tagName);
				return node.tagName === a.tagName;
			});
			expect(order).toEqual([a.tagName]);
		});
	});

	describe("everyChildren()", () => {
		it("should return true if all nodes evaluates to true", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			/* eslint-disable @typescript-eslint/no-unused-vars -- for consistency */
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			/* eslint-enable @typescript-eslint/no-unused-vars */
			const result = root.everyChildren(() => true);
			expect(result).toBeTruthy();
		});

		it("should return false if any nodes evaluates to false", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			/* eslint-disable @typescript-eslint/no-unused-vars -- for consistency */
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			/* eslint-enable @typescript-eslint/no-unused-vars */
			const result = root.everyChildren((node: HtmlElement) => node.tagName !== b.tagName);
			expect(result).toBeFalsy();
		});
	});

	describe("find()", () => {
		it("should visit all nodes until callback evaluates to true", () => {
			expect.assertions(1);
			const root = HtmlElement.createElement("root", location, { aria });
			/* eslint-disable @typescript-eslint/no-unused-vars -- for consistency */
			const a = HtmlElement.createElement("a", location, { parent: root, aria });
			const b = HtmlElement.createElement("b", location, { parent: root, aria });
			const c = HtmlElement.createElement("c", location, { parent: b, aria });
			/* eslint-enable @typescript-eslint/no-unused-vars */
			const result = root.find((node: HtmlElement) => node.tagName === b.tagName);
			expect(result?.tagName).toBe(b.tagName);
		});
	});

	describe("createElement()", () => {
		it("should use given ARIA data", () => {
			expect.assertions(1);
			const aria13 = getAriaData("1.3");
			const node = HtmlElement.createElement("foo", location, { aria: aria13 });
			expect(getPrivateAriaData(node)).toBe(aria13);
		});

		it("should default to ARIA 1.2 when ARIA data is omitted (deprecated)", () => {
			expect.assertions(2);
			let node: HtmlElement | undefined;
			expect(() => {
				// eslint-disable-next-line @typescript-eslint/no-deprecated -- testing deprecated variant
				node = HtmlElement.createElement("foo", location);
			}).not.toThrow();
			expect(node && getPrivateAriaData(node)).toBe(getAriaData("1.2"));
		});
	});

	it("should not throw error if tagName is undefined", () => {
		expect.assertions(1);
		// @ts-expect-error not allowed by typing but runtime checks for this condition
		expect(() => HtmlElement.createElement(undefined, location, { aria })).not.toThrow();
	});

	it("should throw error if tagName is empty string", () => {
		expect.assertions(1);
		expect(() => HtmlElement.createElement("", location, { aria })).toThrow(
			`The tag name provided ("") is not a valid name`,
		);
	});

	it("should throw error if tagName is asterisk", () => {
		expect.assertions(1);
		expect(() => HtmlElement.createElement("*", location, { aria })).toThrow(
			`The tag name provided ("*") is not a valid name`,
		);
	});
});

function getPrivateAriaData(node: HtmlElement): unknown {
	// eslint-disable-next-line @typescript-eslint/dot-notation -- bracket notation is required to access private property
	return node["ariaData"];
}

function mockEntry(stub: Partial<MetaData> = {}): MetaData {
	return {
		metadata: false,
		flow: false,
		foreign: false,
		sectioning: false,
		heading: false,
		phrasing: false,
		embedded: false,
		interactive: false,
		deprecated: false,
		void: false,
		transparent: false,
		scriptSupporting: false,
		form: false,
		...stub,
	};
}
