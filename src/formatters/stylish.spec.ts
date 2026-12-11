import { beforeAll, describe, expect, it } from "@jest/globals";
import { setColorMode } from "../utils/style-text.nodejs";
import {
	edgeCases,
	emptyMessages,
	emptyResult,
	fixable,
	missingSource,
	missingUrl,
	regular,
} from "./__fixtures__";
import { type stylish as fn } from "./stylish";

/* force colors on */
setColorMode("always");

let stylish: typeof fn;

beforeAll(async () => {
	const module = await import("./stylish");
	stylish = module.stylish;
});

describe("stylish formatter", () => {
	it("should generate output", () => {
		expect.assertions(1);
		expect(stylish(regular)).toMatchSnapshot();
	});

	it("should handle fixable errors and warnings", () => {
		expect.assertions(1);
		expect(stylish(fixable)).toMatchSnapshot();
	});

	it("should handle missing rule url", () => {
		expect.assertions(1);
		expect(stylish(missingUrl)).toMatchSnapshot();
	});

	it("should handle missing source", () => {
		expect.assertions(1);
		expect(stylish(missingSource)).toMatchSnapshot();
	});

	it("should handle edge cases", () => {
		expect.assertions(1);
		expect(stylish(edgeCases)).toMatchSnapshot();
	});

	it("should handle empty result", () => {
		expect.assertions(1);
		expect(stylish(emptyResult)).toMatchSnapshot();
	});

	it("should handle empty messages", () => {
		expect.assertions(1);
		expect(stylish(emptyMessages)).toMatchSnapshot();
	});

	it("should not color output when color mode is never", () => {
		expect.assertions(2);
		setColorMode("never");
		try {
			const output = stylish(fixable);
			expect(output).toContain("error");
			/* eslint-disable-next-line no-control-regex -- expected to match ansi escape */
			expect(output).not.toMatch(/\u{1B}\[/u);
		} finally {
			setColorMode("always");
		}
	});
});
