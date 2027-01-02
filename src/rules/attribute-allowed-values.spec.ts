import { beforeAll, describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import "html-validate/jest";
import { type MetaDataTable } from "../meta";
import { processAttribute } from "../transform/mocks/attribute";
import { type RuleContext } from "./attribute-allowed-values";

const KELVIN_SIGN = "\u{212A}";

const metadata: MetaDataTable = {
	"mock-element": {
		attributes: {
			"non-empty": {
				enum: ["/.+/"],
			},
			"case-insensitive": {
				enum: ["/foo/i"],
			},
			"mixed-case-keyword": {
				enum: ["FooBar"],
			},
			"named-regex": {
				enum: [{ name: "a positive integer", pattern: /^\d+$/ }],
			},
			"named-string": {
				enum: [{ name: "a positive integer", pattern: "/\\d+/" }],
			},
			"whitespace-list": {
				list: true,
				enum: ["foo", "bar"],
			},
			"comma-list": {
				list: ",",
				enum: [{ name: "a positive integer", pattern: /^\d+$/ }],
			},
		},
	},
};

describe("rule attribute-allowed-values", () => {
	let htmlvalidate: HtmlValidate;

	beforeAll(() => {
		htmlvalidate = new HtmlValidate({
			root: true,
			elements: ["html5", metadata],
			rules: { "attribute-allowed-values": "error" },
		});
	});

	it("should report error when element has invalid attribute value", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <input type="foobar" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" has invalid value "foobar" (attribute-allowed-values)
			> 1 |  <input type="foobar" />
			    |               ^^^^^^
			Selector: input"
		`);
	});

	it("should report error when element has invalid boolean attribute value", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <input type /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" is missing value (attribute-allowed-values)
			> 1 |  <input type />
			    |         ^^^^
			Selector: input"
		`);
	});

	it("should report error when element attribute should be boolean", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <input required="foobar" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "required" has invalid value "foobar" (attribute-allowed-values)
			> 1 |  <input required="foobar" />
			    |                   ^^^^^^
			Selector: input"
		`);
	});

	it("should not report error when boolean attribute value is an ASCII case-insensitive match for the attribute name", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input required="required" />
			<input required="REQUIRED" />
			<input required="ReQuIrEd" />
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when boolean attribute value only matches attribute name with non-ASCII case folding", async () => {
		expect.assertions(2);
		/* KELVIN SIGN lowercases to "k" with toLowerCase() but is not an ASCII letter */
		const markup = /* HTML */ ` <input type="checkbox" checked="chec${KELVIN_SIGN}ed" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "checked" has invalid value "chec${KELVIN_SIGN}ed" (attribute-allowed-values)
			> 1 |  <input type="checkbox" checked="chec${KELVIN_SIGN}ed" />
			    |                                  ^^^^^^^
			Selector: input"
		`);
	});

	it("should not report error when value is an ASCII case-insensitive match for mixed-case enumerated keyword", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<mock-element mixed-case-keyword="FooBar"></mock-element>
			<mock-element mixed-case-keyword="foobar"></mock-element>
			<mock-element mixed-case-keyword="FOOBAR"></mock-element>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when enumerated value only matches with non-ASCII case folding", async () => {
		expect.assertions(2);
		/* KELVIN SIGN lowercases to "k" with toLowerCase() but is not an ASCII letter */
		const markup = /* HTML */ `
			<input type="chec${KELVIN_SIGN}box" />
			<input type="chec&#x212A;box" />
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" has invalid value "chec${KELVIN_SIGN}box" (attribute-allowed-values)
			  1 |
			> 2 | 			<input type="chec${KELVIN_SIGN}box" />
			    | 			             ^^^^^^^^
			  3 | 			<input type="chec&#x212A;box" />
			  4 |
			Selector: input:nth-child(1)
			error: Attribute "type" has invalid value "chec&#x212A;box" (attribute-allowed-values)
			  1 |
			  2 | 			<input type="chec${KELVIN_SIGN}box" />
			> 3 | 			<input type="chec&#x212A;box" />
			    | 			             ^^^^^^^^^^^^^^^
			  4 |
			Selector: input:nth-child(2)"
		`);
	});

	it("should report error when non-empty attribute is empty", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element non-empty=""></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "non-empty" has invalid value "" (attribute-allowed-values)
			> 1 |  <mock-element non-empty=""></mock-element>
			    |                ^^^^^^^^^
			Selector: mock-element"
		`);
	});

	it("should not report error when attribute value matches named regex", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <mock-element named-regex="42" named-string="42"></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when attribute value does not match named regex", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<mock-element named-regex="invalid" named-string="invalid"></mock-element>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "named-regex" has invalid value "invalid" (attribute-allowed-values)
			  1 |
			> 2 | 			<mock-element named-regex="invalid" named-string="invalid"></mock-element>
			    | 			                           ^^^^^^^
			  3 |
			Selector: mock-element
			error: Attribute "named-string" has invalid value "invalid" (attribute-allowed-values)
			  1 |
			> 2 | 			<mock-element named-regex="invalid" named-string="invalid"></mock-element>
			    | 			                                                  ^^^^^^^
			  3 |
			Selector: mock-element"
		`);
	});

	it("should not report error when element has valid attribute value", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <input type="text" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when element is missing meta", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <foo-bar type="text"> </foo-bar> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when element has no attribute specification", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <div id="text"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute value is uppercase", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <input type="TEXT" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute is dynamic", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input type="{{ interpolated }}" required="{{ interpolated }}" />
			<input dynamic-type="dynamic" dynamic-required="dynamic" />
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error when element allows empty value and attribute is null", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <a download> </a> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when element allows empty value and attribute is empty string", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <a download=""> </a> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when element allows empty and other values and attribute is non-empty string", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <a download="foobar"> </a> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should support case-insensitive comparison", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<mock-element case-insensitive="foo"></mock-element>
			<mock-element case-insensitive="FOO"></mock-element>
			<mock-element case-insensitive="Foo"></mock-element>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report each invalid token in whitespace-separated list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element whitespace-list="foo spam bar ham"></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "whitespace-list" has invalid value "spam" (attribute-allowed-values)
			> 1 |  <mock-element whitespace-list="foo spam bar ham"></mock-element>
			    |                                     ^^^^
			Selector: mock-element
			error: Attribute "whitespace-list" has invalid value "ham" (attribute-allowed-values)
			> 1 |  <mock-element whitespace-list="foo spam bar ham"></mock-element>
			    |                                              ^^^
			Selector: mock-element"
		`);
	});

	it("should report each invalid token in delimited list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element comma-list="1, 2,x,4"></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "comma-list" has invalid value " 2" (attribute-allowed-values)
			> 1 |  <mock-element comma-list="1, 2,x,4"></mock-element>
			    |                              ^^
			Selector: mock-element
			error: Attribute "comma-list" has invalid value "x" (attribute-allowed-values)
			> 1 |  <mock-element comma-list="1, 2,x,4"></mock-element>
			    |                                 ^
			Selector: mock-element"
		`);
	});

	it("should report empty token in delimited list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element comma-list="1,,2"></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "comma-list" has invalid value "" (attribute-allowed-values)
			> 1 |  <mock-element comma-list="1,,2"></mock-element>
			    |                              ^
			Selector: mock-element"
		`);
	});

	it("should report empty delimited list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element comma-list=""></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "comma-list" has invalid value "" (attribute-allowed-values)
			> 1 |  <mock-element comma-list=""></mock-element>
			    |                ^^^^^^^^^^
			Selector: mock-element"
		`);
	});

	it("should report omitted value for delimited list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <mock-element comma-list></mock-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "comma-list" is missing value (attribute-allowed-values)
			> 1 |  <mock-element comma-list></mock-element>
			    |                ^^^^^^^^^^
			Selector: mock-element"
		`);
	});

	it("should not report error when all tokens in list attribute are valid", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<mock-element whitespace-list=" foo  bar " comma-list="1,2,3"></mock-element>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute value with character references is valid", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<p dir="&#108;tr">Text</p>
			<input type="&#116;ext" />
			<button type="&#x62;utton">Button</button>
			<mock-element named-regex="&#49;&#50;"></mock-element>
			<input required="&#114;equired" />
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when tokens with character references in list attribute are valid", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<a href="#" accesskey="&#115;">Search</a>
			<a href="#" accesskey="&amp; &#x1F600;">Ampersand</a>
			<mock-element whitespace-list="&#102;oo b&#97;r" comma-list="&#49;,2"></mock-element>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when attribute value with character references is invalid", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <input type="&#116;ex" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" has invalid value "&#116;ex" (attribute-allowed-values)
			> 1 |  <input type="&#116;ex" />
			    |               ^^^^^^^^
			Selector: input"
		`);
	});

	it("should report location of invalid token with character references in list attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <a href="#" accesskey="&#115; &#115;&#116;">Link</a> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "accesskey" has invalid value "&#115;&#116;" (attribute-allowed-values)
			> 1 |  <a href="#" accesskey="&#115; &#115;&#116;">Link</a>
			    |                                ^^^^^^^^^^^^
			Selector: a"
		`);
	});

	it("should not decode legacy character reference followed by alphanumeric character", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <input type="&ampx" /> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" has invalid value "&ampx" (attribute-allowed-values)
			> 1 |  <input type="&ampx" />
			    |               ^^^^^
			Selector: input"
		`);
	});

	it("smoketest", async () => {
		expect.assertions(1);
		const report = await htmlvalidate.validateFile(
			"test-files/rules/attribute-allowed-values.html",
		);
		expect(report).toMatchInlineCodeframe(`
			"error: Attribute "type" has invalid value "foobar" (attribute-allowed-values)
			  1 | <input>
			  2 | <input type="text">
			> 3 | <input type="foobar">
			    |              ^^^^^^
			  4 |
			  5 | <!-- rule should normalize boolean attributes -->
			  6 | <input required>
			Selector: input:nth-child(3)"
		`);
	});

	it("should contain contextual documentation", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: "bar",
			allowed: {
				enum: ["spam", "ham", /\d+/],
			},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "The \`<any>\` element does not allow the attribute \`foo\` to have the value \`"bar"\`.

			It must match one of the following:

			- \`"spam"\`
			- \`"ham"\`
			- \`/\\d+/\`",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});

	it("should contain contextual documentation with named regex", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: "bar",
			allowed: {
				enum: ["spam", { name: "a positive integer", pattern: /^\d+$/ }],
			},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "The \`<any>\` element does not allow the attribute \`foo\` to have the value \`"bar"\`.

			It must match one of the following:

			- \`"spam"\`
			- a positive integer",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});

	it("should contain contextual documentation when attribute should be boolean", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: "bar",
			allowed: {
				boolean: true,
			},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "The \`<any>\` attribute \`foo\` must be a boolean attribute, e.g. \`<any foo>\`",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});

	it("should contain generic documentation when attribute has neither enum nor boolean", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: "bar",
			allowed: {},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "Attribute has invalid value.",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});

	it("should contain contextual documentation for whitespace-separated list", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: "bar",
			allowed: {
				enum: ["spam", "ham"],
				list: true,
			},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "The \`<any>\` element does not allow the attribute \`foo\` to contain the token \`"bar"\`.

			Each whitespace-separated token must match one of the following:

			- \`"spam"\`
			- \`"ham"\`",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});

	it("should contain contextual documentation for delimited list", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			element: "any",
			attribute: "foo",
			value: " 2",
			allowed: {
				enum: [{ name: "a positive integer", pattern: /^\d+$/ }],
				list: ",",
			},
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "attribute-allowed-values",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "The \`<any>\` element does not allow the attribute \`foo\` to contain the token \`" 2"\`.

			Each \`","\`-separated token must match one of the following:

			- a positive integer",
			  "url": "https://html-validate.org/rules/attribute-allowed-values.html",
			}
		`);
	});
});
