import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<a href>...</a>

<input type="foobar" />

<link rel="stylesheet" href="style.css" blocking="render foobar" />`;
markup["correct"] = `<a href="page.html">...</a>

<input type="text" />

<link rel="stylesheet" href="style.css" blocking="render" />

<a href="#" accesskey="&amp;">...</a>`;

describe("docs/rules/attribute-allowed-values.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-allowed-values":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-allowed-values":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});
});
