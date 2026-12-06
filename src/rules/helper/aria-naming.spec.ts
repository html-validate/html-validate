import { getAriaData } from "@html-validate/w3c-data/aria";
import { describe, expect, it, jest } from "@jest/globals";
import { DynamicValue, HtmlElement } from "../../dom";
import { type Location } from "../../location";
import { MetaTable } from "../../meta";
import { ariaNaming } from "./aria-naming";
import "../../jest-internal";

const aria = getAriaData("1.2");
const aria13 = getAriaData("1.3");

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
	expect(ariaNaming(element, aria)).toBe("allowed");
});

it("should return prohibited if element does not allow naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should return allowed if element does not have metadata", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("missing");
	const element = HtmlElement.createElement("missing", mockLocation, { meta, aria });
	expect(ariaNaming(element, aria)).toBe("allowed");
});

it("should cache result", () => {
	expect.assertions(3);
	const meta = table.getMetaFor("allowed")!;
	const spy = jest.spyOn(meta.aria, "naming");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.cacheEnable();
	expect(spy).toHaveBeenCalledTimes(0);
	ariaNaming(element, aria);
	expect(spy).toHaveBeenCalledTimes(1);
	ariaNaming(element, aria);
	expect(spy).toHaveBeenCalledTimes(1);
});

it("should return allowed if element with role allows naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "button", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("allowed");
});

it("should return prohibited if element with role does not allow naming", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "generic", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should return prohibited if element has role none", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "none", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should return allowed if element have dynamic role", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", new DynamicValue("expr"), mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("allowed");
});

it("should resolve fallback roles", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "foobar generic button", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should handle role in uppercase", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "GENERIC", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should use metadata if role attribute only contains unknown roles", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	element.setAttribute("role", "foobar", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should use metadata if role attribute is whitespace only", () => {
	expect.assertions(1);
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
	element.setAttribute("role", " ", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it("should return prohibited if element has role none with ARIA 1.2 data", () => {
	expect.assertions(1);
	/* ARIA 1.2 data does not list `none` as name prohibited but its synonym
	 * `presentation` is */
	const meta = table.getMetaFor("allowed");
	const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	element.setAttribute("role", "none", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

it.each(["1.2", "1.3", "latest"] as const)(
	"should return prohibited for both role none and presentation with ARIA %s data",
	(version) => {
		expect.assertions(2);
		/* the data only marks one of the synonyms as name prohibited (`presentation`
		 * in 1.2, `none` in 1.3) */
		const data = getAriaData(version);
		const meta = table.getMetaFor("allowed");
		const none = HtmlElement.createElement("allowed", mockLocation, { meta, aria: data });
		const presentation = HtmlElement.createElement("allowed", mockLocation, { meta, aria: data });
		none.setAttribute("role", "none", mockLocation, mockLocation, mockLocation);
		presentation.setAttribute("role", "presentation", mockLocation, mockLocation, mockLocation);
		expect(ariaNaming(none, data)).toBe("prohibited");
		expect(ariaNaming(presentation, data)).toBe("prohibited");
	},
);

it("should use the given ARIA data to determine if role prohibits naming", () => {
	expect.assertions(2);
	const meta = table.getMetaFor("allowed");
	const element12 = HtmlElement.createElement("allowed", mockLocation, { meta, aria });
	const element13 = HtmlElement.createElement("allowed", mockLocation, { meta, aria: aria13 });
	element12.setAttribute("role", "tooltip", mockLocation, mockLocation, mockLocation);
	element13.setAttribute("role", "tooltip", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element12, aria)).toBe("allowed");
	expect(ariaNaming(element13, aria13)).toBe("prohibited");
});

it("should use metadata if role is not present in the given ARIA data", () => {
	expect.assertions(1);
	/* `mark` is resolved by the element (ARIA 1.3) but missing in ARIA 1.2 data */
	const meta = table.getMetaFor("prohibited");
	const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria: aria13 });
	element.setAttribute("role", "mark", mockLocation, mockLocation, mockLocation);
	expect(ariaNaming(element, aria)).toBe("prohibited");
});

describe("deprecated signature without ARIA data", () => {
	/* eslint-disable @typescript-eslint/no-deprecated -- testing the deprecated signature */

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

	it("should default to ARIA 1.2 data", () => {
		expect.assertions(1);
		const meta = table.getMetaFor("allowed");
		const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria: aria13 });
		element.setAttribute("role", "tooltip", mockLocation, mockLocation, mockLocation);
		expect(ariaNaming(element)).toBe("allowed");
	});

	it("should use metadata if element has no role", () => {
		expect.assertions(1);
		const meta = table.getMetaFor("prohibited");
		const element = HtmlElement.createElement("prohibited", mockLocation, { meta, aria });
		expect(ariaNaming(element)).toBe("prohibited");
	});

	it("should cache result separately from result with ARIA data", () => {
		expect.assertions(2);
		const meta = table.getMetaFor("allowed");
		const element = HtmlElement.createElement("allowed", mockLocation, { meta, aria: aria13 });
		element.setAttribute("role", "tooltip", mockLocation, mockLocation, mockLocation);
		element.cacheEnable();
		expect(ariaNaming(element, aria13)).toBe("prohibited");
		expect(ariaNaming(element)).toBe("allowed");
	});

	/* eslint-enable @typescript-eslint/no-deprecated */
});

/**
 * `ariaNaming()` treats `none` and `presentation` as prohibited if either one
 * is marked as name prohibited in the ARIA data (the data only marks one of
 * them). These tests verify the assumption that browsers treat both roles
 * identically.
 *
 * Opt-in: `env HTML_VALIDATE_CDP=1 npx jest src/rules/helper/aria-naming.spec.ts`
 */
describe("chrome treats role none and presentation identically", () => {
	it.each(["none", "presentation"])("role=%s without name", async (role) => {
		expect.assertions(1);
		const markup = `<div role="${role}">lorem ipsum</div>`;
		await expect(markup).cdpRole("div", "none");
	});

	it.each(["none", "presentation"])("role=%s on div with aria-label", async (role) => {
		expect.assertions(2);
		/* presentational role conflict resolution: global aria-label causes the role to be ignored */
		const markup = `<div role="${role}" aria-label="foo">lorem ipsum</div>`;
		await expect(markup).cdpRole("div", "generic");
		await expect(markup).cdpAccessibleName("div", "foo");
	});

	it.each(["none", "presentation"])("role=%s on h1 with aria-label", async (role) => {
		expect.assertions(2);
		const markup = `<h1 role="${role}" aria-label="foo">lorem ipsum</h1>`;
		await expect(markup).cdpRole("h1", "heading");
		await expect(markup).cdpAccessibleName("h1", "foo");
	});
});
