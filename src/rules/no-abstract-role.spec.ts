import { describe, expect, it } from "@jest/globals";
import { type AriaVersion } from "../config";
import { HtmlValidate } from "../htmlvalidate";
import { processAttribute } from "../transform/mocks/attribute";
import "html-validate/jest";

const htmlvalidate = new HtmlValidate({
	root: true,
	rules: { "no-abstract-role": "error" },
});

describe("rule no-abstract-role", () => {
	it("should not report error for other attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div foo="command"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when role isn't abstract", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div role="grid"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when using multiple roles", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div role="invalid something grid"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dynamic attributes", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `<div dynamic-role="widget"></div>`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should report error when role is abstract", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div role="input"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Role "input" is abstract and must not be used (no-abstract-role)
			> 1 | <div role="input"></div>
			    |            ^^^^^
			Selector: div"
		`);
	});

	it("should report error for each abstract role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `<div role="window none widget"></div>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Role "window" is abstract and must not be used (no-abstract-role)
			> 1 | <div role="window none widget"></div>
			    |            ^^^^^^
			Selector: div
			error: Role "widget" is abstract and must not be used (no-abstract-role)
			> 1 | <div role="window none widget"></div>
			    |                        ^^^^^^
			Selector: div"
		`);
	});

	it("should contain documentation", async () => {
		expect.assertions(2);
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "no-abstract-role",
			context: { role: "landmark" },
		});
		expect(docs?.description).toMatchInlineSnapshot(`
			"Role \`"landmark"\` is abstract and must not be used.

			The configured WAI-ARIA version (1.2) defines a list of [abstract roles](https://www.w3.org/TR/wai-aria-1.2/#abstract_roles) which cannot be used by authors:

			- \`"command"\`
			- \`"composite"\`
			- \`"input"\`
			- \`"landmark"\`
			- \`"range"\`
			- \`"roletype"\`
			- \`"section"\`
			- \`"sectionhead"\`
			- \`"select"\`
			- \`"structure"\`
			- \`"widget"\`
			- \`"window"\`

			Use one of the defined subclass roles for \`"landmark"\` instead."
		`);
		expect(docs?.url).toMatchInlineSnapshot(
			`"https://html-validate.org/rules/no-abstract-role.html"`,
		);
	});

	it("should report error for WAI-ARIA validator test-file", async () => {
		expect.assertions(1);
		const report = await htmlvalidate.validateFile(
			"test-files/wai-aria/abstract-roles-prohibited.html",
		);
		expect(report).toMatchInlineCodeframe(`
		"error: Role "command" is abstract and must not be used (no-abstract-role)
		   8 |     ROLES: https://www.w3.org/TR/wai-aria-1.2/#abstract_roles
		   9 |     -->
		> 10 |     <div role="command" id="abstract-role-command">command</div>
		     |                ^^^^^^^
		  11 |     <div role="composite" id="abstract-role-composite">composite</div>
		  12 |     <div role="input" id="abstract-role-input">input</div>
		  13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		Selector: #abstract-role-command
		error: Role "composite" is abstract and must not be used (no-abstract-role)
		   9 |     -->
		  10 |     <div role="command" id="abstract-role-command">command</div>
		> 11 |     <div role="composite" id="abstract-role-composite">composite</div>
		     |                ^^^^^^^^^
		  12 |     <div role="input" id="abstract-role-input">input</div>
		  13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		  14 |     <div role="range" id="abstract-role-range">range</div>
		Selector: #abstract-role-composite
		error: Role "input" is abstract and must not be used (no-abstract-role)
		  10 |     <div role="command" id="abstract-role-command">command</div>
		  11 |     <div role="composite" id="abstract-role-composite">composite</div>
		> 12 |     <div role="input" id="abstract-role-input">input</div>
		     |                ^^^^^
		  13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		  14 |     <div role="range" id="abstract-role-range">range</div>
		  15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		Selector: #abstract-role-input
		error: Role "landmark" is abstract and must not be used (no-abstract-role)
		  11 |     <div role="composite" id="abstract-role-composite">composite</div>
		  12 |     <div role="input" id="abstract-role-input">input</div>
		> 13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		     |                ^^^^^^^^
		  14 |     <div role="range" id="abstract-role-range">range</div>
		  15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		  16 |     <div role="section" id="abstract-role-section">section</div>
		Selector: #abstract-role-landmark
		error: Role "range" is abstract and must not be used (no-abstract-role)
		  12 |     <div role="input" id="abstract-role-input">input</div>
		  13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		> 14 |     <div role="range" id="abstract-role-range">range</div>
		     |                ^^^^^
		  15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		  16 |     <div role="section" id="abstract-role-section">section</div>
		  17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		Selector: #abstract-role-range
		error: Role "roletype" is abstract and must not be used (no-abstract-role)
		  13 |     <div role="landmark" id="abstract-role-landmark">landmark</div>
		  14 |     <div role="range" id="abstract-role-range">range</div>
		> 15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		     |                ^^^^^^^^
		  16 |     <div role="section" id="abstract-role-section">section</div>
		  17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		  18 |     <div role="select" id="abstract-role-select">select</div>
		Selector: #abstract-role-roletype
		error: Role "section" is abstract and must not be used (no-abstract-role)
		  14 |     <div role="range" id="abstract-role-range">range</div>
		  15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		> 16 |     <div role="section" id="abstract-role-section">section</div>
		     |                ^^^^^^^
		  17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		  18 |     <div role="select" id="abstract-role-select">select</div>
		  19 |     <div role="structure" id="abstract-role-structure">structure</div>
		Selector: #abstract-role-section
		error: Role "sectionhead" is abstract and must not be used (no-abstract-role)
		  15 |     <div role="roletype" id="abstract-role-roletype">roletype</div>
		  16 |     <div role="section" id="abstract-role-section">section</div>
		> 17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		     |                ^^^^^^^^^^^
		  18 |     <div role="select" id="abstract-role-select">select</div>
		  19 |     <div role="structure" id="abstract-role-structure">structure</div>
		  20 |     <div role="widget" id="abstract-role-widget">widget</div>
		Selector: #abstract-role-sectionhead
		error: Role "select" is abstract and must not be used (no-abstract-role)
		  16 |     <div role="section" id="abstract-role-section">section</div>
		  17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		> 18 |     <div role="select" id="abstract-role-select">select</div>
		     |                ^^^^^^
		  19 |     <div role="structure" id="abstract-role-structure">structure</div>
		  20 |     <div role="widget" id="abstract-role-widget">widget</div>
		  21 |     <div role="window" id="abstract-role-window">window</div>
		Selector: #abstract-role-select
		error: Role "structure" is abstract and must not be used (no-abstract-role)
		  17 |     <div role="sectionhead" id="abstract-role-sectionhead">sectionhead</div>
		  18 |     <div role="select" id="abstract-role-select">select</div>
		> 19 |     <div role="structure" id="abstract-role-structure">structure</div>
		     |                ^^^^^^^^^
		  20 |     <div role="widget" id="abstract-role-widget">widget</div>
		  21 |     <div role="window" id="abstract-role-window">window</div>
		  22 |   </body>
		Selector: #abstract-role-structure
		error: Role "widget" is abstract and must not be used (no-abstract-role)
		  18 |     <div role="select" id="abstract-role-select">select</div>
		  19 |     <div role="structure" id="abstract-role-structure">structure</div>
		> 20 |     <div role="widget" id="abstract-role-widget">widget</div>
		     |                ^^^^^^
		  21 |     <div role="window" id="abstract-role-window">window</div>
		  22 |   </body>
		  23 | </html>
		Selector: #abstract-role-widget
		error: Role "window" is abstract and must not be used (no-abstract-role)
		  19 |     <div role="structure" id="abstract-role-structure">structure</div>
		  20 |     <div role="widget" id="abstract-role-widget">widget</div>
		> 21 |     <div role="window" id="abstract-role-window">window</div>
		     |                ^^^^^^
		  22 |   </body>
		  23 | </html>
		  24 |
		Selector: #abstract-role-window"
	`);
	});

	it.each<[AriaVersion, string]>([
		["1.2", "https://www.w3.org/TR/wai-aria-1.2/#abstract_roles"],
		["1.3", "https://www.w3.org/TR/wai-aria-1.3/#abstract_roles"],
		["latest", "https://w3c.github.io/aria/#abstract_roles"],
	])("should use the configured ARIA version %s in documentation", async (ariaVersion, url) => {
		expect.assertions(2);
		const validator = new HtmlValidate({
			aria: ariaVersion,
			root: true,
			rules: { "no-abstract-role": "error" },
		});
		const docs = await validator.getContextualDocumentation({
			ruleId: "no-abstract-role",
			context: { role: "landmark" },
		});
		expect(docs?.description).toContain(`The configured WAI-ARIA version (${ariaVersion})`);
		expect(docs?.description).toContain(`[abstract roles](${url})`);
	});
});
