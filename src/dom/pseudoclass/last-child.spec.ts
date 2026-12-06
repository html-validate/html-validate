import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { type Location } from "../../location";
import { HtmlElement } from "../htmlelement";
import { lastChild } from "./last-child";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if element is last child", () => {
	expect.assertions(2);
	const parent = HtmlElement.createElement("parent", location, { aria });
	const a = HtmlElement.createElement("a", location, { parent, aria });
	const b = HtmlElement.createElement("b", location, { parent, aria });
	expect(lastChild(a)).toBeFalsy();
	expect(lastChild(b)).toBeTruthy();
});
