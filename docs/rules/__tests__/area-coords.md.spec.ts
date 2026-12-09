import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../../../src/htmlvalidate";

const markup: Record<string, string> = {};
markup["incorrect"] = `<map name="imagemap">
  <area shape="circle" coords="50,50" href="circle.html" alt="Circle" />
  <area shape="poly" coords="0,0,100,0,50" href="poly.html" alt="Polygon" />
  <area coords="0,0,100" href="rect.html" alt="Rectangle" />
  <area shape="circle" coords="50,50,-25" href="circle.html" alt="Circle" />
  <area coords="100,0,0,100" href="rect.html" alt="Rectangle" />
</map>`;
markup["correct"] = `<map name="imagemap">
  <area shape="circle" coords="50,50,25" href="circle.html" alt="Circle" />
  <area shape="poly" coords="0,0,100,0,50,100" href="poly.html" alt="Polygon" />
  <area coords="0,0,100,100" href="rect.html" alt="Rectangle" />
</map>`;

describe("docs/rules/area-coords.md", () => {
	it("inline validation: incorrect", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"area-coords":"error"}});
		const report = await htmlvalidate.validateString(markup["incorrect"]);
		expect(report.results).toMatchSnapshot();
	});

	it("inline validation: correct", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({"rules":{"area-coords":"error"}});
		const report = await htmlvalidate.validateString(markup["correct"]);
		expect(report.results).toMatchSnapshot();
	});
});
