import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<input required="" />

<input required="required" />`;
markup["correct"] = `<input required />`;
markup["ignore-case-disabled"] = `<input required="REQUIRED" />`;
markup["ignore-case-enabled"] = `<input required="REQUIRED" />`;

describe("docs/rules/attribute-boolean-style.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-boolean-style":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-boolean-style":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: ignore-case-disabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-boolean-style":["error",{"style":"name"}]}});
		const report = await htmlvalidate.validateString(markup["ignore-case-disabled"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: ignore-case-enabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"attribute-boolean-style":["error",{"style":"name","ignoreCase":true}]}});
		const report = await htmlvalidate.validateString(markup["ignore-case-enabled"]);
		expect(report.results).toMatchSnapshot();
	});
});
