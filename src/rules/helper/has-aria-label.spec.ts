import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { DynamicValue, HtmlElement } from "../../dom";
import { type Location } from "../../location";
import { hasAriaLabel } from "./has-aria-label";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if element has aria-label with text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("aria-label", "foobar", location, location, location);
	expect(hasAriaLabel(node)).toBeTruthy();
});

it("should return true if element has dynamic aria-label", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("aria-label", new DynamicValue("expr"), location, location, location);
	expect(hasAriaLabel(node)).toBeTruthy();
});

it("should return false if element does not have aria-label", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	expect(hasAriaLabel(node)).toBeFalsy();
});

it("should return false if element has empty aria-label text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("aria-label", "", location, location, location);
	expect(hasAriaLabel(node)).toBeFalsy();
});

it("should return false if element has boolean aria-label attribute", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("aria-label", null, location, location, location);
	expect(hasAriaLabel(node)).toBeFalsy();
});
