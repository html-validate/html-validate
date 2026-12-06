import { describe, expect, it } from "@jest/globals";
import { type AriaVersion } from "../config";
import { HtmlValidate } from "../htmlvalidate";
import { processAttribute } from "../transform/mocks/attribute";
import { type RuleContext } from "./no-deprecated-aria-attr";
import "html-validate/jest";

const htmlvalidate = new HtmlValidate({
	root: true,
	rules: { "no-deprecated-aria-attr": "error" },
});

describe("rule no-deprecated-aria-attr", () => {
	it("should not report error for element without aria attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<input type="radio" id="foo" />`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attribute is not deprecated on role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input type="text" aria-invalid="true" />
			<input type="radio" aria-checked="true" />
			<div aria-hidden="true"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when attribute is deprecated on implicit role (ARIA 1.2)", async () => {
		expect.assertions(2);
		const validator = new HtmlValidate({
			aria: "1.2",
			root: true,
			rules: { "no-deprecated-aria-attr": "error" },
		});
		const markup = /* HTML */ `<input type="radio" aria-invalid="true" />`;
		const report = await validator.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-invalid="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
	});

	it("should report error when attribute is deprecated on implicit role (ARIA 1.3)", async () => {
		expect.assertions(2);
		const validator = new HtmlValidate({
			aria: "1.3",
			root: true,
			rules: { "no-deprecated-aria-attr": "error" },
		});
		const markup = /* HTML */ `<input type="radio" aria-invalid="true" />`;
		const report = await validator.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.3) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-invalid="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
	});

	it("should report error when attribute is deprecated on implicit role (ARIA latest)", async () => {
		expect.assertions(2);
		const validator = new HtmlValidate({
			aria: "latest",
			root: true,
			rules: { "no-deprecated-aria-attr": "error" },
		});
		const markup = /* HTML */ `<input type="radio" aria-invalid="true" />`;
		const report = await validator.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-latest) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-invalid="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
	});

	it("should report error with location of attribute", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<input type="radio" aria-invalid="true" />`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-invalid="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
	});

	it("should report error when attribute is deprecated on explicit role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div role="radio" aria-checked="false" aria-invalid="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <div role="radio" aria-checked="false" aria-invalid="true"></div>
			    |                                        ^^^^^^^^^^^^
			Selector: div"
		`);
	});

	it("should report error for deprecated property", async () => {
		expect.assertions(3);
		const markup = /* HTML */ `<input type="radio" aria-haspopup="true" />`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-haspopup" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-haspopup="true" />
			    |                     ^^^^^^^^^^^^^
			Selector: input"
		`);
		expect(report.results[0].messages[0].context).toEqual(
			expect.objectContaining({ kind: "property" }),
		);
	});

	it("should report error for deprecated state", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<input type="radio" aria-invalid="true" />`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <input type="radio" aria-invalid="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
		expect(report.results[0].messages[0].context).toEqual(
			expect.objectContaining({ kind: "state" }),
		);
	});

	it("should report error regardless of attribute value", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input type="radio" aria-invalid="false" />
			<input type="radio" aria-invalid />
			<input type="radio" dynamic-aria-invalid="expr" />
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			  1 |
			> 2 | 			<input type="radio" aria-invalid="false" />
			    | 			                    ^^^^^^^^^^^^
			  3 | 			<input type="radio" aria-invalid />
			  4 | 			<input type="radio" dynamic-aria-invalid="expr" />
			  5 |
			Selector: input:nth-child(1)
			error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			  1 |
			  2 | 			<input type="radio" aria-invalid="false" />
			> 3 | 			<input type="radio" aria-invalid />
			    | 			                    ^^^^^^^^^^^^
			  4 | 			<input type="radio" dynamic-aria-invalid="expr" />
			  5 |
			Selector: input:nth-child(2)
			error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			  2 | 			<input type="radio" aria-invalid="false" />
			  3 | 			<input type="radio" aria-invalid />
			> 4 | 			<input type="radio" dynamic-aria-invalid="expr" />
			    | 			                    ^^^^^^^^^^^^^^^^^^^^
			  5 |
			Selector: input:nth-child(3)"
		`);
	});

	it("should handle uppercase attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<input type="radio" ARIA-INVALID="true" />`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toMatchInlineCodeframe(`
			"error: "aria-invalid" is deprecated on role "radio" (aria-1.2) (no-deprecated-aria-attr)
			> 1 | <input type="radio" ARIA-INVALID="true" />
			    |                     ^^^^^^^^^^^^
			Selector: input"
		`);
	});

	it("should not report error for unsupported or unknown attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div aria-checked="true"></div>
			<div aria-foobar="true"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should use first defined role as fallback", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div role="invalid textbox" aria-invalid="true"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when role is invalid, abstract or dynamic", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<input type="radio" role="invalid" aria-invalid="true" />
			<input type="radio" role="widget" aria-invalid="true" />
			<input type="radio" dynamic-role="expr" aria-invalid="true" />
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error when element has no role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<custom-element aria-invalid="true"></custom-element>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should contain documentation for implicit role", async () => {
		expect.assertions(2);
		const context: RuleContext = {
			attribute: "aria-invalid",
			kind: "state",
			role: "radio",
			explicit: false,
			tagName: "input",
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "no-deprecated-aria-attr",
			context,
		});
		expect(docs?.description).toMatchInlineSnapshot(`
			"The \`aria-invalid\` state is deprecated on the implicit [\`radio\`](https://www.w3.org/TR/wai-aria-1.2/#radio) role of \`<input>\` when configured with WAI-ARIA 1.2.

			The role definition marks \`aria-invalid\` as deprecated on this role, see the [definition of \`aria-invalid\`](https://www.w3.org/TR/wai-aria-1.2/#aria-invalid) for the roles it is intended for.
			[Deprecated](https://www.w3.org/TR/wai-aria-1.2/#deprecated) features are still supported by user agents but should not be used by authors.

			Either remove the attribute or use a role where \`aria-invalid\` is not deprecated."
		`);
		expect(docs?.url).toMatchInlineSnapshot(
			`"https://html-validate.org/rules/no-deprecated-aria-attr.html"`,
		);
	});

	it("should contain documentation for explicit role", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			attribute: "aria-haspopup",
			kind: "property",
			role: "radio",
			explicit: true,
			tagName: "div",
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "no-deprecated-aria-attr",
			context,
		});
		expect(docs?.description).toMatchInlineSnapshot(`
			"The \`aria-haspopup\` property is deprecated on the [\`radio\`](https://www.w3.org/TR/wai-aria-1.2/#radio) role set with the \`role\` attribute when configured with WAI-ARIA 1.2.

			The role definition marks \`aria-haspopup\` as deprecated on this role, see the [definition of \`aria-haspopup\`](https://www.w3.org/TR/wai-aria-1.2/#aria-haspopup) for the roles it is intended for.
			[Deprecated](https://www.w3.org/TR/wai-aria-1.2/#deprecated) features are still supported by user agents but should not be used by authors.

			Either remove the attribute or use a role where \`aria-haspopup\` is not deprecated."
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
			rules: { "no-deprecated-aria-attr": "error" },
		});
		const context: RuleContext = {
			attribute: "aria-invalid",
			kind: "state",
			role: "radio",
			explicit: false,
			tagName: "input",
		};
		const docs = await validator.getContextualDocumentation({
			ruleId: "no-deprecated-aria-attr",
			context,
		});
		expect(docs?.description).toContain(`when configured with ${title}.`);
		expect(docs?.description).toContain(`(${url}#radio)`);
		expect(docs?.description).toContain(`(${url}#aria-invalid)`);
	});
});
