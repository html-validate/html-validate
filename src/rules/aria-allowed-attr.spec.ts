import { describe, expect, it } from "@jest/globals";
import { type AriaVersion } from "../config";
import { HtmlValidate } from "../htmlvalidate";
import { processAttribute } from "../transform/mocks/attribute";
import { type RuleContext } from "./aria-allowed-attr";
import "html-validate/jest";

const htmlvalidate = new HtmlValidate({
	root: true,
	rules: { "aria-allowed-attr": "error" },
});

describe("rule aria-allowed-attr", () => {
	it("should not report error for element without aria attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div id="foo"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for global attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div aria-hidden="true"></div>
			<span aria-describedby="foo"></span>
			<input type="radio" aria-busy="true" />
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute is supported by implicit role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input type="checkbox" aria-required="true" />
			<input type="text" aria-invalid="true" />
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute is supported by explicit role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div role="checkbox" aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should fall back to implicit role when role attribute is empty", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div role=" " aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			> 1 | <div role=" " aria-checked="true"></div>
			    |               ^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report error when attribute is not supported by implicit role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			> 1 | <div aria-checked="true"></div>
			    |      ^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report error when attribute is not supported by explicit role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div role="button" aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-checked" is not supported on role "button" (aria-1.2) (aria-allowed-attr)
			> 1 | <div role="button" aria-checked="true"></div>
			    |                    ^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report each unsupported attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<span
			aria-valuenow="1"
			aria-hidden="true"
			aria-selected="true"
		></span>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-valuenow" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			  1 | <span
			> 2 | 			aria-valuenow="1"
			    | 			^^^^^^^^^^^^^
			  3 | 			aria-hidden="true"
			  4 | 			aria-selected="true"
			  5 | 		></span>
			Selector: span
			error: "aria-selected" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			  2 | 			aria-valuenow="1"
			  3 | 			aria-hidden="true"
			> 4 | 			aria-selected="true"
			    | 			^^^^^^^^^^^^^
			  5 | 		></span>
			Selector: span"
		`);
	});

	it("should handle uppercase attributes", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div ARIA-CHECKED="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			> 1 | <div ARIA-CHECKED="true"></div>
			    |      ^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report error regardless of attribute value", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div aria-checked="false"></div>
			<div aria-checked></div>
			<div dynamic-aria-checked="expr"></div>
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			  1 |
			> 2 | 			<div aria-checked="false"></div>
			    | 			     ^^^^^^^^^^^^
			  3 | 			<div aria-checked></div>
			  4 | 			<div dynamic-aria-checked="expr"></div>
			  5 |
			Selector: div:nth-child(1)
			error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			  1 |
			  2 | 			<div aria-checked="false"></div>
			> 3 | 			<div aria-checked></div>
			    | 			     ^^^^^^^^^^^^
			  4 | 			<div dynamic-aria-checked="expr"></div>
			  5 |
			Selector: div:nth-child(2)
			error: "aria-checked" is not supported on role "generic" (aria-1.2) (aria-allowed-attr)
			  2 | 			<div aria-checked="false"></div>
			  3 | 			<div aria-checked></div>
			> 4 | 			<div dynamic-aria-checked="expr"></div>
			    | 			     ^^^^^^^^^^^^^^^^^^^^
			  5 |
			Selector: div:nth-child(3)"
		`);
	});

	it("should not report error for aria-label or aria-labelledby", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div aria-label="foo"></div>
			<div aria-labelledby="foo"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for unknown aria attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div aria-foobar="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should use first defined role as fallback", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div role="invalid checkbox" aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when role is invalid or abstract", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div role="invalid" aria-checked="true"></div>
			<div role="widget" aria-checked="true"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when role is dynamic", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div dynamic-role="expr" aria-checked="true"></div>`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error when element has no role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<custom-element aria-checked="true"></custom-element>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should ignore attributes not defined in the configured ARIA version", async () => {
		expect.assertions(1);
		/* aria-braillelabel was added in 1.3 and is not supported on generic */
		const markup = /* HTML */ `<div aria-braillelabel="foo"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report attributes defined in ARIA 1.3", async () => {
		expect.assertions(1);
		const validator = new HtmlValidate({
			aria: "1.3",
			root: true,
			rules: { "aria-allowed-attr": "error" },
		});
		const markup = /* HTML */ `<div aria-braillelabel="foo"></div>`;
		const report = await validator.validateString(markup);
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-braillelabel" is not supported on role "generic" (aria-1.3) (aria-allowed-attr)
			> 1 | <div aria-braillelabel="foo"></div>
			    |      ^^^^^^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report attributes defined in ARIA latest", async () => {
		expect.assertions(1);
		const validator = new HtmlValidate({
			aria: "latest",
			root: true,
			rules: { "aria-allowed-attr": "error" },
		});
		const markup = /* HTML */ `<div aria-braillelabel="foo"></div>`;
		const report = await validator.validateString(markup);
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-braillelabel" is not supported on role "generic" (aria-latest) (aria-allowed-attr)
			> 1 | <div aria-braillelabel="foo"></div>
			    |      ^^^^^^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should contain documentation for implicit role", async () => {
		expect.assertions(2);
		const context: RuleContext = {
			attribute: "aria-checked",
			role: "generic",
			explicit: false,
			tagName: "div",
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "aria-allowed-attr",
			context,
		});
		expect(docs?.description).toMatchInlineSnapshot(`
			"The \`aria-checked\` attribute is not supported by the implicit [\`generic\`](https://www.w3.org/TR/wai-aria-1.2/#generic) role of \`<div>\` when configured with WAI-ARIA 1.2.

			Each WAI-ARIA role defines which states and properties it supports, see the [definition of \`aria-checked\`](https://www.w3.org/TR/wai-aria-1.2/#aria-checked) for the roles it can be used on.

			Either remove the attribute or use a role which supports \`aria-checked\`."
		`);
		expect(docs?.url).toMatchInlineSnapshot(
			`"https://html-validate.org/rules/aria-allowed-attr.html"`,
		);
	});

	it("should contain documentation for explicit role", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			attribute: "aria-checked",
			role: "button",
			explicit: true,
			tagName: "div",
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "aria-allowed-attr",
			context,
		});
		expect(docs?.description).toMatchInlineSnapshot(`
			"The \`aria-checked\` attribute is not supported by the [\`button\`](https://www.w3.org/TR/wai-aria-1.2/#button) role set with the \`role\` attribute when configured with WAI-ARIA 1.2.

			Each WAI-ARIA role defines which states and properties it supports, see the [definition of \`aria-checked\`](https://www.w3.org/TR/wai-aria-1.2/#aria-checked) for the roles it can be used on.

			Either remove the attribute or use a role which supports \`aria-checked\`."
		`);
	});

	it.each<[AriaVersion, string, string]>([
		["1.2", "WAI-ARIA 1.2", "https://www.w3.org/TR/wai-aria-1.2/"],
		["1.3", "WAI-ARIA 1.3", "https://www.w3.org/TR/wai-aria-1.3/"],
		["latest", "the latest WAI-ARIA editor's draft", "https://w3c.github.io/aria/"],
	])("should use the configured ARIA version %s in documentation", async (aria, title, url) => {
		expect.assertions(3);
		const validator = new HtmlValidate({
			aria,
			root: true,
			rules: { "aria-allowed-attr": "error" },
		});
		const context: RuleContext = {
			attribute: "aria-checked",
			role: "generic",
			explicit: false,
			tagName: "div",
		};
		const docs = await validator.getContextualDocumentation({
			ruleId: "aria-allowed-attr",
			context,
		});
		expect(docs?.description).toContain(`when configured with ${title}.`);
		expect(docs?.description).toContain(`(${url}#generic)`);
		expect(docs?.description).toContain(`(${url}#aria-checked)`);
	});
});
