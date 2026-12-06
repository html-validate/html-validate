import { getAriaData } from "@html-validate/w3c-data/aria";
import { describe, expect, it } from "@jest/globals";
import { type Location } from "../location";
import { DynamicValue } from "./dynamic-value";
import { HtmlElement } from "./htmlelement";
import { Node } from "./nodetype";
import { TextNode, isTextNode } from "./text";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

describe("TextNode", () => {
	it("should be a text node", () => {
		expect.assertions(3);
		const node = new TextNode("lorem ipsum", location);
		expect(node.nodeType).toEqual(Node.TEXT_NODE);
		expect(node.nodeName).toBe("#text");
		expect(node.isRootElement()).toBeFalsy();
	});

	it("textContent should return text", () => {
		expect.assertions(1);
		const node = new TextNode("lorem ipsum", location);
		expect(node.textContent).toBe("lorem ipsum");
	});

	it("textContent should return expression from dynamic values", () => {
		expect.assertions(1);
		const node = new TextNode(new DynamicValue("{{ foo }}"), location);
		expect(node.textContent).toBe("{{ foo }}");
	});

	it("isStatic should return true for static text", () => {
		expect.assertions(2);
		const a = new TextNode("lorem ipsum", location);
		const b = new TextNode(new DynamicValue("{{ foo }}"), location);
		expect(a.isStatic).toBeTruthy();
		expect(b.isStatic).toBeFalsy();
	});

	it("isDynamic should return true for static text", () => {
		expect.assertions(2);
		const a = new TextNode("lorem ipsum", location);
		const b = new TextNode(new DynamicValue("{{ foo }}"), location);
		expect(a.isDynamic).toBeFalsy();
		expect(b.isDynamic).toBeTruthy();
	});
});

describe("isTextNode()", () => {
	it("should return true if node is a text node", () => {
		expect.assertions(1);
		const node = new TextNode("foobar", location);
		expect(isTextNode(node)).toBeTruthy();
	});

	it("should return false for other nodes", () => {
		expect.assertions(2);
		const element = HtmlElement.createElement("div", location, { aria });
		const document = HtmlElement.rootNode(location, aria);
		expect(isTextNode(element)).toBeFalsy();
		expect(isTextNode(document)).toBeFalsy();
	});

	it("should handle null", () => {
		expect.assertions(1);
		expect(isTextNode(null)).toBeFalsy();
	});

	it("should handle undefined", () => {
		expect.assertions(1);
		expect(isTextNode(undefined)).toBeFalsy();
	});
});
