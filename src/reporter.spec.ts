import { getAriaData } from "@html-validate/w3c-data/aria";
import { describe, expect, it, jest } from "@jest/globals";
import { applyFix, createAutofix } from "./autofix";
import { Severity } from "./config";
import { type Source } from "./context";
import { HtmlElement } from "./dom";
import { type ErrorFixer } from "./error-fixer";
import { type DeferredMessage, type Result, Reporter } from "./reporter";

const aria = getAriaData("1.2");

describe("Reporter", () => {
	describe("add()", () => {
		it("should keep fix callback if present", () => {
			expect.assertions(1);
			const fix = jest.fn<() => void>();
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule: {
					name: "mock-rule",
					documentation() {
						return null;
					},
				},
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location: {
					filename: "mock-file.html",
					line: 1,
					column: 1,
					size: 1,
					offset: 0,
				},
				fix,
			});
			const report = reporter.save();
			const message = report.results[0].messages[0];
			expect(message.fix).toBeInstanceOf(Function);
		});

		it("should keep suggestion callbacks if present", () => {
			expect.assertions(1);
			const fix = jest.fn<() => void>();
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule: {
					name: "mock-rule",
					documentation() {
						return null;
					},
				},
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location: {
					filename: "mock-file.html",
					line: 1,
					column: 1,
					size: 1,
					offset: 0,
				},
				suggestions: [
					{
						message: "mock suggestion",
						fix,
					},
				],
			});
			const report = reporter.save();
			const message = report.results[0].messages[0];
			expect(message.suggestions?.[0].fix).toBeInstanceOf(Function);
		});

		it("should handle omitted fix", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule: {
					name: "mock-rule",
					documentation() {
						return null;
					},
				},
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location: {
					filename: "mock-file.html",
					line: 1,
					column: 1,
					size: 1,
					offset: 0,
				},
			});
			const report = reporter.save();
			const message = report.results[0].messages[0];
			expect(message.fix).toBeUndefined();
		});

		it("should handle omitted suggestions", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule: {
					name: "mock-rule",
					documentation() {
						return null;
					},
				},
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location: {
					filename: "mock-file.html",
					line: 1,
					column: 1,
					size: 1,
					offset: 0,
				},
			});
			const report = reporter.save();
			const message = report.results[0].messages[0];
			expect(message.suggestions).toBeUndefined();
		});
	});

	describe("related", () => {
		const rule = {
			name: "mock-rule",
			documentation() {
				return null;
			},
		};
		const location = {
			filename: "mock-file.html",
			line: 1,
			column: 1,
			size: 1,
			offset: 0,
		};

		function createNode(selector: string | null): HtmlElement {
			const node = HtmlElement.createElement("div", location, { aria });
			jest.spyOn(node, "generateSelector").mockReturnValue(selector);
			return node;
		}

		it("should default to empty array if omitted from add()", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule,
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location,
			});
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([]);
		});

		it("should default to empty array if null in add()", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule,
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location,
				related: null,
			});
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([]);
		});

		it("should default to empty array if omitted from addManual()", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.addManual("foo.html", createMessage("error"));
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([]);
		});

		it("should resolve selectors from related nodes in order", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule,
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location,
				related: [
					{ kind: "element", node: createNode("#foo") },
					{ kind: "element", node: createNode("div > p") },
				],
			});
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([
				{ kind: "element", selector: "#foo" },
				{ kind: "element", selector: "div > p" },
			]);
		});

		it("should use null selector for null node or when no selector is possible", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.add<undefined>({
				rule,
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location,
				related: [
					{ kind: "element", node: null },
					{ kind: "element", node: createNode(null) },
				],
			});
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([
				{ kind: "element", selector: null },
				{ kind: "element", selector: null },
			]);
		});

		it("should defer selector generation until save()", () => {
			expect.assertions(3);
			const reporter = new Reporter();
			const node = createNode("#foo");
			reporter.add<undefined>({
				rule,
				node: null,
				message: "lorem ipsum",
				severity: Severity.ERROR,
				context: undefined,
				location,
				related: [{ kind: "element", node }],
			});
			expect(node.generateSelector).not.toHaveBeenCalled();
			reporter.save();
			expect(node.generateSelector).toHaveBeenCalledTimes(1);
			expect(reporter.save().results[0].messages[0].related).toEqual([
				{ kind: "element", selector: "#foo" },
			]);
		});

		it("should resolve deferred selectors from addManual()", () => {
			expect.assertions(1);
			const reporter = new Reporter();
			reporter.addManual("foo.html", {
				...createMessage("error"),
				related: [{ kind: "element", selector: () => "#bar" }],
			});
			const message = reporter.save().results[0].messages[0];
			expect(message.related).toEqual([{ kind: "element", selector: "#bar" }]);
		});
	});

	describe("merge()", () => {
		it("should set valid only if all reports are valid", () => {
			expect.assertions(3);
			const none = Reporter.merge([
				{
					valid: false,
					results: [],
					errorCount: 1,
					warningCount: 2,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
				{
					valid: false,
					results: [],
					errorCount: 3,
					warningCount: 4,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
			]);
			const one = Reporter.merge([
				{
					valid: true,
					results: [],
					errorCount: 0,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
				{
					valid: false,
					results: [],
					errorCount: 1,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
			]);
			const all = Reporter.merge([
				{
					valid: true,
					results: [],
					errorCount: 0,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
				{
					valid: true,
					results: [],
					errorCount: 0,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
			]);
			expect(none.valid).toBeFalsy();
			expect(one.valid).toBeFalsy();
			expect(all.valid).toBeTruthy();
		});

		it("should merge and group messages by filename", () => {
			expect.assertions(13);
			const merged = Reporter.merge([
				{
					valid: false,
					results: [createResult("foo", ["fred", "barney"]), createResult("bar", ["spam"])],
					errorCount: 3,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
				{
					valid: false,
					results: [createResult("foo", ["wilma"])],
					errorCount: 1,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				},
			]);
			expect(merged.results).toHaveLength(2);
			expect(merged.results[0].filePath).toBe("foo");
			expect(merged.results[0].messages.map((x) => x.message)).toEqual(["fred", "barney", "wilma"]);
			expect(merged.results[0].errorCount).toBe(3);
			expect(merged.results[0].fixableErrorCount).toBe(3);
			expect(merged.results[1].filePath).toBe("bar");
			expect(merged.results[1].messages.map((x) => x.message)).toEqual(["spam"]);
			expect(merged.results[1].errorCount).toBe(1);
			expect(merged.results[1].fixableErrorCount).toBe(1);
			expect(merged.errorCount).toBe(4);
			expect(merged.fixableErrorCount).toBe(4);
			expect(merged.warningCount).toBe(0);
			expect(merged.fixableWarningCount).toBe(0);
		});

		it("should handle promise with results", async () => {
			expect.assertions(3);
			const merged = await Reporter.merge(
				Promise.resolve([
					{
						valid: false,
						results: [createResult("foo", ["fred", "barney"])],
						errorCount: 1,
						warningCount: 0,
						fixableErrorCount: 0,
						fixableWarningCount: 0,
					},
					{
						valid: true,
						results: [createResult("bar", ["wilma"])],
						errorCount: 0,
						warningCount: 1,
						fixableErrorCount: 0,
						fixableWarningCount: 0,
					},
				]),
			);
			expect(merged.valid).toBeFalsy();
			expect(merged.results[0].filePath).toBe("foo");
			expect(merged.results[1].filePath).toBe("bar");
		});

		it("should handle array of promises", async () => {
			expect.assertions(3);
			const merged = await Reporter.merge([
				Promise.resolve({
					valid: false,
					results: [createResult("foo", ["fred", "barney"])],
					errorCount: 1,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				}),
				Promise.resolve({
					valid: true,
					results: [createResult("bar", ["wilma"])],
					errorCount: 0,
					warningCount: 1,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
				}),
			]);
			expect(merged.valid).toBeFalsy();
			expect(merged.results[0].filePath).toBe("foo");
			expect(merged.results[1].filePath).toBe("bar");
		});

		it("should handle empty array", () => {
			expect.assertions(1);
			const merged = Reporter.merge([]);
			expect(merged.results).toHaveLength(0);
		});
	});

	describe("save()", () => {
		it("should set valid to true if there are no errors", () => {
			expect.assertions(1);
			const report = new Reporter();
			expect(report.save().valid).toBeTruthy();
		});

		it("should set valid to true if there are only warnings", () => {
			expect.assertions(1);
			const report = new Reporter();
			report.addManual("filename", createMessage("warning", 1));
			expect(report.save().valid).toBeTruthy();
		});

		it("should set valid to false if there are any errors", () => {
			expect.assertions(1);
			const report = new Reporter();
			report.addManual("filename", createMessage("error", 2));
			expect(report.save().valid).toBeFalsy();
		});

		it("should set results", () => {
			expect.assertions(1);
			const report = new Reporter();
			report.addManual("foo.html", createMessage("error", 2));
			report.addManual("foo.html", createMessage("warning", 1));
			report.addManual("bar.html", createMessage("another error", 2));
			expect(report.save().results).toEqual([
				{
					filePath: "foo.html",
					errorCount: 1,
					warningCount: 1,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
					messages: [
						{
							offset: 0,
							line: 1,
							column: 1,
							size: 1,
							ruleId: "mock",
							severity: 2,
							message: "error",
							selector: null,
							related: [],
						},
						{
							offset: 0,
							line: 1,
							column: 1,
							size: 1,
							ruleId: "mock",
							severity: 1,
							message: "warning",
							selector: null,
							related: [],
						},
					],
					source: null,
				},
				{
					filePath: "bar.html",
					errorCount: 1,
					warningCount: 0,
					fixableErrorCount: 0,
					fixableWarningCount: 0,
					messages: [
						{
							offset: 0,
							line: 1,
							column: 1,
							size: 1,
							ruleId: "mock",
							severity: 2,
							message: "another error",
							selector: null,
							related: [],
						},
					],
					source: null,
				},
			]);
		});

		it("should sort results", () => {
			expect.assertions(1);
			const report = new Reporter();
			report.addManual("foo.html", {
				ruleId: "mock",
				severity: 2,
				message: "c",
				offset: 3,
				line: 2,
				column: 1,
				size: 1,
				selector: () => null,
			});
			report.addManual("foo.html", {
				ruleId: "mock",
				severity: 2,
				message: "b",
				offset: 1,
				line: 1,
				column: 2,
				size: 1,
				selector: () => null,
			});
			report.addManual("foo.html", {
				ruleId: "mock",
				severity: 2,
				message: "a",
				offset: 0,
				line: 1,
				column: 1,
				size: 1,
				selector: () => null,
			});
			expect(report.save().results).toEqual([
				expect.objectContaining({
					filePath: "foo.html",
					messages: [
						expect.objectContaining({ message: "a" }),
						expect.objectContaining({ message: "b" }),
						expect.objectContaining({ message: "c" }),
					],
				}),
			]);
		});

		it("should map filenames to sources", () => {
			expect.assertions(1);
			const report = new Reporter();
			const sources: Source[] = [
				{
					filename: "foo.html",
					data: "<foo></foo>",
					line: 1,
					column: 1,
					offset: 0,
				},
				{
					filename: "bar.html",
					data: "transformed",
					originalData: "<bar></bar>",
					line: 1,
					column: 1,
					offset: 0,
				},
			];
			report.addManual("foo.html", createMessage("error", 1));
			report.addManual("bar.html", createMessage("error", 2));
			expect(report.save(sources).results).toEqual([
				expect.objectContaining({
					filePath: "foo.html",
					source: "<foo></foo>",
				}),
				expect.objectContaining({
					filePath: "bar.html",
					source: "<bar></bar>",
				}),
			]);
		});

		it("should bind fix callback to the matched source text", async () => {
			expect.assertions(1);
			const report = new Reporter();
			const sources: Source[] = [
				{
					filename: "foo.html",
					data: "<foo bar></foo>",
					line: 1,
					column: 1,
					offset: 0,
				},
			];
			const fix = (fixer: ErrorFixer): void => {
				fixer.replaceText({ filename: "foo.html", offset: 5, line: 1, column: 6, size: 3 }, "baz");
			};
			report.addManual("foo.html", { ...createMessage("error", 2), fix });
			const message = report.save(sources).results[0].messages[0];
			const patched = await applyFix(message.fix!);
			expect(patched).toBe("<foo baz></foo>");
		});

		it("should bind fix callback to originalData when transformed", async () => {
			expect.assertions(1);
			const report = new Reporter();
			const sources: Source[] = [
				{
					filename: "bar.html",
					data: "transformed",
					originalData: "<bar baz></bar>",
					line: 1,
					column: 1,
					offset: 0,
				},
			];
			const fix = (fixer: ErrorFixer): void => {
				fixer.replaceText({ filename: "bar.html", offset: 5, line: 1, column: 6, size: 3 }, "qux");
			};
			report.addManual("bar.html", { ...createMessage("error", 2), fix });
			const message = report.save(sources).results[0].messages[0];
			const patched = await applyFix(message.fix!);
			expect(patched).toBe("<bar qux></bar>");
		});

		it("should bind suggestion callbacks to the matched source text", async () => {
			expect.assertions(1);
			const report = new Reporter();
			const sources: Source[] = [
				{
					filename: "foo.html",
					data: "<foo bar></foo>",
					line: 1,
					column: 1,
					offset: 0,
				},
			];
			const suggestions = [
				{
					message: "use baz instead",
					fix: (fixer: ErrorFixer): void => {
						fixer.replaceText(
							{ filename: "foo.html", offset: 5, line: 1, column: 6, size: 3 },
							"baz",
						);
					},
				},
			];
			report.addManual("foo.html", { ...createMessage("error", 2), suggestions });
			const message = report.save(sources).results[0].messages[0];
			const patched = await applyFix(message.suggestions![0].fix);
			expect(patched).toBe("<foo baz></foo>");
		});

		it("should preserve fix callback through freeze", () => {
			expect.assertions(1);
			const report = new Reporter();
			const fix = (): void => {
				/* do nothing */
			};
			report.addManual("foo.html", { ...createMessage("error", 2), fix });
			const { results } = report.save();
			expect(results[0].messages).toEqual([
				expect.objectContaining({ message: "error", fix: expect.any(Function) }),
			]);
		});

		it("should preserve suggestions through freeze", () => {
			expect.assertions(1);
			const report = new Reporter();
			const suggestions = [
				{
					message: "use bar instead",
					fix: (): void => {
						/* do nothing */
					},
				},
			];
			report.addManual("foo.html", { ...createMessage("error", 2), suggestions });
			const { results } = report.save();
			expect(results[0].messages).toEqual([
				expect.objectContaining({
					message: "error",
					suggestions: [{ message: "use bar instead", fix: expect.any(Function) }],
				}),
			]);
		});
	});
});

function createResult(filename: string, messages: string[]): Result {
	return {
		filePath: filename,
		messages: messages.map((cur) => {
			const msg = createMessage(cur);
			return {
				...msg,
				selector: msg.selector(),
				related: [],
				suggestions: undefined,
				fix: createAutofix("", () => {
					/* do nothing */
				}),
			};
		}),
		errorCount: messages.length,
		warningCount: 0,
		fixableErrorCount: messages.length,
		fixableWarningCount: 0,
		source: null,
	};
}

function createMessage(message: string, severity: number = 2): DeferredMessage {
	return {
		ruleId: "mock",
		severity,
		message,
		offset: 0,
		line: 1,
		column: 1,
		size: 1,
		selector: () => null,
	};
}
