import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { DynamicValue, HtmlElement } from "../../dom";
import { type Location } from "../../location";
import { hasAltText } from "./has-alt-text";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if image has alt text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("alt", "foobar", location, location, location);
	expect(hasAltText(node)).toBeTruthy();
});

it("should return true if image has dynamic alt text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("alt", new DynamicValue("expr"), location, location, location);
	expect(hasAltText(node)).toBeTruthy();
});

it("should return false if image is missing alt text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	expect(hasAltText(node)).toBeFalsy();
});

it("should return false if image has empty alt text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("alt", "", location, location, location);
	expect(hasAltText(node)).toBeFalsy();
});

it("should return false if image has boolean alt attribute", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("alt", null, location, location, location);
	expect(hasAltText(node)).toBeFalsy();
});

it("should return false if image has whitespace-only alt text", () => {
	expect.assertions(1);
	const node = HtmlElement.createElement("img", location, { aria });
	node.setAttribute("alt", " \t\n", location, location, location);
	expect(hasAltText(node)).toBeFalsy();
});
