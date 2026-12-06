import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { type Location } from "../../location";
import { HtmlElement } from "../htmlelement";
import { firstChild } from "./first-child";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if element is first child", () => {
	expect.assertions(2);
	const parent = HtmlElement.createElement("parent", location, { aria });
	const a = HtmlElement.createElement("a", location, { parent, aria });
	const b = HtmlElement.createElement("b", location, { parent, aria });
	expect(firstChild(a)).toBeTruthy();
	expect(firstChild(b)).toBeFalsy();
});
