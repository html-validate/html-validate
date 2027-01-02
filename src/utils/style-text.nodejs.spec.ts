import type * as util from "node:util";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { getColorMode, setColorMode, styleText } from "./style-text.nodejs";

const ESCAPE = "\u{1B}";

jest.mock("node:util", (): typeof util => {
	const actual = jest.requireActual<typeof util>("node:util");
	return {
		...actual,
		styleText: jest.fn(actual.styleText),
	};
});

const { styleText: nodeStyleText } = jest.requireMock<typeof util>("node:util");
const mockStyleText = jest.mocked(nodeStyleText);

beforeEach(() => {
	mockStyleText.mockClear();
});

afterEach(() => {
	setColorMode("auto");
});

it("should default to auto", () => {
	expect.assertions(1);
	expect(getColorMode()).toBe("auto");
});

describe(`"auto"`, () => {
	it("should delegate to node with options as-is", () => {
		expect.assertions(2);
		setColorMode("auto");
		const stream = process.stderr;
		styleText("red", "foo", { stream });
		expect(mockStyleText).toHaveBeenCalledTimes(1);
		expect(mockStyleText).toHaveBeenCalledWith("red", "foo", { stream });
	});

	it("should delegate to node without options", () => {
		expect.assertions(1);
		setColorMode("auto");
		styleText(["red", "bold"], "foo");
		expect(mockStyleText).toHaveBeenCalledWith(["red", "bold"], "foo", undefined);
	});
});

describe(`"always"`, () => {
	it("should disable stream validation", () => {
		expect.assertions(2);
		setColorMode("always");
		const stream = process.stderr;
		styleText("red", "foo", { stream });
		expect(mockStyleText).toHaveBeenCalledWith("red", "foo", {
			stream,
			validateStream: false,
		});
		expect(mockStyleText).toHaveBeenCalledTimes(1);
	});

	it("should color output", () => {
		expect.assertions(1);
		setColorMode("always");
		expect(styleText(["red", "bold"], "foo")).toBe(
			`${ESCAPE}[31m${ESCAPE}[1mfoo${ESCAPE}[22m${ESCAPE}[39m`,
		);
	});
});

describe(`"never"`, () => {
	it("should return text as-is without delegating to node", () => {
		expect.assertions(2);
		setColorMode("never");
		expect(styleText(["red", "bold"], "foo")).toBe("foo");
		expect(mockStyleText).not.toHaveBeenCalled();
	});
});
