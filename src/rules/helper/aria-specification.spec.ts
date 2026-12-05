import { describe, expect, it } from "@jest/globals";
import { type AriaVersion } from "../../config";
import { ariaSpecificationUrl, ariaVersionTag, ariaVersionTitle } from "./aria-specification";

describe("ariaSpecificationUrl()", () => {
	it.each<[AriaVersion, string]>([
		["1.2", "https://www.w3.org/TR/wai-aria-1.2/"],
		["1.3", "https://www.w3.org/TR/wai-aria-1.3/"],
		["latest", "https://w3c.github.io/aria/"],
	])("should return specification url for %s", (version, expected) => {
		expect.assertions(1);
		expect(ariaSpecificationUrl(version)).toBe(expected);
	});

	it.each<[AriaVersion, string]>([
		["1.2", "https://www.w3.org/TR/wai-aria-1.2/#aria-invalid"],
		["1.3", "https://www.w3.org/TR/wai-aria-1.3/#aria-invalid"],
		["latest", "https://w3c.github.io/aria/#aria-invalid"],
	])("should return specification url with anchor for %s", (version, expected) => {
		expect.assertions(1);
		expect(ariaSpecificationUrl(version, "aria-invalid")).toBe(expected);
	});
});

describe("ariaVersionTag()", () => {
	it.each<[AriaVersion, string]>([
		["1.2", "aria-1.2"],
		["1.3", "aria-1.3"],
		["latest", "aria-latest"],
	])("should return tag for %s", (version, expected) => {
		expect.assertions(1);
		expect(ariaVersionTag(version)).toBe(expected);
	});
});

describe("ariaVersionTitle()", () => {
	it.each<[AriaVersion, string]>([
		["1.2", "WAI-ARIA 1.2"],
		["1.3", "WAI-ARIA 1.3"],
		["latest", "the latest WAI-ARIA editor's draft"],
	])("should return title for %s", (version, expected) => {
		expect.assertions(1);
		expect(ariaVersionTitle(version)).toBe(expected);
	});
});
