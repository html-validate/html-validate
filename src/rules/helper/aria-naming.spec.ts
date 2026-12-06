import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it, jest } from "@jest/globals";
import { DynamicValue, HtmlElement } from "../../dom";
import { type Location } from "../../location";
import { MetaTable } from "../../meta";
import { ariaNaming } from "./aria-naming";

const aria = getAriaData("1.2");

const mockLocation: Location = {
	filename: "mock-filename.html",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

const table = new MetaTable();
table.loadFromObject({
	allowed: {
		aria: {
			naming() {
				return "allowed";
			},
		},
	},
	prohibited: {
		aria: {
			naming() {
				return "prohibited";
			},
		},
	},
});
table.init();

it("should return allowed if element allows naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	expect(ariaNaming(element)).toBe("allowed");
});

it("should return prohibited if element does not allow naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should return allowed if element does not have metadata", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("missing");
	const element = HtmlElement.createElement("missing", mockLocation, { meta, aria });
	expect(ariaNaming(element)).toBe("allowed");
});

it("should cache result", () => {
	expect.assertions(3);
	const meta = table.getMetaFor("allowed")!;
	const spy = jest.spyOn(meta.aria, "naming");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.cacheEnable();
	expect(spy).toHaveBeenCalledTimes(0);
	ariaNaming(element);
	expect(spy).toHaveBeenCalledTimes(1);
	ariaNaming(element);
	expect(spy).toHaveBeenCalledTimes(1);
});

it("should return allowed if element with role allows naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "button", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("allowed");
});

it("should return prohibited if element with role does not allow naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "generic", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should return prohibited if element has role none", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "none", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should return allowed if element have dynamic role", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", new DynamicValue("expr"), mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("allowed");
});

it("should resolve fallback roles", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "foobar generic button", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should handle role in uppercase", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "GENERIC", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should use metadata if role attribute only contains unknown roles", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	element.setAttribute("role", "foobar", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});

it("should use metadata if role attribute is whitespace only", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	element.setAttribute("role", " ", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element)).toBe("prohibited");
});
