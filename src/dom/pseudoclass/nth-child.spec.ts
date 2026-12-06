import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { type Location } from "../../location";
import { HtmlElement } from "../htmlelement";
import { nthChild } from "./nth-child";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if :nth-child matches", () => {
	expect.assertions(2);
	const parent = HtmlElement.createElement("parent", location, { aria });
	const el = HtmlElement.createElement("a", location, { parent, aria });
	expect(nthChild(el, "1")).toBeTruthy();
	expect(nthChild(el, "2")).toBeFalsy();
});

it("should not count text nodes", () => {
	expect.assertions(2);
	const parent = HtmlElement.createElement("parent", location, { aria });
	const a = HtmlElement.createElement("a", location, { parent, aria });
	parent.appendText("text", location);
	const b = HtmlElement.createElement("b", location, { parent, aria });
	expect(nthChild(a, "1")).toBeTruthy();
	expect(nthChild(b, "2")).toBeTruthy();
});

it("should handle missing parent", () => {
	expect.assertions(1);
	const el = HtmlElement.createElement("a", location, { aria });
	expect(nthChild(el, "1")).toBeFalsy();
});

it("should throw error when argument is missing", () => {
	expect.assertions(1);
	const el = HtmlElement.createElement("a", location, { aria });
	expect(() => nthChild(el)).toThrow("Missing argument to nth-child");
});
