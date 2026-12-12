import { beforeAll, describe, expect, it } from "@jest/globals";
import { type Source } from "../context";
import { type HtmlElement } from "../dom";
import { HtmlValidate } from "../htmlvalidate";
import "html-validate/jest";
import { type MetaDataTable } from "../meta";
import { type Parser } from "../parser";
import metadata, {
	validAccessKey,
	validBrowsingContextName,
	validFloatingPoint,
	validId,
	validInteger,
	validNonEmptyString,
	validPositiveInteger,
} from "./html5";

const fileDirectory = "test-files/elements";
const tagNames = Object.keys(metadata).filter((it) => it !== "*");

const htmlvalidate = new HtmlValidate({
	root: true,
	extends: ["html-validate:recommended"],
	elements: [
		"html5",
		{
			"custom-form": {
				inherit: "form",
			},
		},
	],
	rules: {
		/* not really relevant for testing HTML5, the rule has specific tests */
		"autocomplete-password": "off",

		/* allow any style of boolean/empty attributes, some tests runs all of them */
		"attribute-boolean-style": "off",
		"attribute-empty-style": "off",

		/* has separate tests */
		"no-autoplay": "off",

		/* messes with tests validating that elements with support implicit close
		 * does so */
		"no-implicit-close": "off",

		/* only enabled in the document preset, but enabled here to verify that
		 * attributes referencing other elements by id resolves */
		"no-missing-references": "error",

		/* while <button> is preferred the <input type="button"> tests should not
		 * yield any errors */
		"prefer-button": "off",

		/* the global attributes fixture uses fallback roles to test the role attribute */
		"presentation-role-style": "off",

		/* disabled by default, should be included in these tests */
		"svg-focusable": "error",

		/* triggers on all landmark tests and is tedious/noise to add to all of
		 * them, there are separate tests for this rule to verify it functions */
		"unique-landmark": "off",

		/* none of the WCAG rules should trigger in these tests, they are tested
		 * separately and adds too much noise here */
		"wcag/h32": "off",
		"wcag/h37": "off",
		"wcag/h63": "off",
		"wcag/h67": "off",

		/* SVG elements uses a remapping of tagnames (added namespace), this ensures
		 * this mapping works as intended */
		"no-unknown-elements": "error",
	},
});

const source: Source = {
	data: "",
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
};

let parser: Parser;

beforeAll(async () => {
	parser = await htmlvalidate.getParserFor(source);
});

describe("named regex patterns", () => {
	describe("validAccessKey", () => {
		it("should accept valid values", () => {
			expect.assertions(3);
			expect(validAccessKey.pattern.test("a")).toBeTruthy();
			expect(validAccessKey.pattern.test("å")).toBeTruthy();
			expect(validAccessKey.pattern.test("😀")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(3);
			expect(validAccessKey.pattern.test("")).toBeFalsy();
			expect(validAccessKey.pattern.test("ab")).toBeFalsy();
			expect(validAccessKey.pattern.test("a b")).toBeFalsy();
		});
	});

	describe("validId", () => {
		it("should accept valid values", () => {
			expect.assertions(2);
			expect(validId.pattern.test("id")).toBeTruthy();
			expect(validId.pattern.test("abc-123")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(2);
			expect(validId.pattern.test("")).toBeFalsy();
			expect(validId.pattern.test(" ")).toBeFalsy();
		});
	});

	describe("validInteger", () => {
		it("should accept valid values", () => {
			expect.assertions(5);
			expect(validInteger.pattern.test("0")).toBeTruthy();
			expect(validInteger.pattern.test("1")).toBeTruthy();
			expect(validInteger.pattern.test("42")).toBeTruthy();
			expect(validInteger.pattern.test("-1")).toBeTruthy();
			expect(validInteger.pattern.test("-42")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(2);
			expect(validInteger.pattern.test("")).toBeFalsy();
			expect(validInteger.pattern.test("invalid")).toBeFalsy();
		});
	});

	describe("validPositiveInteger", () => {
		it("should accept valid values", () => {
			expect.assertions(3);
			expect(validPositiveInteger.pattern.test("0")).toBeTruthy();
			expect(validPositiveInteger.pattern.test("1")).toBeTruthy();
			expect(validPositiveInteger.pattern.test("42")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(3);
			expect(validPositiveInteger.pattern.test("")).toBeFalsy();
			expect(validPositiveInteger.pattern.test("-1")).toBeFalsy();
			expect(validPositiveInteger.pattern.test("1.5")).toBeFalsy();
		});
	});

	describe("validNonEmptyString", () => {
		it("should accept valid values", () => {
			expect.assertions(2);
			expect(validNonEmptyString.pattern.test("x")).toBeTruthy();
			expect(validNonEmptyString.pattern.test("hello world")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(1);
			expect(validNonEmptyString.pattern.test("")).toBeFalsy();
		});
	});

	describe("validBrowsingContextName", () => {
		it("should accept valid values", () => {
			expect.assertions(3);
			expect(validBrowsingContextName.pattern.test("a")).toBeTruthy();
			expect(validBrowsingContextName.pattern.test("main")).toBeTruthy();
			expect(validBrowsingContextName.pattern.test("frame-1")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(3);
			expect(validBrowsingContextName.pattern.test("")).toBeFalsy();
			expect(validBrowsingContextName.pattern.test("_blank")).toBeFalsy();
			expect(validBrowsingContextName.pattern.test("_self")).toBeFalsy();
		});
	});

	describe("validFloatingPoint", () => {
		it("should accept valid values", () => {
			expect.assertions(28);
			expect(validFloatingPoint.pattern.test("0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1.0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("3.14")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("42")).toBeTruthy();
			expect(validFloatingPoint.pattern.test(".5")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-1")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-1.0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-3.14")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-42")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-.5")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1e10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1e0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("42e100")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1E10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1E0")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1e+10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1e-10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1E+10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1E-10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1.5e10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("1.5E-3")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("3.14e+2")).toBeTruthy();
			expect(validFloatingPoint.pattern.test(".5e10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-.5e+2")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-1e10")).toBeTruthy();
			expect(validFloatingPoint.pattern.test("-1.5E-3")).toBeTruthy();
		});

		it("should reject invalid values", () => {
			expect.assertions(26);
			expect(validFloatingPoint.pattern.test("")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("-")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("+")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("+1")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("+1.5")).toBeFalsy();
			expect(validFloatingPoint.pattern.test(".")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1.")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("-1.")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("e5")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("E5")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1e")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1E")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1e+")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1e-")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1e1.5")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1.2.3")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("--1")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("Infinity")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("-Infinity")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("NaN")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("inf")).toBeFalsy();
			expect(validFloatingPoint.pattern.test(" 1")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("1 ")).toBeFalsy();
			expect(validFloatingPoint.pattern.test(" 1 ")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("0x1")).toBeFalsy();
			expect(validFloatingPoint.pattern.test("0o1")).toBeFalsy();
		});
	});
});

describe("HTML elements", () => {
	function getElement(markup: string, selector: string): HtmlElement {
		const doc = parser.parseHtml(markup);
		return doc.querySelector(selector)!;
	}

	describe("<a>", () => {
		it("should be focusable if href is present", () => {
			expect.assertions(1);
			const markup = "<a href></a>";
			const input = getElement(markup, "a");
			const meta = input.meta;
			expect(meta?.focusable).toBe(true);
		});

		it("should not be focusable unless href is present", () => {
			expect.assertions(1);
			const markup = "<a></a>";
			const input = getElement(markup, "a");
			const meta = input.meta;
			expect(meta?.focusable).toBe(false);
		});
	});

	describe("<area>", () => {
		it("should be focusable if href is present", () => {
			expect.assertions(1);
			const markup = "<area href></area>";
			const input = getElement(markup, "area");
			const meta = input.meta;
			expect(meta?.focusable).toBe(true);
		});

		it("should not be focusable unless href is present", () => {
			expect.assertions(1);
			const markup = "<area></area>";
			const input = getElement(markup, "area");
			const meta = input.meta;
			expect(meta?.focusable).toBe(false);
		});
	});

	describe("<audio>", () => {
		it("should be focusable if controls is present", () => {
			expect.assertions(1);
			const markup = "<audio controls></audio>";
			const input = getElement(markup, "audio");
			const meta = input.meta;
			expect(meta?.focusable).toBe(true);
		});

		it("should not be focusable unless controls is present", () => {
			expect.assertions(1);
			const markup = "<audio></audio>";
			const input = getElement(markup, "audio");
			const meta = input.meta;
			expect(meta?.focusable).toBe(false);
		});
	});

	describe("<button>", () => {
		it("should be submit button when type is omitted", () => {
			expect.assertions(1);
			const markup = "<button></button>";
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should be submit button when type is submit", () => {
			expect.assertions(1);
			const markup = '<button type="submit"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should not be submit button when type is button", () => {
			expect.assertions(1);
			const markup = '<button type="button"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should not be submit button when type is reset", () => {
			expect.assertions(1);
			const markup = '<button type="reset"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should not be submit button when type is omitted and command is present", () => {
			expect.assertions(1);
			const markup = '<button command="show-modal"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should not be submit button when type is omitted and commandfor is present", () => {
			expect.assertions(1);
			const markup = '<button commandfor="target"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should be submit button when type is submit and command is present", () => {
			expect.assertions(1);
			const markup = '<button type="submit" command="show-modal"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should not be submit button when type is omitted and parent is select", () => {
			expect.assertions(1);
			const markup = "<select><button></button></select>";
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should be submit button when type is submit and commandfor is present", () => {
			expect.assertions(1);
			const markup = '<button type="submit" commandfor="target"></button>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should be submit button when type is submit and parent is select", () => {
			expect.assertions(1);
			const markup = '<select><button type="submit"></button></select>';
			const button = getElement(markup, "button");
			const meta = button.meta;
			expect(meta?.submitButton).toBe(true);
		});
	});

	describe("<input>", () => {
		it("should be submit button when type is submit", () => {
			expect.assertions(1);
			const markup = '<input type="submit">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should be submit button when type is image", () => {
			expect.assertions(1);
			const markup = '<input type="image">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.submitButton).toBe(true);
		});

		it("should not be submit button when type is button", () => {
			expect.assertions(1);
			const markup = '<input type="button">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should not be submit button when type is text", () => {
			expect.assertions(1);
			const markup = '<input type="text">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should not be submit button when type is omitted", () => {
			expect.assertions(1);
			const markup = "<input>";
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.submitButton).toBe(false);
		});

		it("should be focusable unless hidden", () => {
			expect.assertions(1);
			const markup = '<input type="text">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.focusable).toBe(true);
		});

		it("should be labelable unless hidden", () => {
			expect.assertions(1);
			const markup = '<input type="text">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.labelable).toBe(true);
		});

		it("should not be focusable if hidden", () => {
			expect.assertions(1);
			const markup = '<input type="hidden">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.focusable).toBe(false);
		});

		it("should not be labelable if hidden", () => {
			expect.assertions(1);
			const markup = '<input type="hidden">';
			const input = getElement(markup, "input");
			const meta = input.meta;
			expect(meta?.labelable).toBe(false);
		});
	});

	describe("<video>", () => {
		it("should be focusable if controls is present", () => {
			expect.assertions(1);
			const markup = "<video controls></video>";
			const input = getElement(markup, "video");
			const meta = input.meta;
			expect(meta?.focusable).toBe(true);
		});

		it("should not be focusable unless controls is present", () => {
			expect.assertions(1);
			const markup = "<video></video>";
			const input = getElement(markup, "video");
			const meta = input.meta;
			expect(meta?.focusable).toBe(false);
		});
	});

	describe(`global attributes`, () => {
		it("valid markup", async () => {
			expect.assertions(1);
			const filename = `${fileDirectory}/global-attributes-valid.html`;
			const report = await htmlvalidate.validateFile(filename);
			expect(report.results).toMatchSnapshot();
		});

		it("invalid markup", async () => {
			expect.assertions(1);
			const filename = `${fileDirectory}/global-attributes-invalid.html`;
			const report = await htmlvalidate.validateFile(filename);
			expect(report.results).toMatchSnapshot();
		});
	});

	for (const tagName of tagNames) {
		const slug = tagName.replace(":", "_");
		const filename = (variant: string): string => `${fileDirectory}/${slug}-${variant}.html`;

		const hasImplicitOpen = (tagName: string): boolean => {
			const table = metadata as MetaDataTable;
			return (table[tagName].implicitOpen?.length ?? 0) > 0;
		};

		const hasOptionalEnd = (tagName: string): boolean => {
			const table = metadata as MetaDataTable;
			return table[tagName].optionalEnd === true;
		};

		describe(`<${tagName}>`, () => {
			it("valid markup", async () => {
				expect.assertions(1);
				const report = await htmlvalidate.validateFile(filename("valid"));
				for (const result of report.results) {
					result.source = "";
				}
				expect(report.results).toMatchSnapshot();
			});

			it("invalid markup", async () => {
				expect.assertions(1);
				const report = await htmlvalidate.validateFile(filename("invalid"));
				for (const result of report.results) {
					result.source = "";
				}
				expect(report.results).toMatchSnapshot();
			});

			if (hasImplicitOpen(tagName)) {
				it(`start tag may be omitted`, async () => {
					expect.assertions(1);
					const report = await htmlvalidate.validateFile(filename("implicit-open"));
					for (const result of report.results) {
						result.source = "";
					}
					expect(report).toBeValid();
				});
			}

			if (hasOptionalEnd(tagName)) {
				it(`end tag may be omitted`, async () => {
					expect.assertions(1);
					const report = await htmlvalidate.validateFile(filename("omitted-end"));
					for (const result of report.results) {
						result.source = "";
					}
					expect(report).toBeValid();
				});
			}
		});
	}
});
