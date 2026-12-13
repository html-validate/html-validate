import { getAriaData } from "@html-validate/w3c-data/aria";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import { Config } from "../../config";
import { type Location } from "../../location";
import { Parser } from "../../parser";
import { reset as resetDOMCounter } from "../domnode";
import { DynamicValue } from "../dynamic-value";
import { HtmlElement } from "../htmlelement";
import { type NodeType } from "../nodetype";
import { ComplexSelector } from "./complex-selector";
import { generateIdSelector } from "./generate-id-selector";

interface StrippedHtmlElement {
	id: string | null;
	class: string | null;
	nodeName: string;
	nodeType: NodeType;
	tagName: string;
	unique: number;
	testId: string | null;
}

function stripHtmlElement(node: HtmlElement): StrippedHtmlElement {
	return {
		id: node.id,
		class: node.hasAttribute("class") ? node.classList.join(" ") : null,
		nodeName: node.nodeName,
		nodeType: node.nodeType,
		tagName: node.tagName,
		unique: node.unique,
		testId: node.getAttributeValue("test-id"),
	};
}

function fetch(it: IterableIterator<HtmlElement>): StrippedHtmlElement[] {
	return Array.from(it, stripHtmlElement);
}

describe("Selector", () => {
	let doc: HtmlElement;

	beforeEach(async () => {
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		doc = parser.parseHtml(`
			<foo id="barney" test-id="foo-1">first foo</foo>
			<foo CLASS="fred" test-id="foo-2">second foo</foo>
			<bar test-id="bar-1">

				<!-- not valid but verify selectors can handle it -->
				<baz class="a" class="fred" class="b" test-id="baz-1">
					<foo test-id="foo-3">third foo</foo>
				</baz>

				<foo wilma="flintstone" lorem-123-ipsum="dolor-sit-amet" test-id="foo-4">forth foo</foo>
				<spam wilma="rubble" boolean test-id="spam-1"></spam>
				<baz test-id="baz-2"></baz>
			</bar>
		`);
	});

	afterEach(() => {
		resetDOMCounter();
	});

	it("should match tagName (foo)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("foo");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-1" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-2" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-3" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match descendant (bar foo)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("bar foo");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-3" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match child (bar > foo)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("bar > foo");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match adjacent sibling (baz + foo)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("baz + foo");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match general sibling (foo ~ baz)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("foo ~ baz");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "baz", testId: "baz-2" }),
		]);
	});

	it("should match class (.fred)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString(".fred");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-2" }),
			expect.objectContaining({ tagName: "baz", testId: "baz-1" }),
		]);
	});

	it("should match id (#barney)", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("#barney");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-1" }),
		]);
	});

	it("should match id with escaped colon", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo:"></div>`);
		const selector = ComplexSelector.fromString("#foo\\:");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with escaped space", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo "></div>`);
		const selector = ComplexSelector.fromString("#foo\\ ");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with escaped tab", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo\t"></div>`);
		const selector = ComplexSelector.fromString("#foo\\9 ");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with escaped newline (\\n)", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo\n"></div>`);
		const selector = ComplexSelector.fromString("#foo\\a ");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with escaped newline (\\r)", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo\r"></div>`);
		const selector = ComplexSelector.fromString("#foo\\d ");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with escaped bracket", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo[bar]"></div>`);
		const selector = ComplexSelector.fromString("#foo\\[bar\\]");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with leading number", async () => {
		expect.assertions(2);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="1foo"></div>`);
		const text = generateIdSelector("1foo");
		const selector = ComplexSelector.fromString(text);
		expect(text).toBe('[id="1foo"]');
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with comma", async () => {
		expect.assertions(2);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="foo,bar"></div>`);
		const text = generateIdSelector("foo,bar");
		const selector = ComplexSelector.fromString(text);
		expect(text).toBe("#foo\\,bar");
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match id with leading number and comma", async () => {
		expect.assertions(2);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<div id="1foo,bar"></div>`);
		const text = generateIdSelector("1foo,bar");
		const selector = ComplexSelector.fromString(text);
		expect(text).toBe('[id="1foo\\,bar"]');
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "div" })]);
	});

	it("should match attribute value containing combinator characters", async () => {
		expect.assertions(2);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<p title="a > b"></p><p title="a>b"></p>`);
		const titles = (selector: ComplexSelector): Array<string | null> =>
			Array.from(selector.match(document), (it) => it.getAttributeValue("title"));
		expect(titles(ComplexSelector.fromString('[title="a > b"]'))).toEqual(["a > b"]);
		expect(titles(ComplexSelector.fromString('[title="a>b"]'))).toEqual(["a>b"]);
	});

	it("should match attribute value containing whitespace", async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		const document = parser.parseHtml(`<p title="a b"></p>`);
		const selector = ComplexSelector.fromString('[title="a b"]');
		expect(fetch(selector.match(document))).toEqual([expect.objectContaining({ tagName: "p" })]);
	});

	it("should match child combinator with extra whitespace", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("bar \t  >\n  foo");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match having attribute ([wilma])", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("[wilma]");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
			expect.objectContaining({ tagName: "spam", testId: "spam-1" }),
		]);
	});

	it("should match having boolean attribute ([boolean])", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("[boolean]");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "spam", testId: "spam-1" }),
		]);
	});

	it("should match having attribute with dashes and numbers ([lorem-123-ipsum])", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("[lorem-123-ipsum]");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it('should match attribute value ([wilma="flintstone"])', () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString('[wilma="flintstone"]');
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it('should match nested : in string ([id=":r1:"])', async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		doc = parser.parseHtml(/* HTML */ ` <label id="#r1:"> lorem ipsum </label> `);
		const element = doc.querySelector("label")!;
		const id = element.id;
		const selector = ComplexSelector.fromString('[id="#r1:"]');
		expect(Array.from(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "label", id }),
		]);
	});

	it('should match empty attribute value ([foo=""])', async () => {
		expect.assertions(1);
		const resolvedConfig = await Config.empty().resolve();
		const parser = new Parser(resolvedConfig);
		doc = parser.parseHtml(/* HTML */ `
			<p id="a" foo=""></p>
			<p id="b" foo="x"></p>
			<p id="c"></p>
		`);
		const selector = ComplexSelector.fromString('[foo=""]');
		expect(Array.from(selector.match(doc))).toEqual([expect.objectContaining({ id: "a" })]);
	});

	it('should match attribute value with special characters ([lorem-123-ipsum="dolor-sit-amet"])', () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString('[lorem-123-ipsum="dolor-sit-amet"]');
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match attribute value on duplicated attributes", () => {
		expect.assertions(2);
		const selectorA = ComplexSelector.fromString('[class="a"]');
		const selectorB = ComplexSelector.fromString('[class="b"]');
		expect(fetch(selectorA.match(doc))).toEqual([
			expect.objectContaining({ tagName: "baz", testId: "baz-1" }),
		]);
		expect(fetch(selectorB.match(doc))).toEqual([
			expect.objectContaining({ tagName: "baz", testId: "baz-1" }),
		]);
	});

	it("should match multiple attributes ([wilma][lorem-123-ipsum])", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("[wilma][lorem-123-ipsum]");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should match pseudo-classes", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("foo:first-child");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-1" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-3" }),
		]);
	});

	it("should match pseudo-classes with arguments", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("foo:nth-child(1)");
		expect(fetch(selector.match(doc))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-1" }),
			expect.objectContaining({ tagName: "foo", testId: "foo-3" }),
		]);
	});

	it("should match with :scope", () => {
		expect.assertions(1);
		const element = doc.querySelector("bar")!;
		const selector = ComplexSelector.fromString(":scope > foo");
		expect(fetch(selector.match(element))).toEqual([
			expect.objectContaining({ tagName: "foo", testId: "foo-4" }),
		]);
	});

	it("should throw error for missing pseudo-class", () => {
		expect.assertions(1);
		expect(() => ComplexSelector.fromString("foo:")).toThrow(
			'Missing pseudo-class after colon in selector pattern "foo:"',
		);
	});

	it("should throw error for invalid pseudo-classes", () => {
		expect.assertions(1);
		const selector = ComplexSelector.fromString("foo:missing");
		expect(() => fetch(selector.match(doc))).toThrow('Pseudo-class "missing" is not implemented');
	});
});

/* eslint-disable unicorn/no-incorrect-query-selector -- querySelectorAll() is needed to test id collisions */
describe("Selector id lookup", () => {
	const location: Location = { filename: "inline", offset: 0, line: 1, column: 1, size: 1 };
	let parser: Parser;

	beforeEach(async () => {
		const resolvedConfig = await Config.empty().resolve();
		parser = new Parser(resolvedConfig);
	});

	afterEach(() => {
		resetDOMCounter();
	});

	function testIds(elements: HtmlElement[]): Array<string | null> {
		return elements.map((it) => it.getAttributeValue("test-id"));
	}

	it("should return all elements with colliding ids in document order", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ `
			<div id="foo" test-id="a">
				<p id="foo" test-id="b"></p>
			</div>
			<p id="foo" test-id="c"></p>
		`);
		expect(testIds(document.querySelectorAll("#foo"))).toEqual(["a", "b", "c"]);
		expect(document.querySelector("#foo")?.getAttributeValue("test-id")).toBe("a");
	});

	it("should handle [id] attribute selector", () => {
		expect.assertions(3);
		const document = parser.parseHtml(/* HTML */ `
			<p id="1foo" test-id="a"></p>
			<p id="1foobar" test-id="b"></p>
		`);
		const selector = generateIdSelector("1foo");
		expect(testIds(document.querySelectorAll('[id="1foo"]'))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll(selector))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll('[ID="1foo"]'))).toEqual(["a"]);
	});

	it("should verify remaining conditions in compound", () => {
		expect.assertions(3);
		const document = parser.parseHtml(/* HTML */ `
			<div id="foo" class="bar" test-id="a"></div>
			<p id="foo" test-id="b"></p>
		`);
		expect(testIds(document.querySelectorAll("div#foo.bar"))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll("p#foo"))).toEqual(["b"]);
		expect(testIds(document.querySelectorAll("span#foo"))).toEqual([]);
	});

	it("should handle child combinator", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ `
			<ul>
				<li id="foo" test-id="a"><span id="foo" test-id="b"></span></li>
			</ul>
		`);
		expect(testIds(document.querySelectorAll("ul > #foo"))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll("li > #foo"))).toEqual(["b"]);
	});

	it("should only match descendants when searching from element", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ `
			<p id="foo" test-id="a"></p>
			<div id="parent">
				<p id="foo" test-id="b"></p>
			</div>
			<p id="foo" test-id="c"></p>
		`);
		const parent = document.querySelector("#parent")!;
		expect(testIds(parent.querySelectorAll("#foo"))).toEqual(["b"]);
		expect(parent.querySelector("#parent")).toBeNull();
	});

	it("should handle ids not present in document", () => {
		expect.assertions(1);
		const document = parser.parseHtml(/* HTML */ ` <p id="foo"></p> `);
		expect(document.querySelector("#bar")).toBeNull();
	});

	it("should find elements before dom:ready", () => {
		expect.assertions(2);
		const found: Array<string | null> = [];
		const tables: Array<readonly HtmlElement[] | null> = [];
		parser.on("element:ready", (_, event) => {
			if (!event.target.is("div")) {
				return;
			}
			found.push(...testIds(event.target.querySelectorAll("#foo")));
			tables.push(event.target._getElementsById("foo"));
		});
		parser.parseHtml(/* HTML */ `
			<div>
				<p id="foo" test-id="a"></p>
			</div>
		`);
		expect(found).toEqual(["a"]);
		expect(tables).toEqual([null]);
	});

	it("should find elements with child combinator before dom:ready", () => {
		expect.assertions(1);
		const found: Array<string | null> = [];
		parser.on("element:ready", (_, event) => {
			if (!event.target.is("div")) {
				return;
			}
			found.push(...testIds(event.target.querySelectorAll("div > #foo")));
		});
		parser.parseHtml(/* HTML */ `
			<div>
				<div>
					<p id="foo" test-id="a"></p>
				</div>
			</div>
		`);
		expect(found).toEqual(["a"]);
	});

	it("should handle sibling combinators", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ `
			<p></p>
			<span id="foo" test-id="a"></span>
			<div><span id="foo" test-id="b"></span></div>
		`);
		expect(testIds(document.querySelectorAll("p + #foo"))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll("p ~ #foo"))).toEqual(["a"]);
	});

	it("should ignore id attribute without value", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ ` <p id test-id="a"></p> `);
		expect(testIds(document.querySelectorAll('[id=""]'))).toEqual([]);
		expect(document._getElementsById("")).toEqual([]);
	});

	it("should only index element once when id attribute is repeated", () => {
		expect.assertions(1);
		const document = parser.parseHtml(/* HTML */ ` <p id="foo" id="foo" test-id="a"></p> `);
		const elements = document._getElementsById("foo")!;
		expect(testIds(Array.from(elements))).toEqual(["a"]);
	});

	it("should handle element with multiple id attributes", () => {
		expect.assertions(3);
		const document = parser.parseHtml(/* HTML */ ` <p id="foo" id="bar" test-id="a"></p> `);
		expect(testIds(document.querySelectorAll("#foo"))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll("#bar"))).toEqual([]);
		expect(testIds(document.querySelectorAll('[id="bar"]'))).toEqual(["a"]);
	});

	it("should handle dynamic id", () => {
		expect.assertions(2);
		const document = parser.parseHtml(/* HTML */ ` <p test-id="a"></p> `);
		const p = document.querySelector("p")!;
		p.setAttribute("id", new DynamicValue("expr"), location, location, location);
		expect(testIds(document.querySelectorAll("#expr"))).toEqual(["a"]);
		expect(testIds(document.querySelectorAll('[id="expr"]'))).toEqual([]);
	});

	it("should fall back to traversal for detached elements", () => {
		expect.assertions(1);
		const aria = getAriaData("1.2");
		const parent = HtmlElement.createElement("div", location, { aria });
		const child = HtmlElement.createElement("p", location, { parent, aria });
		child.setAttribute("id", "foo", location, location, location);
		expect(parent.querySelector("#foo")).toBe(child);
	});
});
/* eslint-enable unicorn/no-incorrect-query-selector */
