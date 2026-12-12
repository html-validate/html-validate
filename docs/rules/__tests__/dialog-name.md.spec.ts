import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<div role="dialog">
  <h1>Dialog title</h1>
</div>

<dialog open>
  <h1>Dialog title</h1>
</dialog>`;
markup["correct"] = `<div role="dialog" aria-labelledby="dialog-title">
  <h1 id="dialog-title">Dialog title</h1>
</div>

<dialog open aria-label="Dialog title">
  <p>Dialog content</p>
</dialog>`;
markup["allow-title-disabled"] = `<dialog open title="Dialog title">
  <p>Dialog content</p>
</dialog>`;
markup["allow-title-enabled"] = `<dialog open title="Dialog title">
  <p>Dialog content</p>
</dialog>`;

describe("docs/rules/dialog-name.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"dialog-name":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"dialog-name":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: allow-title-disabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"dialog-name":["error",{"allowTitle":false}]}});
		const report = await htmlvalidate.validateString(markup["allow-title-disabled"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: allow-title-enabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"dialog-name":["error",{"allowTitle":true}]}});
		const report = await htmlvalidate.validateString(markup["allow-title-enabled"]);
		expect(report.results).toMatchSnapshot();
	});
});
