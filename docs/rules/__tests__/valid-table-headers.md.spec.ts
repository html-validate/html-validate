import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<table>
  <tr>
    <th id="other-table">Projects</th>
  </tr>
</table>
<table>
  <tr>
    <td><span id="not-header">Objective</span></td>
  </tr>
  <tr>
    <td id="self" headers="other-table not-header self">15%</td>
  </tr>
</table>`;
markup["correct"] = `<table>
  <tr>
    <th id="projects">Projects</th>
    <th id="objective">Objective</th>
  </tr>
  <tr>
    <td headers="projects">15%</td>
    <td headers="objective">10%</td>
  </tr>
</table>`;

describe("docs/rules/valid-table-headers.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"valid-table-headers":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"valid-table-headers":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});
});
