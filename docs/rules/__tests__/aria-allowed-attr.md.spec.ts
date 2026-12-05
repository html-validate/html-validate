import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<div aria-checked="true">Lorem ipsum</div>
<div role="button" aria-checked="true">Lorem ipsum</div>`;
markup["correct"] = `<div role="checkbox" aria-checked="true">Lorem ipsum</div>
<div role="button" aria-pressed="true">Lorem ipsum</div>
<div aria-hidden="true">Lorem ipsum</div>`;

describe("docs/rules/aria-allowed-attr.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"aria-allowed-attr":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"aria-allowed-attr":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});
});
