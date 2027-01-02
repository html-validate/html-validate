import { beforeAll, describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import "html-validate/jest";

/* Byte-Order-Mark */
const BOM = "\u{FEFF}";

describe("rule no-utf8-bom", () => {
	let htmlvalidate: HtmlValidate;

	beforeAll(() => {
		htmlvalidate = new HtmlValidate({
			rules: { "no-utf8-bom": ["error"] },
		});
	});

	it("should not report when no BOM is included", async () => {
		expect.assertions(1);
		const markup = "<p>lorem ipsum</p>";
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when BOM is present elsewhere", async () => {
		expect.assertions(1);
		const markup = `<p>lorem${BOM}ipsum</p>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error file starts with UTF-8 BOM", async () => {
		expect.assertions(2);
		const markup = `${BOM}<p>lorem ipsum</p>`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: File should be saved without UTF-8 BOM (no-utf8-bom)
			> 1 | ${BOM}<p>lorem ipsum</p>
			    | ^
			Selector: -"
		`);
	});

	it("should contain documentation", async () => {
		expect.assertions(1);
		const docs = await htmlvalidate.getContextualDocumentation({ ruleId: "no-utf8-bom" });
		expect(docs).toMatchSnapshot();
	});

	describe("autofix", () => {
		it("should remove the BOM", async () => {
			expect.assertions(1);
			const markup = `${BOM}<p>lorem ipsum</p>`;
			const report = await htmlvalidate.validateString(markup);
			const [message] = report.results[0].messages;
			const result = await htmlvalidate.autofix(message.fix!);
			expect(result).toBe("<p>lorem ipsum</p>");
		});
	});
});
