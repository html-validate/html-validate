import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { Config } from "../config";
import { type ProcessAttributeCallback, type ProcessElementContext, type Source } from "../context";
import { DOMTree, HtmlElement, TextNode } from "../dom";
import { type EventCallback, type TriggerEventMap, type WhitespaceEvent } from "../event";
import { HtmlValidate } from "../htmlvalidate";
import {
	type AttrNameToken,
	type CommentToken,
	type DirectiveToken,
	type TagCloseToken,
	type TagOpenToken,
	type Token,
	type TokenStream,
	InvalidTokenError,
	TokenType,
} from "../lexer";
import { type Location } from "../location";
import "html-validate/jest";
import { codeFrameColumns } from "../utils/code-frame-columns";
import { dumpTree } from "../utils/dump-tree";
import { type AttributeData } from "./attribute-data";
import { Parser, canOmitEndTag } from "./parser";

const codeframePrefix = "codeframe:";

/* removes " around strings in snapshot */
expect.addSnapshotSerializer({
	test(val: unknown): boolean {
		return typeof val === "string" && val.startsWith(codeframePrefix);
	},
	serialize(val: string): string {
		return val
			.slice(codeframePrefix.length)
			.split("\n")
			.map((it) => it.trimEnd())
			.join("\n");
	},
});

/* serializer to handle HtmlElement in a human readable format */
expect.addSnapshotSerializer({
	test(val: unknown): boolean {
		return val instanceof HtmlElement;
	},
	serialize(val: HtmlElement): string {
		return dumpTree(val).join("\n");
	},
});

function codeframe(source: string, location: Location): string {
	let line = location.line;
	let column = location.column;
	for (let i = 0; i < location.size; i++) {
		if (source.charAt(location.offset + i) === "\n") {
			line++;
			column = 0;
		} else {
			column++;
		}
	}
	const sourceLocation = {
		start: { line: location.line, column: location.column },
		end: { line, column },
	};
	const codeframe = codeFrameColumns(source, sourceLocation);
	return `${codeframePrefix}${codeframe}`;
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt */
function mergeEvent(event: string, data: any): any {
	const merged = { event, ...data };

	/* legacy: not useful for these tests */
	/* eslint-disable-next-line unicorn/prefer-includes-over-repeated-comparisons -- technical debt */
	if (event !== "attr" && event !== "directive" && event !== "parse:error") {
		delete merged.location;
	}

	/* change HtmlElement instances to just tagname for easier testing */
	for (const key of ["target", "previous"]) {
		/* eslint-disable-next-line unicorn/no-computed-property-existence-check -- technical debt */
		if (merged[key] && merged[key] instanceof HtmlElement) {
			merged[key] = merged[key].tagName;
		}
	}

	return merged;
}

class ExposedParser extends Parser {
	public override consumeDirective(token: DirectiveToken): void {
		super.consumeDirective(token);
	}

	public override *consumeUntil(
		tokenStream: TokenStream,
		search: TokenType,
		errorLocation: Location,
	): IterableIterator<Token> {
		yield* super.consumeUntil(tokenStream, search, errorLocation);
	}

	public override trigger<K extends keyof TriggerEventMap>(
		event: K,
		data: TriggerEventMap[K],
	): void {
		super.trigger(event, data);
	}
}

describe("parser", () => {
	const ignoredEvents = new Set([
		"dom:load",
		"dom:ready",
		"parse:begin",
		"parse:end",
		"token",
		"whitespace",
	]);

	/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt */
	let events: any[];
	let parser: ExposedParser;

	beforeEach(async () => {
		events = [];
		parser = new ExposedParser(await Config.empty().resolve());
		parser.on("*", (event: string, data: unknown) => {
			if (ignoredEvents.has(event)) {
				return;
			}
			events.push(mergeEvent(event, data));
		});
	});

	describe("should parse elements", () => {
		it.each(["<DIV></div><p>a</p>", "<div></DIV><p>a</p>"])(
			"end tag differing in case should close element (%s)",
			(markup) => {
				expect.assertions(3);
				const document = parser.parseHtml(markup);
				expect(document.childElements.map((it) => it.tagName.toLowerCase())).toEqual(["div", "p"]);
				expect(document.childElements[1].parent?.isRootElement()).toBeTruthy();
				expect(
					events.map((it: { event: string; target: string }) =>
						`${it.event}:${it.target}`.toLowerCase(),
					),
				).toEqual([
					"tag:start:div",
					"tag:ready:div",
					"tag:end:div",
					"element:ready:div",
					"tag:start:p",
					"tag:ready:p",
					"tag:end:p",
					"element:ready:p",
				]);
			},
		);

		it("mismatched end tag should not close element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<div></span><p>a</p>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["div"]);
		});

		it("simple element", () => {
			expect.assertions(5);
			parser.parseHtml("<div></div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with numbers", () => {
			expect.assertions(5);
			parser.parseHtml("<h1></h1>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "h1" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "h1" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "h1",
				previous: "h1",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "h1",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with dashes", () => {
			expect.assertions(5);
			parser.parseHtml("<foo-bar></foo-bar>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "foo-bar" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "foo-bar" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "foo-bar",
				previous: "foo-bar",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "foo-bar",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with underscore", () => {
			expect.assertions(5);
			parser.parseHtml("<foo_bar></foo_bar>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "foo_bar" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "foo_bar" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "foo_bar",
				previous: "foo_bar",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "foo_bar",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("elements closed on wrong order (case 1: stray end tag)", () => {
			expect.assertions(7);
			const markup = `
					<label></label>
				</div>
			`;
			const document = parser.parseHtml(markup);
			expect(document).toMatchInlineSnapshot(`
				(root)
				└── label
			`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "label", previous: "label" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "div", previous: "#document" });
			expect(events.shift()).toBeUndefined();
		});

		it("elements closed on wrong order (case 2: missing end tag)", () => {
			expect.assertions(10);
			const markup = `
				<div>
					<label></label>
			`;
			const document = parser.parseHtml(markup);
			expect(document).toMatchInlineSnapshot(`
				(root)
				└── div
				    └── label
			`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "label", previous: "label" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: null, previous: "div" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "div" });
			expect(events.shift()).toBeUndefined();
		});

		it("elements closed on wrong order (case 3: wrong end tag)", () => {
			expect.assertions(11);
			const markup = `
				<div>
					<label></label>
				</main>
			`;
			const document = parser.parseHtml(markup);
			expect(document).toMatchInlineSnapshot(`
				(root)
				└── div
				    └── label
			`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "label", previous: "label" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "main", previous: "div" });
			expect(events.shift()).toEqual({ event: "tag:end", target: null, previous: "div" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "div" });
			expect(events.shift()).toBeUndefined();
		});

		it("elements closed on wrong order (case 4: out of order)", () => {
			expect.assertions(11);
			const markup = `
				<div>
					<label>
				</div>
					</label>
			`;
			const document = parser.parseHtml(markup);
			expect(document).toMatchInlineSnapshot(`
				(root)
				└── div
				    └── label
			`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "div", previous: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "label", previous: "label" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "label" });
			expect(events.shift()).toEqual({ event: "tag:end", target: null, previous: "div" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "div" });
			expect(events.shift()).toBeUndefined();
		});

		it("elements closed on wrong order (case 5: unintended implicit closed)", () => {
			expect.assertions(19);
			const markup = `
				<main>
					<p>
						<address></address>
						<address></address>
					</p>
				</main>
			`;
			const document = parser.parseHtml(markup);
			expect(document).toMatchInlineSnapshot(`
				(root)
				└── main
				    ├── p
				    ├── address
				    └── address
			`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "main" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "main" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "address", previous: "p" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "address", previous: "address" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "address", previous: "address" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "address" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "p", previous: "main" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "main", previous: "main" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "main" });
			expect(events.shift()).toBeUndefined();
		});

		it("self-closing elements", () => {
			expect.assertions(5);
			parser.parseHtml("<input/>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("void elements", () => {
			expect.assertions(5);
			parser.parseHtml("<input>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("void elements with close tag", () => {
			expect.assertions(6);
			parser.parseHtml("<input></input>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "#document",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with text node", () => {
			expect.assertions(1);
			expect(() => parser.parseHtml("<p>Lorem ipsum</p>")).not.toThrow();
		});

		it("with trailing text", () => {
			expect.assertions(1);
			expect(() => parser.parseHtml("<p>Lorem ipsum</p>\n")).not.toThrow();
		});

		it("unclosed", () => {
			expect.assertions(1);
			expect(() => parser.parseHtml("<p>")).not.toThrow();
		});

		it("unopened", () => {
			expect.assertions(1);
			expect(() => parser.parseHtml("</p>")).not.toThrow();
		});

		it("multiple unopened", () => {
			expect.assertions(1);
			/* mostly for regression testing: root element should never be
			 * popped from node stack. */
			expect(() => parser.parseHtml("</p></p></p></p></p></p>")).not.toThrow();
		});

		it("with only text", () => {
			expect.assertions(1);
			expect(() => parser.parseHtml("Lorem ipsum")).not.toThrow();
		});

		it("with newlines", () => {
			expect.assertions(6);
			parser.parseHtml('<div\nfoo="bar"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 2,
					column: 1,
					size: 9,
				}),
				keyLocation: expect.objectContaining({
					line: 2,
					column: 1,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 2,
					column: 6,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with newline after attribute", () => {
			expect.assertions(7);
			parser.parseHtml('<div foo="bar"\nspam="ham"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 9,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({
				event: "attr",
				key: "spam",
				value: "ham",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 2,
					column: 1,
					size: 10,
				}),
				keyLocation: expect.objectContaining({
					line: 2,
					column: 1,
					size: 4,
				}),
				valueLocation: expect.objectContaining({
					line: 2,
					column: 7,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with xml namespaces", () => {
			expect.assertions(5);
			parser.parseHtml("<foo:div></foo:div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "foo:div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "foo:div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "foo:div",
				previous: "foo:div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "foo:div",
			});
			expect(events.shift()).toBeUndefined();
		});

		describe("templating as text", () => {
			it.each`
				input
				${"<% ... %>"}
				${"<? ... ?>"}
				${"<$ ... $>"}
			`("$input", ({ input }) => {
				expect.assertions(1);
				const text = `lorem ${input} ipsum`;
				const doc = parser.parseHtml(`<p>${text}</p>`);
				const element = doc.querySelector("p")!;
				expect(element.textContent).toEqual(text);
			});
		});

		it("script tag", () => {
			expect.assertions(6);
			const doc = parser.parseHtml('<script>document.write("</p>");</script>');
			const script = doc.querySelector("script");
			expect(events.shift()).toEqual({ event: "tag:start", target: "script" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "script" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "script",
				previous: "script",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "script",
			});
			expect(events.shift()).toBeUndefined();
			expect(script?.textContent).toBe('document.write("</p>");');
		});

		it("style tag", () => {
			expect.assertions(6);
			const doc = parser.parseHtml("<style>body { background: hotpink; }</style>");
			const style = doc.querySelector("style");
			expect(events.shift()).toEqual({ event: "tag:start", target: "style" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "style" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "style",
				previous: "style",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "style",
			});
			expect(events.shift()).toBeUndefined();
			expect(style?.textContent).toBe("body { background: hotpink; }");
		});

		it("textarea tag", () => {
			expect.assertions(6);
			const doc = parser.parseHtml("<textarea><em>lorem ipsum</em></textarea>");
			const textarea = doc.querySelector("textarea");
			expect(events.shift()).toEqual({ event: "tag:start", target: "textarea" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "textarea" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "textarea",
				previous: "textarea",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "textarea",
			});
			expect(events.shift()).toBeUndefined();
			expect(textarea?.textContent).toBe("<em>lorem ipsum</em>");
		});
	});

	describe("should fail on", () => {
		it('start tag with missing ">"', () => {
			expect.assertions(1);
			expect(() => {
				parser.parseHtml("<p\n<p>foo</p></p>");
			}).toThrow(InvalidTokenError);
		});
	});

	describe("should parse attributes", () => {
		it("without quotes", () => {
			expect.assertions(6);
			parser.parseHtml("<div foo=bar></div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: null,
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 7,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 10,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with single quotes", () => {
			expect.assertions(6);
			parser.parseHtml("<div foo='bar'></div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: "'",
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 9,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with double quote", () => {
			expect.assertions(6);
			parser.parseHtml('<div foo="bar"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 9,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with nested quotes", () => {
			expect.assertions(7);
			parser.parseHtml(`<div foo='"foo"' bar="'foo'"></div>`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: '"foo"',
				quote: "'",
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 11,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 5,
				}),
			});
			expect(events.shift()).toEqual({
				event: "attr",
				key: "bar",
				value: "'foo'",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 18,
					size: 11,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 18,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 23,
					size: 5,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("without value", () => {
			expect.assertions(6);
			parser.parseHtml("<div foo></div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: null,
				quote: null,
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: null,
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with empty value", () => {
			expect.assertions(7);
			parser.parseHtml(`<div foo="" bar=''></div>`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 6,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: null,
			});
			expect(events.shift()).toEqual({
				event: "attr",
				key: "bar",
				value: "",
				quote: "'",
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 13,
					size: 6,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 13,
					size: 3,
				}),
				valueLocation: null,
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with dashes", () => {
			expect.assertions(6);
			parser.parseHtml("<div foo-bar-baz></div>");
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo-bar-baz",
				value: null,
				quote: null,
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 11,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 11,
				}),
				valueLocation: null,
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with spaces inside", () => {
			expect.assertions(6);
			parser.parseHtml('<div class="foo bar baz"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "class",
				value: "foo bar baz",
				quote: '"',
				target: "div",
				meta: {},
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 19,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 5,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 13,
					size: 11,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with uncommon characters", () => {
			expect.assertions(6);
			parser.parseHtml('<div a2?()!="foo"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "a2?()!",
				value: "foo",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 12,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 6,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 14,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with multiple attributes", () => {
			expect.assertions(7);
			parser.parseHtml('<div foo="bar" spam="ham"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo",
				value: "bar",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 9,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 3,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({
				event: "attr",
				key: "spam",
				value: "ham",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 16,
					size: 10,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 16,
					size: 4,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 22,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("on self-closing elements", () => {
			expect.assertions(6);
			parser.parseHtml('<input type="text"/>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "type",
				value: "text",
				quote: '"',
				target: "input",
				meta: expect.anything(),
				location: expect.objectContaining({
					line: 1,
					column: 8,
					size: 11,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 8,
					size: 4,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 14,
					size: 4,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("with xml namespaces", () => {
			expect.assertions(6);
			parser.parseHtml('<div foo:bar="baz"></div>');
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "foo:bar",
				value: "baz",
				quote: '"',
				target: "div",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 6,
					size: 13,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 6,
					size: 7,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 15,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});
	});

	it("should add attribute metadata if present", () => {
		expect.assertions(7);
		const markup = /* HTML */ ` <input type="text" foo="bar" /> `;
		parser.parseHtml(markup);
		expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
		expect(events.shift()).toEqual(
			expect.objectContaining({
				event: "attr",
				key: "type",
				value: "text",
				meta: {
					enum: expect.anything(),
				},
			}),
		);
		expect(events.shift()).toEqual(
			expect.objectContaining({
				event: "attr",
				key: "foo",
				value: "bar",
				meta: null,
			}),
		);
		expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
		expect(events.shift()).toEqual({
			event: "tag:end",
			target: "input",
			previous: "input",
		});
		expect(events.shift()).toEqual({
			event: "element:ready",
			target: "input",
		});
		expect(events.shift()).toBeUndefined();
	});

	describe("should parse directive", () => {
		it("with action", () => {
			expect.assertions(4);
			const markup = /* HTML */ ` <!-- [html-validate-enable] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "",
				comment: "",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: undefined,
				commentLocation: undefined,
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable] -->
				    |                      ^^^^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("with options", () => {
			expect.assertions(5);
			const markup = /* HTML */ ` <!-- [html-validate-enable foo bar] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "foo bar",
				comment: "",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: expect.anything(),
				commentLocation: undefined,
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar] -->
				    |                      ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.optionsLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar] -->
				    |                             ^^^^^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("with colon comment", () => {
			expect.assertions(5);
			const markup = /* HTML */ ` <!-- [html-validate-enable: lorem ipsum] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "",
				comment: "lorem ipsum",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: undefined,
				commentLocation: expect.anything(),
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable: lorem ipsum] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable: lorem ipsum] -->
				    |                      ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.commentLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable: lorem ipsum] -->
				    |                              ^^^^^^^^^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("with dashdash comment", () => {
			expect.assertions(5);
			const markup = /* HTML */ ` <!-- [html-validate-enable -- lorem ipsum] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "",
				comment: "lorem ipsum",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: undefined,
				commentLocation: expect.anything(),
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable -- lorem ipsum] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable -- lorem ipsum] -->
				    |                      ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.commentLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable -- lorem ipsum] -->
				    |                                ^^^^^^^^^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("with options and colon comment", () => {
			expect.assertions(6);
			const markup = /* HTML */ ` <!-- [html-validate-enable foo bar: baz] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "foo bar",
				comment: "baz",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: expect.anything(),
				commentLocation: expect.anything(),
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar: baz] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar: baz] -->
				    |                      ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.optionsLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar: baz] -->
				    |                             ^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.commentLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar: baz] -->
				    |                                      ^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("with options and dashdash comment", () => {
			expect.assertions(6);
			const markup = /* HTML */ ` <!-- [html-validate-enable foo bar -- baz] --> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "foo bar",
				comment: "baz",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: expect.anything(),
				commentLocation: expect.anything(),
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar -- baz] -->
				    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar -- baz] -->
				    |                      ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.optionsLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar -- baz] -->
				    |                             ^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.commentLocation)).toMatchInlineSnapshot(`
				> 1 |  <!-- [html-validate-enable foo bar -- baz] -->
				    |                                        ^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it.each(["", " -- reason", ": reason"])(
			"handles long whitespace in directive options with suffix %j",
			(suffix) => {
				expect.assertions(1);
				const options = `foo${"\t".repeat(30_000)}bar`;
				parser.parseHtml(`<!--[html-validate-enable ${options}${suffix}]-->`);
				expect(events.shift()).toMatchObject({
					event: "directive",
					action: "enable",
					data: options,
					comment: suffix ? "reason" : "",
				});
			},
		);

		it("with obscure whitespace", () => {
			expect.assertions(6);
			const markup = /* HTML */ ` <!--[html-validate-enable 	 foo bar    --    baz]--> `;
			parser.parseHtml(markup);
			const event = events.shift();
			expect(event).toEqual({
				event: "directive",
				action: "enable",
				data: "foo bar",
				comment: "baz",
				location: expect.anything(),
				actionLocation: expect.anything(),
				optionsLocation: expect.anything(),
				commentLocation: expect.anything(),
			});
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.location)).toMatchInlineSnapshot(`
				> 1 |  <!--[html-validate-enable 	 foo bar    --    baz]-->
				    |      ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.actionLocation)).toMatchInlineSnapshot(`
				> 1 |  <!--[html-validate-enable 	 foo bar    --    baz]-->
				    |                     ^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.optionsLocation)).toMatchInlineSnapshot(`
				> 1 |  <!--[html-validate-enable 	 foo bar    --    baz]-->
				    |                            	 ^^^^^^^
			`);
			/* eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- technical debt */
			expect(codeframe(markup, event.commentLocation)).toMatchInlineSnapshot(`
				> 1 |  <!--[html-validate-enable 	 foo bar    --    baz]-->
				    |                            	                  ^^^
			`);
			expect(events.shift()).toBeUndefined();
		});

		it("should report unknown directives", () => {
			expect.assertions(7);
			const markup = /* HTML */ `
				<!-- [html-validate-foo] -->
				<!-- [html-validate-bar] -->
				<div></div>
			`;
			parser.parseHtml(markup);
			expect(events.shift()).toMatchObject({
				event: "parse:error",
				message: 'Unknown directive "foo"',
			});
			expect(events.shift()).toMatchObject({
				event: "parse:error",
				message: 'Unknown directive "bar"',
			});
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("should report missing end bracket ]", () => {
			expect.assertions(7);
			const markup = /* HTML */ `
				<!-- [html-validate-disable-next foo -- bar -->
				<!-- [html-validate-enable baz -- qux -->
				<div></div>
			`;
			parser.parseHtml(markup);
			expect(events.shift()).toMatchObject({
				event: "parse:error",
				message:
					'Missing end bracket "]" on directive "<!-- [html-validate-disable-next foo -- bar -->"',
				location: expect.anything(),
			});
			expect(events.shift()).toMatchObject({
				event: "parse:error",
				message: 'Missing end bracket "]" on directive "<!-- [html-validate-enable baz -- qux -->"',
				location: expect.anything(),
			});
			expect(events.shift()).toEqual({ event: "tag:start", target: "div" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "div" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "div",
				previous: "div",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "div",
			});
			expect(events.shift()).toBeUndefined();
		});
	});

	describe("should handle optional end tags", () => {
		it("should not omit end tag when parent matches content category", async () => {
			expect.assertions(3);
			const resolved = await Config.empty().resolve();
			resolved.getMetaTable().loadFromObject({
				"x-parent": { flow: true },
				"x-child": {
					optionalEnd: true,
					optionalEndExcludedParents: ["@flow"],
				},
			});
			const custom = new Parser(resolved);
			const markup = /* RAW */ ` <x-parent><x-child>foo</x-parent> `;
			const document = custom.parseHtml(markup);
			const parent = document.querySelector("x-parent")!;
			const child = document.querySelector("x-child")!;
			expect(canOmitEndTag(child)).toBeFalsy();
			expect(child.parent).toBe(parent);
			expect(child.endTagLocation).toBeNull();
		});

		it("should omit end tag when metadata-less parent does not match content category", async () => {
			expect.assertions(3);
			const resolved = await Config.empty().resolve();
			resolved.getMetaTable().loadFromObject({
				"x-child": {
					optionalEnd: true,
					optionalEndExcludedParents: ["@flow"],
				},
			});
			const parser = new Parser(resolved);
			const markup = /* RAW */ ` "<x-parent><x-child>foo</x-parent>" `;
			const document = parser.parseHtml(markup);
			const child = document.querySelector("x-child")!;
			expect(canOmitEndTag(child)).toBeTruthy();
			expect(child.parent?.tagName).toBe("x-parent");
			expect(child.endTagLocation).toBeNull();
		});

		it("<li>", () => {
			expect.assertions(29);
			parser.parseHtml(`
				<ul>
					<li>explicit</li>
					<li>implicit
					<li><strong>nested</strong>
					<li><input>
				</ul>`);
			expect(events.shift()).toEqual({ event: "tag:start", target: "ul" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "ul" });

			/* 1: explicitly closed <li> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "li" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "li",
				previous: "li",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "li",
			});

			/* 2: implicitly closed <li> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "li" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "li",
				previous: "li",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "li",
			});

			/* 3: implicit with children */
			expect(events.shift()).toEqual({ event: "tag:start", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "strong" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "strong" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "strong",
				previous: "strong",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "strong",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "li",
				previous: "li",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "li",
			});

			/* 3: implicit with void */
			expect(events.shift()).toEqual({ event: "tag:start", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "li" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "ul",
				previous: "li",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "li",
			});

			/* finialize <ul> */
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "ul",
				previous: "ul",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "ul",
			});
			expect(events.shift()).toBeUndefined();
		});

		/* @todo add more comprehensive tests for multi-level implicit close chains */

		it("<tr> implicitly closes open <td> and <tr>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`<table><tr><td>first<tr><td>second</td></tr></table>`);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    ├── tr
			    │   └── td
			    └── tr
			        └── td
		`);
		});

		it("<tbody> implicitly closes open <td>, <tr>, and <tbody>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(
				`<table><tbody><tr><td>first<tbody><tr><td>second</td></tr></tbody></table>`,
			);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    ├── tbody
			    │   └── tr
			    │       └── td
			    └── tbody
			        └── tr
			            └── td
		`);
		});

		it("</table> implicitly closes open <td>, <tr>, and <tbody>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`<table><tbody><tr><td>data</table>`);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    └── tbody
			        └── tr
			            └── td
		`);
		});

		it("<tbody> implicitly closes open <thead> section", () => {
			expect.assertions(1);
			const document = parser.parseHtml(
				`<table><thead><tr><th>header<tbody><tr><td>data</td></tr></tbody></table>`,
			);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    ├── thead
			    │   └── tr
			    │       └── th
			    └── tbody
			        └── tr
			            └── td
		`);
		});

		it("<tbody> implicitly closes open <colgroup>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(
				`<table><colgroup><col><tbody><tr><td>data</td></tr></tbody></table>`,
			);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    ├── colgroup
			    │   └── col
			    └── tbody
			        └── tr
			            └── td
		`);
		});

		it("<optgroup> implicitly closes open <option>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(
				`<select><option>first<optgroup label="group"><option>second</option></optgroup></select>`,
			);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── select
			    ├── option
			    └── optgroup
			        └── option
		`);
		});

		it("start tag should not implicitly close unknown element", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<x-unknown><p>foo</p></x-unknown>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["x-unknown"]);
			expect(document.querySelector("p")?.parent?.tagName).toBe("x-unknown");
		});

		it("end tag should not implicitly close through unknown element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<div><x-unknown><li>foo</div>");
			expect(document.querySelector("li")?.parent?.tagName).toBe("x-unknown");
		});

		it("end tag should not implicitly close through element with required end tag", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<ul><div><li>foo</ul>");
			const li = document.querySelector("li");
			expect(li?.parent?.tagName).toBe("div");
			expect(li?.parent?.parent?.tagName).toBe("ul");
		});

		it("end tag should not implicitly close when no ancestor matches", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<li>foo</div>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["li"]);
			expect(document.querySelector("li")?.endTagLocation).toBeNull();
		});
	});

	describe("should handle implicitClosed with content categories", () => {
		const categories: Array<[string, string]> = [
			["@meta", "x-metadata"],
			["@flow", "x-flow"],
			["@flow-not-meta", "x-flow"],
			["@sectioning", "x-sectioning"],
			["@heading", "x-heading"],
			["@phrasing", "x-phrasing"],
			["@embedded", "x-embedded"],
			["@interactive", "x-interactive"],
		];

		async function createParser(category: string): Promise<ExposedParser> {
			const resolved = await Config.empty().resolve();
			resolved.getMetaTable().loadFromObject({
				"x-closable": { implicitClosed: [category] },
				"x-metadata": { metadata: true },
				"x-flow": { flow: true },
				"x-sectioning": { sectioning: true },
				"x-heading": { heading: true },
				"x-phrasing": { phrasing: true },
				"x-embedded": { embedded: true },
				"x-interactive": { interactive: true },
				"x-none": {},
			});
			return new ExposedParser(resolved);
		}

		it.each(categories)(
			"%s should close element when incoming element matches (<%s>)",
			async (category, tagName) => {
				expect.assertions(1);
				const custom = await createParser(category);
				const document = custom.parseHtml(`<x-closable><${tagName}></${tagName}>`);
				expect(document.childElements.map((it) => it.tagName)).toEqual(["x-closable", tagName]);
			},
		);

		it.each(["x-none", "x-unknown"])(
			"should not close element when incoming element is <%s>",
			async (tagName) => {
				expect.assertions(1);
				const custom = await createParser("@flow");
				const document = custom.parseHtml(`<x-closable><${tagName}></${tagName}></x-closable>`);
				expect(document.childElements.map((it) => it.tagName)).toEqual(["x-closable"]);
			},
		);

		it("should not close element for unknown category", async () => {
			expect.assertions(1);
			const custom = await createParser("@unknown");
			const document = custom.parseHtml("<x-closable><x-flow></x-flow></x-closable>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["x-closable"]);
		});

		it("should not close <head> when incoming element is unknown", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<head><x-unknown></x-unknown></head>");
			expect(document.querySelector("head")?.childElements.map((it) => it.tagName)).toEqual([
				"x-unknown",
			]);
		});
	});

	describe("should handle optional start tags", () => {
		it("should not implicitly open element for unknown element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<html><x-unknown></x-unknown></html>");
			expect(document.querySelector("html")?.childElements.map((it) => it.tagName)).toEqual([
				"x-unknown",
			]);
		});

		it("should implicitly open <colgroup> when <col> appears directly under <table>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(
				`<table><col><col><tbody><tr><td>data</td></tr></tbody></table>`,
			);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    ├── colgroup
			    │   ├── col
			    │   └── col
			    └── tbody
			        └── tr
			            └── td
		`);
		});

		it("should not implicitly open <colgroup> when <col> appears under an open <colgroup>", () => {
			expect.assertions(1);
			const document = parser.parseHtml(`<table><colgroup><col><col></colgroup></table>`);
			expect(document).toMatchInlineSnapshot(`
			(root)
			└── table
			    └── colgroup
			        ├── col
			        └── col
		`);
		});

		it("should implicitly open <head> when metadata content appears directly under <html>", () => {
			expect.assertions(12);
			/* no lang attribute to keep event count predictable */
			parser.parseHtml(`<html><title>test</title></html>`);

			expect(events.shift()).toEqual({ event: "tag:start", target: "html" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "html" });
			/* implicit <head> opened before <title> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "head" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "head" });
			/* <title> under implicit <head> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "title" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "title" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "title", previous: "title" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "title" });
			/* implicit <head> closed when </html> is encountered */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "head" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "head" });
			/* <html> closed */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "html" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "html" });
		});

		it("should set ownerDocument for implicitly opened elements", () => {
			expect.assertions(2);
			const markup = /* HTML */ `
				<html>
					<title>test</title>
				</html>
			`;
			const document = parser.parseHtml(markup);
			const head = document.querySelector("head");
			expect(head?.implicit).toBe(true);
			expect(head?.ownerDocument).toBe(document);
		});

		it("should implicitly open <body> when flow-only content appears directly under <html>", () => {
			expect.assertions(12);
			parser.parseHtml(`<html><p>content</p></html>`);

			expect(events.shift()).toEqual({ event: "tag:start", target: "html" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "html" });
			/* implicit <body> opened before <p> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "body" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "body" });
			/* <p> under implicit <body> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "p", previous: "p" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "p" });
			/* implicit <body> closed when </html> is encountered */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "body" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "body" });
			/* <html> closed */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "html" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "html" });
		});

		it("should implicitly open <head> then close it and open <body> when flow-only content follows metadata", () => {
			expect.assertions(20);
			parser.parseHtml(`<html><title>test</title><p>content</p></html>`);

			expect(events.shift()).toEqual({ event: "tag:start", target: "html" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "html" });
			/* implicit <head> opened before <title> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "head" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "head" });
			expect(events.shift()).toEqual({ event: "tag:start", target: "title" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "title" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "title", previous: "title" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "title" });
			/* <p> triggers implicit close of <head> */
			expect(events.shift()).toEqual({ event: "tag:end", target: "p", previous: "head" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "head" });
			/* implicit <body> opened before <p> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "body" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "body" });
			/* <p> under implicit <body> */
			expect(events.shift()).toEqual({ event: "tag:start", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:ready", target: "p" });
			expect(events.shift()).toEqual({ event: "tag:end", target: "p", previous: "p" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "p" });
			/* implicit <body> closed when </html> is encountered */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "body" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "body" });
			/* <html> closed */
			expect(events.shift()).toEqual({ event: "tag:end", target: "html", previous: "html" });
			expect(events.shift()).toEqual({ event: "element:ready", target: "html" });
		});
	});

	describe("tag locations", () => {
		function pick(
			location: Location | null,
		): Pick<Location, "offset" | "line" | "column" | "size"> | null {
			if (!location) {
				return null;
			}
			const { offset, line, column, size } = location;
			return { offset, line, column, size };
		}

		it("startTagLocation should be alias of location", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<div></div>");
			const div = document.querySelector("div");
			expect(div?.startTagLocation).toBe(div?.location);
			expect(pick(div?.startTagLocation ?? null)).toEqual({
				offset: 1,
				line: 1,
				column: 2,
				size: 3,
			});
		});

		it("endTagLocation should be set for element with end tag", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<div></div>");
			const div = document.querySelector("div");
			expect(pick(div?.endTagLocation ?? null)).toEqual({
				offset: 7,
				line: 1,
				column: 8,
				size: 3,
			});
		});

		it("endTagLocation should handle end tag on another line", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<div>\n</div>");
			const div = document.querySelector("div");
			expect(pick(div?.endTagLocation ?? null)).toEqual({
				offset: 8,
				line: 2,
				column: 3,
				size: 3,
			});
		});

		it("endTagLocation should be set for each nested element", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<div><span></span></div>");
			const div = document.querySelector("div");
			const span = document.querySelector("span");
			expect(pick(div?.endTagLocation ?? null)).toEqual({
				offset: 20,
				line: 1,
				column: 21,
				size: 3,
			});
			expect(pick(span?.endTagLocation ?? null)).toEqual({
				offset: 13,
				line: 1,
				column: 14,
				size: 4,
			});
		});

		it("endTagLocation should be set for same-named siblings", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<b></b><b></b>");
			const [first, second] = document.querySelectorAll("b");
			expect(pick(first.endTagLocation)).toEqual({ offset: 5, line: 1, column: 6, size: 1 });
			expect(pick(second.endTagLocation)).toEqual({ offset: 12, line: 1, column: 13, size: 1 });
		});

		it("endTagLocation should be null for void element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<input>");
			expect(document.querySelector("input")?.endTagLocation).toBeNull();
		});

		it("endTagLocation should be null for self-closed element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<input/>");
			expect(document.querySelector("input")?.endTagLocation).toBeNull();
		});

		it("endTagLocation should be null for element with optional end tag", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<ul><li>foo<li>bar</ul>");
			const [first, second] = document.querySelectorAll("li");
			expect(first.endTagLocation).toBeNull();
			expect(second.endTagLocation).toBeNull();
		});

		it("endTagLocation should be null for element left open at end of file", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<div>");
			expect(document.querySelector("div")?.endTagLocation).toBeNull();
		});

		it("endTagLocation should only be set on the element with end tag when others are implicitly closed", () => {
			expect.assertions(3);
			const document = parser.parseHtml("<table><tr><td>foo</table>");
			expect(document.querySelector("td")?.endTagLocation).toBeNull();
			expect(document.querySelector("tr")?.endTagLocation).toBeNull();
			expect(pick(document.querySelector("table")?.endTagLocation ?? null)).toEqual({
				offset: 20,
				line: 1,
				column: 21,
				size: 5,
			});
		});

		it("endTagLocation should be set for foreign element", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<svg><circle/></svg>");
			expect(pick(document.querySelector("svg")?.endTagLocation ?? null)).toEqual({
				offset: 16,
				line: 1,
				column: 17,
				size: 3,
			});
		});

		it("endTagLocation should be set for retained svg elements", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<svg><title>foo</title></svg>");
			const [title] = document.querySelector("svg")?.childElements ?? [];
			expect(pick(title.endTagLocation)).toEqual({
				offset: 17,
				line: 1,
				column: 18,
				size: 5,
			});
		});

		it("endTagLocation should be set for retained svg elements when end tag differs in case", () => {
			expect.assertions(1);
			const document = parser.parseHtml("<svg><desc>foo</DESC></svg>");
			const [desc] = document.querySelector("svg")?.childElements ?? [];
			expect(pick(desc.endTagLocation)).toEqual({
				offset: 16,
				line: 1,
				column: 17,
				size: 4,
			});
		});

		it.each(["<DIV></div>", "<div></DIV>"])(
			"endTagLocation should be set when end tag differs in case (%s)",
			(markup) => {
				expect.assertions(1);
				const document = parser.parseHtml(markup);
				expect(pick(document.childElements[0].endTagLocation)).toEqual({
					offset: 7,
					line: 1,
					column: 8,
					size: 3,
				});
			},
		);

		it.each(["<SVG><circle/></svg>", "<svg><circle/></SVG>"])(
			"endTagLocation should be set for foreign element when end tag differs in case (%s)",
			(markup) => {
				expect.assertions(1);
				const document = parser.parseHtml(markup);
				expect(pick(document.childElements[0].endTagLocation)).toEqual({
					offset: 16,
					line: 1,
					column: 17,
					size: 3,
				});
			},
		);

		it("implicit should be set for implicitly opened elements only", () => {
			expect.assertions(3);
			const document = parser.parseHtml("<html><p>content</p></html>");
			expect(document.querySelector("html")?.implicit).toBeFalsy();
			expect(document.querySelector("body")?.implicit).toBeTruthy();
			expect(document.querySelector("p")?.implicit).toBeFalsy();
		});
	});

	describe("dom:ready", () => {
		let callback: EventCallback;
		let document: DOMTree;

		beforeEach(() => {
			/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt */
			callback = jest.fn((_event: string, data: any) => {
				document = data.document;
			});
			parser.on("dom:ready", callback);
		});

		it("should trigger when parsing is complete", () => {
			expect.assertions(1);
			parser.parseHtml("<div></div>");
			expect(callback).toHaveBeenCalled();
		});

		it("should contain DOMTree as argument", () => {
			expect.assertions(2);
			parser.parseHtml("<div></div>");
			expect(document).toBeInstanceOf(DOMTree);
			expect(document.root.childNodes).toHaveLength(1);
		});
	});

	describe("should parse", () => {
		it("unicode bom", () => {
			expect.assertions(2);
			parser.parseHtml("\u{FEFF}<!DOCTYPE html>");
			expect(events.shift()).toEqual({
				event: "doctype",
				tag: "DOCTYPE",
				value: "html",
				valueLocation: expect.objectContaining({
					line: 1,
					column: 12,
					size: 4,
				}),
			});
			expect(events.shift()).toBeUndefined();
		});

		it("doctype", () => {
			expect.assertions(2);
			parser.parseHtml("<!doctype foobar>");
			expect(events.shift()).toEqual({
				event: "doctype",
				tag: "doctype",
				value: "foobar",
				valueLocation: expect.objectContaining({
					line: 1,
					column: 11,
					size: 6,
				}),
			});
			expect(events.shift()).toBeUndefined();
		});

		describe("conditional comment", () => {
			it("downlevel hidden", () => {
				expect.assertions(3);
				parser.parseHtml("<!--[if IE 6]>foo<![endif]-->");
				expect(events.shift()).toEqual({
					event: "conditional",
					condition: "if IE 6",
					parent: expect.objectContaining({
						nodeName: "#document",
					}),
				});
				expect(events.shift()).toEqual({
					event: "conditional",
					condition: "endif",
					parent: expect.objectContaining({
						nodeName: "#document",
					}),
				});
				expect(events.shift()).toBeUndefined();
			});

			it("downlevel reveal", () => {
				expect.assertions(3);
				parser.parseHtml("<![if IE 6]>foo<![endif]>");
				expect(events.shift()).toEqual({
					event: "conditional",
					condition: "if IE 6",
					parent: expect.objectContaining({
						nodeName: "#document",
					}),
				});
				expect(events.shift()).toEqual({
					event: "conditional",
					condition: "endif",
					parent: expect.objectContaining({
						nodeName: "#document",
					}),
				});
				expect(events.shift()).toBeUndefined();
			});
		});

		it("foreign elements", () => {
			expect.assertions(5);
			parser.parseHtml("<svg><g></g></svg>");
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("nested foreign elements", () => {
			expect.assertions(5);
			parser.parseHtml("<svg><svg></svg><svg/></svg>");
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg",
			});
			expect(events.shift()).toBeUndefined();
		});

		it.each(["<SVG><g></g></svg>", "<svg><g></g></SVG>"])(
			"foreign elements with end tag differing in case (%s)",
			(markup) => {
				expect.assertions(1);
				parser.parseHtml(markup);
				expect(events.map((it: { event: string }) => it.event)).toEqual([
					"tag:start",
					"tag:ready",
					"tag:end",
					"element:ready",
				]);
			},
		);

		it("nested foreign elements with end tags differing in case", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<SVG><svg></SVG><svg/></svg>");
			expect(document.childElements).toHaveLength(1);
			expect(events.map((it: { event: string }) => it.event)).toEqual([
				"tag:start",
				"tag:ready",
				"tag:end",
				"element:ready",
			]);
		});

		it("self-closed foreign elements", () => {
			expect.assertions(5);
			parser.parseHtml("<svg/>");
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg",
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "svg" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("svg with title", () => {
			expect.assertions(9);
			parser.parseHtml("<svg><title></title></svg>");
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg:title",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("svg with nested desc", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<svg><desc><desc></desc></desc></svg>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["svg"]);
			expect(document.querySelector("svg")?.childElements.map((it) => it.tagName)).toEqual([
				"svg:desc",
			]);
		});

		it("svg title should consume unmatched nested tags", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<svg><title><g></g></title></svg>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["svg"]);
			expect(document.querySelector("svg")?.childElements.map((it) => it.tagName)).toEqual([
				"svg:title",
			]);
		});

		it("svg with desc end tag differing in case", () => {
			expect.assertions(4);
			const document = parser.parseHtml("<svg><desc></DESC></svg><p></p>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["svg", "p"]);
			expect(document.querySelector("svg")?.childElements.map((it) => it.tagName)).toEqual([
				"svg:desc",
			]);
			expect(events.map((it: { event: string }) => it.event)).toEqual([
				"tag:start",
				"tag:ready",
				"tag:start",
				"tag:ready",
				"tag:end",
				"element:ready",
				"tag:end",
				"element:ready",
				"tag:start",
				"tag:ready",
				"tag:end",
				"element:ready",
			]);
			expect(events.at(5)).toEqual({ event: "element:ready", target: "svg:desc" });
		});

		it("svg with title end tag differing in case", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<svg><title>foo</TITLE></svg><p></p>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["svg", "p"]);
			expect(document.querySelector("svg")?.childElements.map((it) => it.tagName)).toEqual([
				"svg:title",
			]);
		});

		it("svg with nested desc end tags differing in case", () => {
			expect.assertions(2);
			const document = parser.parseHtml("<svg><desc><desc></DESC></Desc></svg><p></p>");
			expect(document.childElements.map((it) => it.tagName)).toEqual(["svg", "p"]);
			expect(document.querySelector("svg")?.childElements.map((it) => it.tagName)).toEqual([
				"svg:desc",
			]);
		});

		it("svg with nested title", () => {
			expect.assertions(9);
			parser.parseHtml("<svg><title><title></title></title></svg>");
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "tag:start",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:ready",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg:title",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg:title",
			});
			expect(events.shift()).toEqual({
				event: "tag:end",
				previous: "svg",
				target: "svg",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "svg",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("should parse elements with text", () => {
			expect.assertions(8);
			const document = parser.parseHtml("<b>foo</b> <u>bar</ul>");
			expect(document.childNodes).toHaveLength(3);
			expect(document.childNodes[0]).toBeInstanceOf(HtmlElement); // eslint-disable-line unicorn/better-dom-traversing -- for consistency
			expect(document.childNodes[0].textContent).toBe("foo"); // eslint-disable-line unicorn/better-dom-traversing -- for consistency
			expect(document.childNodes[1]).toBeInstanceOf(TextNode);
			expect(document.childNodes[1].textContent).toBe(" ");
			expect(document.childNodes[2]).toBeInstanceOf(HtmlElement);
			expect(document.childNodes[2].textContent).toBe("bar");
			expect(document.textContent).toBe("foo bar");
		});
	});

	describe("should postprocess", () => {
		it("attribute", () => {
			expect.assertions(7);
			const processAttribute = jest.fn((attr: AttributeData) => [
				attr /* original attribute */,
				{
					/* modified attribute */
					key: "fred",
					value: "barney",
					quote: attr.quote,
					originalAttribute: attr.key,
				},
			]);
			const source: Source = {
				data: '<input id="foo">',
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				hooks: {
					processAttribute,
				},
			};
			parser.parseHtml(source);
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "id",
				value: "foo",
				quote: '"',
				target: "input",
				meta: expect.anything(),
				location: expect.objectContaining({
					line: 1,
					column: 8,
					size: 8,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 8,
					size: 2,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 12,
				}),
			});
			expect(events.shift()).toEqual({
				event: "attr",
				key: "fred",
				value: "barney",
				quote: '"',
				originalAttribute: "id",
				target: "input",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 8,
					size: 8,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 8,
					size: 2,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 12,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("attribute (deprecated method)", () => {
			expect.assertions(6);
			const processAttribute = jest.fn((attr: AttributeData): AttributeData[] => {
				attr.key = "fred";
				attr.value = "barney";
				return [attr];
			});
			const source: Source = {
				data: '<input id="foo">',
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				hooks: {
					processAttribute,
				},
			};
			parser.parseHtml(source);
			expect(events.shift()).toEqual({ event: "tag:start", target: "input" });
			expect(events.shift()).toEqual({
				event: "attr",
				key: "fred",
				value: "barney",
				quote: '"',
				target: "input",
				meta: null,
				location: expect.objectContaining({
					line: 1,
					column: 8,
					size: 8,
				}),
				keyLocation: expect.objectContaining({
					line: 1,
					column: 8,
					size: 2,
				}),
				valueLocation: expect.objectContaining({
					line: 1,
					column: 12,
					size: 3,
				}),
			});
			expect(events.shift()).toEqual({ event: "tag:ready", target: "input" });
			expect(events.shift()).toEqual({
				event: "tag:end",
				target: "input",
				previous: "input",
			});
			expect(events.shift()).toEqual({
				event: "element:ready",
				target: "input",
			});
			expect(events.shift()).toBeUndefined();
		});

		it("attribute with legacy callback returning single attribute", () => {
			expect.assertions(2);
			const processAttribute = jest.fn(function (attr: AttributeData) {
				attr.key = "fred";
				return attr;
			}) as unknown as ProcessAttributeCallback;
			const source: Source = {
				data: '<input id="foo">',
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				hooks: {
					processAttribute,
				},
			};
			const document = parser.parseHtml(source);
			const input = document.querySelector("input");
			expect(input?.hasAttribute("fred")).toBeTruthy();
			expect(input?.hasAttribute("id")).toBeFalsy();
		});

		describe("elements", () => {
			it("by calling hook", () => {
				expect.assertions(2);
				let context: unknown;
				const processElement = jest.fn<(node: HtmlElement) => void>(function (this: unknown) {
					context = this; // eslint-disable-line @typescript-eslint/no-this-alias -- hack
				});
				const source: Source = {
					data: "<input>",
					filename: "inline",
					line: 1,
					column: 1,
					offset: 0,
					hooks: {
						processElement,
					},
				};
				parser.parseHtml(source);
				expect(processElement).toHaveBeenCalledWith(expect.any(HtmlElement));
				expect(context).toEqual({
					getMetaFor: expect.any(Function),
				});
			});

			it("allow modify element metadata", () => {
				expect.assertions(2);
				function processElement(this: ProcessElementContext, node: HtmlElement): void {
					if (node.tagName !== "i") {
						return;
					}
					const meta = this.getMetaFor("div");
					node.loadMeta(meta!);
				}
				const source: Source = {
					data: "<i></i><u></u>",
					filename: "inline",
					line: 1,
					column: 1,
					offset: 0,
					hooks: {
						processElement,
					},
				};
				const doc = parser.parseHtml(source);
				const i = doc.querySelector("i")!;
				const u = doc.querySelector("u")!;
				expect(i.meta).toMatchSnapshot();
				expect(u.meta).toMatchSnapshot();
			});

			it("should be called after children are parsed", () => {
				expect.assertions(1);
				const children: string[] = [];
				function processElement(node: HtmlElement): void {
					if (node.tagName === "ul") {
						children.push(...node.childElements.map((it) => it.tagName));
					}
				}
				const source: Source = {
					data: "<ul><li></li><li></li></ul>",
					filename: "inline",
					line: 1,
					column: 1,
					offset: 0,
					hooks: {
						processElement,
					},
				};
				parser.parseHtml(source);
				expect(children).toEqual(["li", "li"]);
			});

			it("should not cache values read before element is modified by hook", () => {
				expect.assertions(4);
				const location: Location = {
					filename: "inline",
					line: 1,
					column: 1,
					offset: 0,
					size: 1,
				};
				function processElement(node: HtmlElement): void {
					/* read values before modifying the element */
					expect(node.role).toBe("generic");
					expect(node.nominalRole).toBe("generic");
					node.setAttribute("role", "button", location, location, location);
				}
				const source: Source = {
					data: "<div></div>",
					filename: "inline",
					line: 1,
					column: 1,
					offset: 0,
					hooks: {
						processElement,
					},
				};
				const doc = parser.parseHtml(source);
				const div = doc.querySelector("div")!;
				expect(div.role).toBe("button");
				expect(div.nominalRole).toBe("button");
			});
		});
	});

	describe("regressiontesting", () => {
		let htmlvalidate: HtmlValidate;

		beforeEach(() => {
			htmlvalidate = new HtmlValidate({
				root: true,
				extends: ["html-validate:recommended"],
			});
		});

		it("multiline", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile("./test-files/parser/multiline.html");
			expect(report).toBeValid();
		});

		it("xi:include", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile("./test-files/parser/xi-include.html");
			expect(report).toBeValid();
		});

		it("cdata", async () => {
			expect.assertions(1);
			const report = await htmlvalidate.validateFile("./test-files/parser/cdata.html");
			expect(report).toBeValid();
		});
	});

	describe("consumeUntilMatchingTag()", () => {
		it("should distinguish unmatched and matching nested foreign tags", () => {
			expect.assertions(1);
			parser.parseHtml("<svg></svg>");
			const source: Source = {
				data: "<g></title>",
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
			};
			const tokenStream: TokenStream = [
				{
					type: TokenType.TAG_OPEN,
					location: { filename: "inline", offset: 0, line: 1, column: 1, size: 2 },
					data: ["<g", "", "g"],
				} as TagOpenToken,
				{
					type: TokenType.TAG_CLOSE,
					location: { filename: "inline", offset: 2, line: 1, column: 3, size: 1 },
					data: [">"],
				} as TagCloseToken,
				{
					type: TokenType.TAG_OPEN,
					location: { filename: "inline", offset: 3, line: 1, column: 4, size: 7 },
					data: ["</title", "/", "title"],
				} as TagOpenToken,
				{
					type: TokenType.TAG_CLOSE,
					location: { filename: "inline", offset: 10, line: 1, column: 11, size: 1 },
					data: [">"],
				} as TagCloseToken,
			][Symbol.iterator]();
			const exposed = parser as unknown as {
				consumeUntilMatchingTag: (
					source: Source,
					tokenStream: TokenStream,
					searchTag: string,
				) => void;
			};
			expect(() => {
				exposed.consumeUntilMatchingTag.call(parser, source, tokenStream, "title");
			}).not.toThrow();
		});
	});

	describe("consumeUntil()", () => {
		it("should yield list of tokens until match is found (inclusive)", () => {
			expect.assertions(1);
			const src: TokenStream = [
				{
					type: TokenType.TAG_OPEN,
					location: {
						filename: "inline",
						offset: 0,
						line: 1,
						column: 1,
						size: 1,
					},
					data: ["<div", "", "div"],
				} as TagOpenToken,
				{
					type: TokenType.ATTR_NAME,
					location: {
						filename: "inline",
						offset: 1,
						line: 1,
						column: 2,
						size: 1,
					},
					data: ["contenteditable", "contenteditable"],
				} as AttrNameToken,
				{
					type: TokenType.TAG_CLOSE,
					location: {
						filename: "inline",
						offset: 3,
						line: 1,
						column: 4,
						size: 1,
					},
					data: [">"],
				} as TagCloseToken,
				{
					type: TokenType.COMMENT,
					location: {
						filename: "inline",
						offset: 4,
						line: 1,
						column: 5,
						size: 1,
					},
					data: ["<-- foo -->", " foo "],
				} as CommentToken,
			][Symbol.iterator]();
			const location: Location = {
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				size: 1,
			};
			const result = Array.from(parser.consumeUntil(src, TokenType.TAG_CLOSE, location));
			expect(result).toEqual([
				{
					type: TokenType.TAG_OPEN,
					location: {
						filename: "inline",
						offset: 0,
						line: 1,
						column: 1,
						size: 1,
					},
					data: ["<div", "", "div"],
				},
				{
					type: TokenType.ATTR_NAME,
					location: {
						filename: "inline",
						offset: 1,
						line: 1,
						column: 2,
						size: 1,
					},
					data: ["contenteditable", "contenteditable"],
				},
				{
					type: TokenType.TAG_CLOSE,
					location: {
						filename: "inline",
						offset: 3,
						line: 1,
						column: 4,
						size: 1,
					},
					data: [">"],
				},
			]);
		});

		it("should throw error if no match is found", () => {
			expect.assertions(1);
			const src: TokenStream = [
				{
					type: TokenType.COMMENT,
					location: {
						filename: "inline",
						offset: 4,
						line: 1,
						column: 5,
						size: 1,
					},
					data: ["<!-- foo -->", " foo "],
				} as CommentToken,
			][Symbol.iterator]();
			const location: Location = {
				filename: "inline",
				line: 1,
				column: 1,
				offset: 0,
				size: 1,
			};
			expect(() => Array.from(parser.consumeUntil(src, TokenType.TAG_CLOSE, location))).toThrow(
				"stream ended before TAG_CLOSE token was found",
			);
		});
	});

	it("should recalculate location size", () => {
		expect.assertions(1);
		const dom = parser.parseHtml('<div class="foo">\n\tlorem ipsum\n</div>');
		const div = dom.querySelector("div")!;
		expect(div.location).toEqual({
			filename: expect.any(String),
			offset: 1,
			line: 1,
			column: 2,
			size: 3,
		});
	});

	it("on() should delegate to eventhandler", () => {
		expect.assertions(1);
		/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt, testing internal properties */
		const delegate = jest.spyOn((parser as any).event, "on");
		parser.on("foo", () => null);
		expect(delegate).toHaveBeenCalledWith("foo", expect.any(Function));
	});

	it("once() should delegate to eventhandler", () => {
		expect.assertions(1);
		/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt, testing internal properties */
		const delegate = jest.spyOn((parser as any).event, "once");
		parser.once("foo", () => null);
		expect(delegate).toHaveBeenCalledWith("foo", expect.any(Function));
	});

	describe("defer()", () => {
		it("should push wildcard event on event queue", () => {
			expect.assertions(2);
			const cb = jest.fn();
			/* eslint-disable-next-line jest/prefer-spy-on, @typescript-eslint/no-explicit-any -- technical debt, testing internal properties */
			(parser as any).event.once = jest.fn((event: string, fn: EventCallback) => {
				fn(event, fn);
			});
			parser.defer(cb);
			/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt, testing internal properties */
			expect((parser as any).event.once).toHaveBeenCalledWith("*", cb);
			expect(cb).toHaveBeenCalled();
		});
	});

	describe("trigger()", () => {
		it("should pass event to eventhandler", () => {
			expect.assertions(1);
			/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- technical debt, testing internal properties */
			const trigger = jest.spyOn((parser as any).event, "trigger");
			const event: WhitespaceEvent = { location: {} as Location, text: " " };
			parser.trigger("whitespace", event);
			expect(trigger).toHaveBeenCalledWith("whitespace", event);
		});

		it("should throw error if event is missing location", () => {
			expect.assertions(1);
			expect(() => {
				parser.trigger("whitespace", {} as WhitespaceEvent);
			}).toThrow("Triggered event must contain location");
		});
	});
});
