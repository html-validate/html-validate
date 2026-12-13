import { beforeEach, describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import "html-validate/jest";
import { type RuleContext } from "./unrecognized-char-ref";

describe("rule unrecognized-char-ref", () => {
	let htmlvalidate: HtmlValidate;

	beforeEach(() => {
		htmlvalidate = new HtmlValidate({
			rules: { "unrecognized-char-ref": "error" },
		});
	});

	describe("text content", () => {
		it("should not report error for valid character reference", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>&amp;</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for raw ampersand", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>&</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for plain text with ampersand that is not an entity name", async () => {
			expect.assertions(1);
			/* “&c.” (abbreviation “etc.”) and “&A” (as in “Q&A”) are not entity names */
			const markup = /* HTML */ ` <p>quality &c. — Q&A</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for <script>", async () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<script>
					const url = "example.net/foo?bar=1&baz=2";
				</script>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for <style>", async () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<style>
					main {
						&foo {
							color: hotpink;
						}
					}
				</style>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when for invalid character reference", async () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<p>&spam;</p>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Unrecognized character reference "&spam;" (unrecognized-char-ref)
				  1 |
				> 2 | 				<p>&spam;</p>
				    | 				   ^^^^^^
				  3 |
				Selector: p"
			`);
		});

		it("should handle multiple entities", async () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<p>&foo; &bar; &baz;</p>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Unrecognized character reference "&foo;" (unrecognized-char-ref)
				  1 |
				> 2 | 				<p>&foo; &bar; &baz;</p>
				    | 				   ^^^^^
				  3 |
				Selector: p
				error: Unrecognized character reference "&bar;" (unrecognized-char-ref)
				  1 |
				> 2 | 				<p>&foo; &bar; &baz;</p>
				    | 				         ^^^^^
				  3 |
				Selector: p
				error: Unrecognized character reference "&baz;" (unrecognized-char-ref)
				  1 |
				> 2 | 				<p>&foo; &bar; &baz;</p>
				    | 				               ^^^^^
				  3 |
				Selector: p"
			`);
		});

		it("should handle nested elements", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <div><p>&amp;</p></div> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});
	});

	describe("attribute", () => {
		it("should not report error for valid character reference", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p id="&amp;&#123;"></p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for raw ampersand in querystrings", async () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<a href="?foo&bar"></a>
				<a href="foo?bar&baz"></a>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report error for raw ampersand in hash", async () => {
			expect.assertions(1);
			const markup = /* HTML */ `
				<a href="#bar&baz"></a>
				<a href="foo#bar&baz"></a>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when for invalid character reference", async () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<p title="&spam;"></p>
				<a href="&spam;?bar&baz"></a>
				<a href="&spam;#bar&baz"></a>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Unrecognized character reference "&spam;" (unrecognized-char-ref)
				  1 |
				> 2 | 				<p title="&spam;"></p>
				    | 				          ^^^^^^
				  3 | 				<a href="&spam;?bar&baz"></a>
				  4 | 				<a href="&spam;#bar&baz"></a>
				  5 |
				Selector: p
				error: Unrecognized character reference "&spam;" (unrecognized-char-ref)
				  1 |
				  2 | 				<p title="&spam;"></p>
				> 3 | 				<a href="&spam;?bar&baz"></a>
				    | 				         ^^^^^^
				  4 | 				<a href="&spam;#bar&baz"></a>
				  5 |
				Selector: a:nth-child(2)
				error: Unrecognized character reference "&spam;" (unrecognized-char-ref)
				  2 | 				<p title="&spam;"></p>
				  3 | 				<a href="&spam;?bar&baz"></a>
				> 4 | 				<a href="&spam;#bar&baz"></a>
				    | 				         ^^^^^^
				  5 |
				Selector: a:nth-child(3)"
			`);
		});

		it("should not report error for plain text ampersand that is not a character reference", async () => {
			expect.assertions(1);
			/* &section is not a known entity name even with semicolon — just plain text */
			const markup = /* HTML */ `
				<p title="&section"></p>
				<a href="&section?bar&baz"></a>
				<a href="&section#bar&baz"></a>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should report error when url contains a known entity missing semicolon", async () => {
			expect.assertions(2);
			/* &star is a known entity (&star;) — missing semicolon before the URL delimiter */
			const markup = /* HTML */ `
				<p title="&star"></p>
				<a href="&star?bar&baz"></a>
				<a href="&star#bar&baz"></a>
			`;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&star" must be terminated by a semicolon (unrecognized-char-ref)
				  1 |
				> 2 | 				<p title="&star"></p>
				    | 				          ^^^^^
				  3 | 				<a href="&star?bar&baz"></a>
				  4 | 				<a href="&star#bar&baz"></a>
				  5 |
				Selector: p
				error: Character reference "&star" must be terminated by a semicolon (unrecognized-char-ref)
				  1 |
				  2 | 				<p title="&star"></p>
				> 3 | 				<a href="&star?bar&baz"></a>
				    | 				         ^^^^^
				  4 | 				<a href="&star#bar&baz"></a>
				  5 |
				Selector: a:nth-child(2)
				error: Character reference "&star" must be terminated by a semicolon (unrecognized-char-ref)
				  2 | 				<p title="&star"></p>
				  3 | 				<a href="&star?bar&baz"></a>
				> 4 | 				<a href="&star#bar&baz"></a>
				    | 				         ^^^^^
				  5 |
				Selector: a:nth-child(3)"
			`);
		});

		it("should handle boolean attributes", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p id></p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});
	});

	describe("ignoreCase", () => {
		const markup = /* HTML */ `
			<p id="lowercase">&nbsp;</p>
			<p id="uppercase">&NBSP;</p>
			<p id="mixedcase">&nBSp;</p>
			<p id="pascalcase">&ApplyFunction;</p>
		`;

		it("should be case sensitive by default", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Unrecognized character reference "&NBSP;" (unrecognized-char-ref)
				  1 |
				  2 | 			<p id="lowercase">&nbsp;</p>
				> 3 | 			<p id="uppercase">&NBSP;</p>
				    | 			                  ^^^^^^
				  4 | 			<p id="mixedcase">&nBSp;</p>
				  5 | 			<p id="pascalcase">&ApplyFunction;</p>
				  6 |
				Selector: #uppercase
				error: Unrecognized character reference "&nBSp;" (unrecognized-char-ref)
				  2 | 			<p id="lowercase">&nbsp;</p>
				  3 | 			<p id="uppercase">&NBSP;</p>
				> 4 | 			<p id="mixedcase">&nBSp;</p>
				    | 			                  ^^^^^^
				  5 | 			<p id="pascalcase">&ApplyFunction;</p>
				  6 |
				Selector: #mixedcase"
			`);
		});

		it("should ignore case when option is enabled", async () => {
			expect.assertions(1);
			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { ignoreCase: true }] },
			});
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should retain capitalization in error message", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <p>&UnKnOwN;</p> `;
			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { ignoreCase: true }] },
			});
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeInvalid();
			expect(report).toMatchInlineCodeframe(`
				"error: Unrecognized character reference "&UnKnOwN;" (unrecognized-char-ref)
				> 1 |  <p>&UnKnOwN;</p>
				    |     ^^^^^^^^^
				Selector: p"
			`);
		});
	});

	describe("requireSemicolon", () => {
		const markup = /* HTML */ `
			<p id="with-semicolon">&copy; &COPY;</p>
			<p id="without-semicolon">&copy &COPY</p>
		`;

		it("should require semicolon by default", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&copy" must be terminated by a semicolon (unrecognized-char-ref)
				  1 |
				  2 | 			<p id="with-semicolon">&copy; &COPY;</p>
				> 3 | 			<p id="without-semicolon">&copy &COPY</p>
				    | 			                          ^^^^^
				  4 |
				Selector: #without-semicolon
				error: Character reference "&COPY" must be terminated by a semicolon (unrecognized-char-ref)
				  1 |
				  2 | 			<p id="with-semicolon">&copy; &COPY;</p>
				> 3 | 			<p id="without-semicolon">&copy &COPY</p>
				    | 			                                ^^^^^
				  4 |
				Selector: #without-semicolon"
			`);
		});

		it("should allow missing semicolon for entities with legacy compatibility when option is enabled", async () => {
			expect.assertions(1);
			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { requireSemicolon: false }] },
			});
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should always require semicolon for entities without legacy compatibility", async () => {
			expect.assertions(1);
			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { requireSemicolon: false }] },
			});
			const markup = /* HTML */ ` <p>&star</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&star" must be terminated by a semicolon (unrecognized-char-ref)
				> 1 |  <p>&star</p>
				    |     ^^^^^
				Selector: p"
			`);
		});
	});

	describe("legacy character reference followed by text", () => {
		it("should report the legacy prefix in text content", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>&section</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&sect" must be terminated by a semicolon (unrecognized-char-ref)
				> 1 |  <p>&section</p>
				    |     ^^^^^
				Selector: p"
			`);
		});

		it("should report the longest legacy prefix", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>&notice</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&not" must be terminated by a semicolon (unrecognized-char-ref)
				> 1 |  <p>&notice</p>
				    |     ^^^^
				Selector: p"
			`);
		});

		it("should prefer the legacy prefix over a longer semicolon-only name", async () => {
			expect.assertions(1);
			/* `&notin;` exists but without semicolon browsers parse `&not` followed by "in" */
			const markup = /* HTML */ ` <p>&notin</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toMatchInlineCodeframe(`
				"error: Character reference "&not" must be terminated by a semicolon (unrecognized-char-ref)
				> 1 |  <p>&notin</p>
				    |     ^^^^
				Selector: p"
			`);
		});

		it("should not report when terminated with a semicolon after the legacy name", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>&sect;ion</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report text that merely starts like an entity", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <p>Q&A &c. R&D AT&T</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report in quoted attribute values", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <a href="foo&section" title="?foo&section"></a> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report in unquoted attribute values", async () => {
			expect.assertions(1);
			const markup = /* HTML */ ` <a href="foo&section"></a> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should not report when requireSemicolon is disabled", async () => {
			expect.assertions(1);
			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { requireSemicolon: false }] },
			});
			const markup = /* HTML */ ` <p>&section</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		});

		it("should respect case sensitivity", async () => {
			expect.assertions(2);
			const markup = /* HTML */ ` <p>&SECTION</p> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();

			htmlvalidate = new HtmlValidate({
				rules: { "unrecognized-char-ref": ["error", { ignoreCase: true }] },
			});
			const ignoreCaseReport = await htmlvalidate.validateString(markup);
			expect(ignoreCaseReport).toMatchInlineCodeframe(`
				"error: Character reference "&SECT" must be terminated by a semicolon (unrecognized-char-ref)
				> 1 |  <p>&SECTION</p>
				    |     ^^^^^
				Selector: p"
			`);
		});
	});

	it("should contain documentation (terminated)", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			entity: "&spam;",
			terminated: true,
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "unrecognized-char-ref",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "Unrecognized character reference \`&spam;\`.
			HTML5 defines a set of [valid character references](https://html.spec.whatwg.org/multipage/named-characters.html) but this is not a valid one.

			Ensure that:

			1. The character is one of the listed names.
			1. The case is correct (names are case sensitive).
			1. The name is terminated with a \`;\`.",
			  "url": "https://html-validate.org/rules/unrecognized-char-ref.html",
			}
		`);
	});

	it("should contain documentation (not terminated)", async () => {
		expect.assertions(1);
		const context: RuleContext = {
			entity: "&spam",
			terminated: false,
		};
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "unrecognized-char-ref",
			context,
		});
		expect(docs).toMatchInlineSnapshot(`
			{
			  "description": "Character reference \`&spam\` must be terminated by a semicolon.
			HTML5 defines a set of [valid character references](https://html.spec.whatwg.org/multipage/named-characters.html) but this is not a valid one.

			Ensure that:

			1. The character is one of the listed names.
			1. The case is correct (names are case sensitive).
			1. The name is terminated with a \`;\`.",
			  "url": "https://html-validate.org/rules/unrecognized-char-ref.html",
			}
		`);
	});
});
