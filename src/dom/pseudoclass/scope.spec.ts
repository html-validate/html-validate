import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { type Location } from "../../location";
import { HtmlElement } from "../htmlelement";
import { type SelectorContext } from "../selector";
import { scope } from "./scope";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

it("should return true if matching itself", () => {
	expect.assertions(2);
	const parent = HtmlElement.createElement("parent", location, { aria });
	const a = HtmlElement.createElement("a", location, { parent, aria });
	const b = HtmlElement.createElement("b", location, { parent, aria });
	const context: SelectorContext = {
		scope: a,
	};
	expect(scope.call(context, a)).toBeTruthy();
	expect(scope.call(context, b)).toBeFalsy();
});
