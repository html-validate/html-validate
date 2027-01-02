import { beforeAll, describe, expect, it } from "@jest/globals";
import { type HtmlElement } from "../dom";
import { HtmlValidate } from "../htmlvalidate";
import { type Location } from "../location";
import "html-validate/jest";
import { processAttribute } from "../transform/mocks/attribute";

const KELVIN_SIGN = "\u{212A}";

describe("rule attribute-boolean-style", () => {
	let htmlvalidate: HtmlValidate;

	it("should not report for non-boolean attributes", async () => {
		expect.assertions(1);
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "attribute-boolean-style": ["error", { style: "omit" }] },
		});
		const markup = /* HTML */ ` <input type="foo" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report for empty attributes", async () => {
		expect.assertions(1);
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "attribute-boolean-style": ["error", { style: "omit" }] },
		});
		const markup = /* HTML */ ` <a download=""></a> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report for unknown elements", async () => {
		expect.assertions(1);
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "attribute-boolean-style": ["error", { style: "omit" }] },
		});
		const markup = "<missing-meta></missing-meta>";
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	describe('configured with "omit"', () => {
		beforeAll(() => {
			htmlvalidate = new HtmlValidate({
				root: true,
				rules: { "attribute-boolean-style": ["error", { style: "omit" }] },
			});
		});

		it("should not report error when value is omitted", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input required /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for non-boolean attributes", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input type="text" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when value is empty string", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should omit value (attribute-boolean-style)
				> 1 |  <input required="" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when value is attribute name", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="required" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should omit value (attribute-boolean-style)
				> 1 |  <input required="required" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when attribute is interpolated", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="{{ dynamic }}" /> `;
			const report = await htmlvalidate.validateString(markup, {
				processAttribute,
			});
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should omit value (attribute-boolean-style)
				> 1 |  <input required="{{ dynamic }}" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should not report error when attribute is dynamic", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input dynamic-required="dynamic" /> `;
			const report = await htmlvalidate.validateString(markup, {
				processAttribute,
			});
			expect(report).toBeValid();
		});

		it("smoketest", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile(
				"test-files/rules/attribute-boolean-style.html",
			);
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "disabled" should omit value (attribute-boolean-style)
				  1 | <input disabled>
				> 2 | <input disabled="">
				    |        ^^^^^^^^
				  3 | <input disabled="required">
				  4 | <input disabled="foobar">
				  5 |
				Selector: input:nth-child(2)
				error: Attribute "disabled" should omit value (attribute-boolean-style)
				  1 | <input disabled>
				  2 | <input disabled="">
				> 3 | <input disabled="required">
				    |        ^^^^^^^^
				  4 | <input disabled="foobar">
				  5 |
				Selector: input:nth-child(3)
				error: Attribute "disabled" should omit value (attribute-boolean-style)
				  2 | <input disabled="">
				  3 | <input disabled="required">
				> 4 | <input disabled="foobar">
				    |        ^^^^^^^^
				  5 |
				Selector: input:nth-child(4)"
			`);
		});
	});

	describe('configured with "empty"', () => {
		beforeAll(() => {
			htmlvalidate = new HtmlValidate({
				root: true,
				rules: { "attribute-boolean-style": ["error", { style: "empty" }] },
			});
		});

		it("should report error when value is omitted", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" value should be empty string (attribute-boolean-style)
				> 1 |  <input required />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should not report error when value is empty string", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input required="" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when value is attribute name", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="required" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" value should be empty string (attribute-boolean-style)
				> 1 |  <input required="required" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when attribute is dynamic", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="{{ dynamic }}" /> `;
			const report = await htmlvalidate.validateString(markup, {
				processAttribute,
			});
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" value should be empty string (attribute-boolean-style)
				> 1 |  <input required="{{ dynamic }}" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("smoketest", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile(
				"test-files/rules/attribute-boolean-style.html",
			);
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "disabled" value should be empty string (attribute-boolean-style)
				> 1 | <input disabled>
				    |        ^^^^^^^^
				  2 | <input disabled="">
				  3 | <input disabled="required">
				  4 | <input disabled="foobar">
				Selector: input:nth-child(1)
				error: Attribute "disabled" value should be empty string (attribute-boolean-style)
				  1 | <input disabled>
				  2 | <input disabled="">
				> 3 | <input disabled="required">
				    |        ^^^^^^^^
				  4 | <input disabled="foobar">
				  5 |
				Selector: input:nth-child(3)
				error: Attribute "disabled" value should be empty string (attribute-boolean-style)
				  2 | <input disabled="">
				  3 | <input disabled="required">
				> 4 | <input disabled="foobar">
				    |        ^^^^^^^^
				  5 |
				Selector: input:nth-child(4)"
			`);
		});
	});

	describe('configured with "name"', () => {
		beforeAll(() => {
			htmlvalidate = new HtmlValidate({
				root: true,
				rules: { "attribute-boolean-style": ["error", { style: "name" }] },
			});
		});

		it("should report error when value is omitted", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input required />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when value is empty string", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input required="" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should not report error when value is attribute name", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input required="required" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error when value is attribute name with character references", async () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<input required="&#114;equired" />
				<input required="&#x72;&#x65;&#x71;&#x75;&#x69;&#x72;&#x65;&#x64;" />
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error when value is attribute name with same mixed case", async () => {
			expect.assertions(1);
			/* not tagged as HTML as prettier would lowercase the attribute names */
			const markup = `
				<input REQUIRED="REQUIRED" />
				<input reQuiRed="reQuiRed" />
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when value is attribute name in different case", async () => {
			expect.assertions(2);
			/* not tagged as HTML as prettier would lowercase the attribute names */
			const markup = `
				<input required="REQUIRED" />
				<input required="reQuiRed" />
				<input REQUIRED="required" />
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				  1 |
				> 2 | 				<input required="REQUIRED" />
				    | 				       ^^^^^^^^
				  3 | 				<input required="reQuiRed" />
				  4 | 				<input REQUIRED="required" />
				  5 |
				Selector: input:nth-child(1)
				error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				  1 |
				  2 | 				<input required="REQUIRED" />
				> 3 | 				<input required="reQuiRed" />
				    | 				       ^^^^^^^^
				  4 | 				<input REQUIRED="required" />
				  5 |
				Selector: input:nth-child(2)
				error: Attribute "REQUIRED" should be set to REQUIRED="REQUIRED" (attribute-boolean-style)
				  2 | 				<input required="REQUIRED" />
				  3 | 				<input required="reQuiRed" />
				> 4 | 				<input REQUIRED="required" />
				    | 				       ^^^^^^^^
				  5 |
				Selector: input:nth-child(3)"
			`);
		});

		it("should report error when attribute is dynamic", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="{{ dynamic }}" /> `;
			const report = await htmlvalidate.validateString(markup, {
				processAttribute,
			});
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input required="{{ dynamic }}" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should handle attributes added by element transformation", async () => {
			expect.assertions(2);
			/* attributes added outside of the parser do not trigger the attr event */
			const location: Location = {
				filename: "inline",
				offset: 2,
				line: 1,
				column: 3,
				size: 5,
			};
			function processElement(node: HtmlElement): void {
				node.setAttribute("required", "REQUIRED", location, location, null);
			}
			const markup = /* HTML */ ` <input /> `;
			const report = await htmlvalidate.validateString(markup, {
				processElement,
			});
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input />
				    |   ^^^^^
				Selector: input"
			`);
		});

		it("smoketest", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile(
				"test-files/rules/attribute-boolean-style.html",
			);
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "disabled" should be set to disabled="disabled" (attribute-boolean-style)
				> 1 | <input disabled>
				    |        ^^^^^^^^
				  2 | <input disabled="">
				  3 | <input disabled="required">
				  4 | <input disabled="foobar">
				Selector: input:nth-child(1)
				error: Attribute "disabled" should be set to disabled="disabled" (attribute-boolean-style)
				  1 | <input disabled>
				> 2 | <input disabled="">
				    |        ^^^^^^^^
				  3 | <input disabled="required">
				  4 | <input disabled="foobar">
				  5 |
				Selector: input:nth-child(2)
				error: Attribute "disabled" should be set to disabled="disabled" (attribute-boolean-style)
				  1 | <input disabled>
				  2 | <input disabled="">
				> 3 | <input disabled="required">
				    |        ^^^^^^^^
				  4 | <input disabled="foobar">
				  5 |
				Selector: input:nth-child(3)
				error: Attribute "disabled" should be set to disabled="disabled" (attribute-boolean-style)
				  2 | <input disabled="">
				  3 | <input disabled="required">
				> 4 | <input disabled="foobar">
				    |        ^^^^^^^^
				  5 |
				Selector: input:nth-child(4)"
			`);
		});
	});

	describe('configured with "name" and "ignoreCase"', () => {
		beforeAll(() => {
			htmlvalidate = new HtmlValidate({
				root: true,
				rules: { "attribute-boolean-style": ["error", { style: "name", ignoreCase: true }] },
			});
		});

		it("should not report error when value is attribute name in any case with character references", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <input required="&#82;EQUIRED" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error when value is attribute name in any case", async () => {
			expect.assertions(1);
			/* not tagged as HTML as prettier would lowercase the attribute names */
			const markup = `
				<input required="required" />
				<input required="REQUIRED" />
				<input required="reQuiRed" />
				<input REQUIRED="required" />
				<input reQuiRed="reQuiRed" />
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when value only matches attribute name with non-ASCII case folding", async () => {
			expect.assertions(2);
			/* KELVIN SIGN lowercases to "k" with toLowerCase() but is not an ASCII letter */
			const markup = /* HTML */ ` <input type="checkbox" checked="chec${KELVIN_SIGN}ed" /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "checked" should be set to checked="checked" (attribute-boolean-style)
				> 1 |  <input type="checkbox" checked="chec${KELVIN_SIGN}ed" />
				    |                         ^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when value is omitted", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required /> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input required />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});

		it("should report error when attribute is dynamic", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <input required="{{ dynamic }}" /> `;
			const report = await htmlvalidate.validateString(markup, {
				processAttribute,
			});
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Attribute "required" should be set to required="required" (attribute-boolean-style)
				> 1 |  <input required="{{ dynamic }}" />
				    |         ^^^^^^^^
				Selector: input"
			`);
		});
	});

	it("should throw error if configured with invalid value", () => {
		expect.assertions(1);
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "attribute-boolean-style": ["error", { style: "foobar" }] },
		});
		expect(() => htmlvalidate.getConfigForSync("foobar")).toThrowErrorMatchingInlineSnapshot(
			`"Rule configuration error: /rules/attribute-boolean-style/1/style must be equal to one of the allowed values: empty, name, omit"`,
		);
	});

	it("should contain documentation", async () => {
		expect.assertions(1);
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "attribute-boolean-style": "error" },
		});
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-boolean-style",
		});
		expect(docs).toMatchSnapshot();
	});
});
