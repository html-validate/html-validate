import { expect, it } from "@jest/globals";
import { DynamicValue } from "../dynamic-value";
import { parseCssDeclaration } from "./parse-css-declaration";

const KELVIN_SIGN = "\u{212A}";
const NO_BREAK_SPACE = "\u{A0}";
const START_OF_HEADING = "\u{1}";

it("should parse declaration", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red");
	expect(decl).toEqual({
		color: "red",
	});
});

it("should parse multiple declarations", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red; background: blue");
	expect(decl).toEqual({
		color: "red",
		background: "blue",
	});
});

it("should handle trailing semicolon", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red;");
	expect(decl).toEqual({
		color: "red",
	});
});

it("should handle missing whitespace", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color:red;background:blue");
	expect(decl).toEqual({
		color: "red",
		background: "blue",
	});
});

it("should handle excessive whitespace", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("  color:\tred;\n  background:\tblue");
	expect(decl).toEqual({
		color: "red",
		background: "blue",
	});
});

it("should handle missing value", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color; background");
	expect(decl).toEqual({
		color: "",
		background: "",
	});
});

it("should preserve colons in value", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		'background: url("https://example.net/a.png") !important; content: "a:b:c"',
	);
	expect(decl).toEqual({
		background: 'url("https://example.net/a.png")',
		content: '"a:b:c"',
	});
});

it("should not split on escaped colon in property name", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a\\:b: 1; --c\\:d:e: 2; color: red");
	expect(decl).toEqual({
		"--a:b": "1",
		"--c:d": "e: 2",
		color: "red",
	});
});

it("should decode escapes in property names", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"c\\6flor: red",
			"\\42 ACKGROUND: blue",
			"MAR\\gin: 0",
			"\\2d-Foo: 1",
			"-\\2d Bar: 2",
			"--B\\61z: 3",
			"\\212a: 4",
		].join(";"),
	);
	expect(decl).toEqual({
		color: "red",
		background: "blue",
		margin: "0",
		"--Foo": "1",
		"--Bar": "2",
		"--Baz": "3",
		[KELVIN_SIGN]: "4",
	});
});

it("should only trim CSS whitespace", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		`\tcolor\t:\nred\f;\r--a${NO_BREAK_SPACE}: 1; --b: ${NO_BREAK_SPACE}b${NO_BREAK_SPACE}; --c: c !${NO_BREAK_SPACE}important`,
	);
	expect(decl).toEqual({
		color: "red",
		[`--a${NO_BREAK_SPACE}`]: "1",
		"--b": `${NO_BREAK_SPACE}b${NO_BREAK_SPACE}`,
		"--c": `c !${NO_BREAK_SPACE}important`,
	});
});

it("should keep escaped trailing whitespace", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"--a: a\\ !important",
			"--b: b\\  ",
			"--c: c\\\t",
			"--d: d\\\\ ",
			"--e\\ : e",
			"--f: \\41 ",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": "a\\ ",
		"--b": "b\\ ",
		"--c": "c\\\t",
		"--d": "d\\\\",
		"--e ": "e",
		"--f": "\\41",
	});
});

it("should keep internal whitespace runs", () => {
	expect.assertions(1);
	const spaces = " ".repeat(100_000);
	const decl = parseCssDeclaration(`--x: a${spaces}b${spaces}`);
	expect(decl).toEqual({
		"--x": `a${spaces}b`,
	});
});

it("should strip !important from value", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		"color: red !important; background: blue!important; margin: 0 ! IMPORTANT",
	);
	expect(decl).toEqual({
		color: "red",
		background: "blue",
		margin: "0",
	});
});

it("should preserve token boundaries when stripping comments", () => {
	expect.assertions(4);
	/* comment ends the hex escape: `i` and `mportant` are separate identifiers */
	expect(parseCssDeclaration("--a: a !\\69/**/mportant")).toEqual({ "--a": "a !\\69  mportant" });
	expect(parseCssDeclaration("--a: a !\\69 /**/mportant")).toEqual({ "--a": "a !\\69  mportant" });
	/* escaped backslash is not a hex escape */
	expect(parseCssDeclaration("--a: a\\\\69/**/b")).toEqual({ "--a": "a\\\\69 b" });
	/* uninterrupted escape is still recognized */
	expect(parseCssDeclaration("--a: a !\\69mportant/**/")).toEqual({ "--a": "a" });
});

it("should terminate hex escape before comment", () => {
	expect.assertions(4);
	expect(parseCssDeclaration("--a: \\69/**/b")).toEqual({ "--a": "\\69  b" });
	/* escaped backslash followed by plain text */
	expect(parseCssDeclaration("--a: \\\\69/**/b")).toEqual({ "--a": "\\\\69 b" });
	/* hex escape at the start of the input */
	expect(parseCssDeclaration("\\69/**/: b")).toEqual({ i: "b" });
	/* consecutive comments only need a single terminator */
	expect(parseCssDeclaration("--a: \\69/**//**/b")).toEqual({ "--a": "\\69   b" });
});

it("should handle long backslash run before hex escape and comment", () => {
	expect.assertions(2);
	const even = "\\".repeat(1000);
	const odd = "\\".repeat(1001);
	/* odd run: the last backslash starts a hex escape */
	expect(parseCssDeclaration(`--a: ${odd}69/**/b`)).toEqual({ "--a": `${odd}69  b` });
	/* even run: all backslashes are escaped, no hex escape */
	expect(parseCssDeclaration(`--a: ${even}69/**/b`)).toEqual({ "--a": `${even}69 b` });
});

it("should not look past declaration boundary when replacing comments", () => {
	expect.assertions(2);
	/* the hex escape ends the previous declaration, not the one with the comment */
	expect(parseCssDeclaration("--a: \\69;/**/--b: c")).toEqual({ "--a": "\\69", "--b": "c" });
	/* semicolon inside a block belongs to the same declaration */
	expect(parseCssDeclaration("--a: (\\69;\\69/**/b)")).toEqual({ "--a": "(\\69;\\69  b)" });
});

it("should replace many comments in a single declaration", () => {
	expect.assertions(2);
	expect(parseCssDeclaration(`--a: ${"a/**/".repeat(1000)}`)).toEqual({
		"--a": "a ".repeat(1000).trimEnd(),
	});
	expect(parseCssDeclaration(`--a: ${"\\69/**/".repeat(1000)}`)).toEqual({
		"--a": "\\69  ".repeat(1000).trimEnd(),
	});
});

it("should strip escaped !important from value", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"--a: a !\\69mportant",
			"--b: b !IMPORT\\41NT",
			"--c: c !\\49 mportant ",
			"--d: d ! \\69mportant",
			"--e: e !/* x */\\69mportant/* y */",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": "a",
		"--b": "b",
		"--c": "c",
		"--d": "d",
		"--e": "e",
	});
});

it("should not strip other values resembling !important", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"--a: a !\\69mportan",
			"--b: b !\\69mportantx",
			"--c: c !\\131mportant",
			'--d: d !"important"',
			"--e: e !\\69mportant\\21",
			"--f: f \\!important",
			"--g: g important",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": "a !\\69mportan",
		"--b": "b !\\69mportantx",
		"--c": "c !\\131mportant",
		"--d": 'd !"important"',
		"--e": "e !\\69mportant\\21",
		"--f": "f \\!important",
		"--g": "g important",
	});
});

it("should only strip top-level !important", () => {
	expect.assertions(6);
	expect(parseCssDeclaration("--a: url(a) !important")).toEqual({ "--a": "url(a)" });
	expect(parseCssDeclaration("--a: (a) !important")).toEqual({ "--a": "(a)" });
	/* unclosed blocks runs until the end, the priority is part of the block */
	expect(parseCssDeclaration("--a: (a !important")).toEqual({ "--a": "(a !important" });
	expect(parseCssDeclaration("--a: f(a !important")).toEqual({ "--a": "f(a !important" });
	expect(parseCssDeclaration("--a: [a !important")).toEqual({ "--a": "[a !important" });
	expect(parseCssDeclaration("--a: {a !important")).toEqual({ "--a": "{a !important" });
});

it("should ignore declaration with repeated priority", () => {
	expect.assertions(3);
	expect(parseCssDeclaration("display: none; display: block !important !important")).toEqual({
		display: "none",
	});
	expect(parseCssDeclaration("display: block !important !important; display: none")).toEqual({
		display: "none",
	});
	/* retained as written when there is no other declaration */
	expect(parseCssDeclaration("display: none !important !important")).toEqual({
		display: "none !important",
	});
});

it("should ignore custom property declaration with repeated priority", () => {
	expect.assertions(1);
	expect(parseCssDeclaration("--x: a; --x: b !important !important")).toEqual({ "--x": "a" });
});

it("should ignore declaration with top-level ! in value", () => {
	expect.assertions(2);
	expect(parseCssDeclaration("--x: a; --x: a ! b")).toEqual({ "--x": "a" });
	expect(parseCssDeclaration("display: none; display: block ! inline")).toEqual({
		display: "none",
	});
});

it("should ignore declaration with bad string", () => {
	expect.assertions(3);
	expect(parseCssDeclaration('display: "bad\n!important; display: none')).toEqual({
		display: "none",
	});
	expect(parseCssDeclaration('display: none; display: "bad\n')).toEqual({ display: "none" });
	/* also inside a block */
	expect(parseCssDeclaration('--x: a; --x: f("b\n)')).toEqual({ "--x": "a" });
});

it("should ignore declaration with bad url", () => {
	expect.assertions(7);
	expect(parseCssDeclaration('display: url(a"b) !important; display: none')).toEqual({
		display: "none",
	});
	expect(parseCssDeclaration('display: none; display: url(a"b)')).toEqual({ display: "none" });
	for (const bad of [
		"url(a'b)",
		"url(a(b)",
		"url(a b)",
		"url(a\\\nb)",
		`url(a${START_OF_HEADING}b)`,
	]) {
		expect(parseCssDeclaration(`--x: a; --x: ${bad}`)).toEqual({ "--x": "a" });
	}
});

it("should keep declaration with bad token when it is the only one for the property", () => {
	expect.assertions(2);
	expect(parseCssDeclaration('display: url(a"b) !important')).toEqual({ display: 'url(a"b)' });
	expect(parseCssDeclaration('--x: "bad\n')).toEqual({ "--x": '"bad' });
});

it("should not treat well-formed strings and urls as bad", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			'--a: x; --a: "b\\\nc" !important; --a: y',
			"--b: x; --b: url( a ) !important; --b: y",
			'--c: x; --c: url(a\\"b) !important; --c: y',
			'--d: x; --d: "a"\n!important; --d: y',
			"--e: x; --e: url(\\29 ) !important; --e: y",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": '"b\\\nc"',
		"--b": "url( a )",
		"--c": 'url(a\\"b)',
		"--d": '"a"',
		"--e": "url(\\29 )",
	});
});

it("should not treat unterminated string or url at end of input as bad", () => {
	expect.assertions(2);
	expect(parseCssDeclaration('--x: a; --x: "unterminated')).toEqual({ "--x": '"unterminated' });
	expect(parseCssDeclaration("--x: a; --x: url(unterminated")).toEqual({
		"--x": "url(unterminated",
	});
});

it("should not treat url with backslash at end of input as bad", () => {
	expect.assertions(2);
	expect(parseCssDeclaration("--x: a; --x: url(b\\")).toEqual({ "--x": "url(b\\" });
	expect(parseCssDeclaration("--x: a; --x: url(b\\\n")).toEqual({ "--x": "a" });
});

it("should allow ! inside strings, blocks, urls and escapes", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			'--a: x; --a: "!"',
			"--b: x; --b: (!)",
			"--c: x; --c: [!]",
			"--d: x; --d: {!}",
			"--e: x; --e: url(a!b)",
			"--f: x; --f: \\!",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": '"!"',
		"--b": "(!)",
		"--c": "[!]",
		"--d": "{!}",
		"--e": "url(a!b)",
		"--f": "\\!",
	});
});

it("should strip priority after ! inside strings, blocks, urls and escapes", () => {
	expect.assertions(1);
	/* the later normal declarations lose against the important ones */
	const decl = parseCssDeclaration(
		[
			'--a: "!" !important; --a: x',
			"--b: (!) !important; --b: x",
			"--c: url(a!b) !important; --c: x",
			"--d: \\! !important; --d: x",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": '"!"',
		"--b": "(!)",
		"--c": "url(a!b)",
		"--d": "\\!",
	});
});

it("should allow ! inside unclosed block", () => {
	expect.assertions(1);
	expect(parseCssDeclaration("--x: a; --x: f(! !important")).toEqual({ "--x": "f(! !important" });
});

it("should not strip !important inside unterminated url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a: url(a!important");
	expect(decl).toEqual({
		"--a": "url(a!important",
	});
});

it("should use last declaration for duplicate properties", () => {
	expect.assertions(2);
	expect(parseCssDeclaration("display: block; DISPLAY: none")).toEqual({ display: "none" });
	expect(parseCssDeclaration("display: block !important; display: none !important")).toEqual({
		display: "none",
	});
});

it("should ignore empty values for standard properties when resolving duplicates", () => {
	expect.assertions(5);
	expect(parseCssDeclaration("display: !important; display: none")).toEqual({ display: "none" });
	expect(parseCssDeclaration("display: none; display:")).toEqual({ display: "none" });
	expect(parseCssDeclaration("display: none; display: !important")).toEqual({ display: "none" });
	/* retained when there is no other declaration */
	expect(parseCssDeclaration("display:")).toEqual({ display: "" });
	/* empty values are valid for custom properties */
	expect(parseCssDeclaration("--x: !important; --x: a; --y: a; --y:")).toEqual({
		"--x": "",
		"--y": "",
	});
});

it("should handle __proto__ as regular property", () => {
	expect.assertions(3);
	const decl = parseCssDeclaration("display: block; __proto__: red; constructor: blue");
	expect(Object.keys(decl)).toEqual(["display", "__proto__", "constructor"]);
	expect(Object.getPrototypeOf(decl)).toBe(Object.prototype);
	expect(Object.getOwnPropertyDescriptor(decl, "__proto__")?.value).toBe("red");
});

it("should prefer important declaration for duplicate properties", () => {
	expect.assertions(2);
	expect(parseCssDeclaration("display: block !important; display: none")).toEqual({
		display: "block",
	});
	expect(parseCssDeclaration("display: block; display: none !important; display: inline")).toEqual({
		display: "none",
	});
});

it("should lowercase property names", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("COLOR: red; Background: blue");
	expect(decl).toEqual({
		color: "red",
		background: "blue",
	});
});

it("should only lowercase ASCII letters in property names", () => {
	expect.assertions(1);
	/* U+212A KELVIN SIGN lowercases to ASCII "k" with Unicode case mapping */
	const decl = parseCssDeclaration(`${KELVIN_SIGN}olor: red`);
	expect(decl).toEqual({
		[`${KELVIN_SIGN}olor`]: "red",
	});
});

it("should preserve case of custom property names", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--Foo: red; --bar: blue");
	expect(decl).toEqual({
		"--Foo": "red",
		"--bar": "blue",
	});
});

it("should preserve case of values", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration('font-family: "Open Sans"; visibility: HIDDEN');
	expect(decl).toEqual({
		"font-family": '"Open Sans"',
		visibility: "HIDDEN",
	});
});

it("should strip comments", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		"/* a */ color/* b */: /* c */ hotpink !/* d */important; /* e; f: g */ background: blue /* h */",
	);
	expect(decl).toEqual({
		color: "hotpink",
		background: "blue",
	});
});

it("should strip comments containing declarations", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: hotpink /* ; background: blue */");
	expect(decl).toEqual({
		color: "hotpink",
	});
});

it("should strip unterminated comment", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red /* unterminated; background: blue");
	expect(decl).toEqual({
		color: "red",
	});
});

it("should not strip comments inside strings", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		`content: "/* a */"; quotes: '/* b */' "\\" /* c */"; --foo: /* d */ bar`,
	);
	expect(decl).toEqual({
		content: '"/* a */"',
		quotes: `'/* b */' "\\" /* c */"`,
		"--foo": "bar",
	});
});

it("should strip comments after escaped quotes", () => {
	expect.assertions(1);
	/* escaped quote outside a string does not start a string */
	const decl = parseCssDeclaration(`font-family: a\\"b /* c */`);
	expect(decl).toEqual({
		"font-family": 'a\\"b',
	});
});

it("should handle unterminated string", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(`color: red /* a */; content: "/* b`);
	expect(decl).toEqual({
		color: "red",
		content: '"/* b',
	});
});

it("should not split on semicolons inside strings", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(`content: "a;b"; quotes: 'c;d' "e\\";f"; color: red`);
	expect(decl).toEqual({
		content: '"a;b"',
		quotes: `'c;d' "e\\";f"`,
		color: "red",
	});
});

it("should not split on escaped semicolons", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("content: a\\;b; color: red");
	expect(decl).toEqual({
		content: "a\\;b",
		color: "red",
	});
});

it("should not split on semicolons inside blocks", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		"background-image: url(data:image/png;base64,AAAA); --a: (a;b); --b: [a;b]; --c: {a;b}; --d: f(a;[b;{c;d}]); color: red",
	);
	expect(decl).toEqual({
		"background-image": "url(data:image/png;base64,AAAA)",
		"--a": "(a;b)",
		"--b": "[a;b]",
		"--c": "{a;b}",
		"--d": "f(a;[b;{c;d}])",
		color: "red",
	});
});

it("should handle unquoted url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"--a: url(a/*b*/c.png)",
			"--b: url(a[b{c]d.png)",
			"--c: URL(a\\)b;c.png)",
			"--d: url( a.png )",
			"--e: url(a(b).png)",
			`--f: url(a"b'c.png)`,
			"color: red",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": "url(a/*b*/c.png)",
		"--b": "url(a[b{c]d.png)",
		"--c": "URL(a\\)b;c.png)",
		"--d": "url( a.png )",
		"--e": "url(a(b).png)",
		"--f": `url(a"b'c.png)`,
		color: "red",
	});
});

it("should handle quoted url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(`--a: url("a[b;c.png"); --b: url( 'a/*b*/c.png' ); color: red`);
	expect(decl).toEqual({
		"--a": 'url("a[b;c.png")',
		"--b": "url( 'a/*b*/c.png' )",
		color: "red",
	});
});

it("should handle unterminated unquoted url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a: url(a[b.png; color: red");
	expect(decl).toEqual({
		"--a": "url(a[b.png; color: red",
	});
});

it("should not handle function ending with url as url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a: myurl(a[b); color: red");
	expect(decl).toEqual({
		"--a": "myurl(a[b); color: red",
	});
});

it("should handle unquoted url with escaped function name", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(
		[
			"--a: u\\72l(a[b)",
			"--b: \\75 rl(a[b)",
			"--c: \\55\\52\\4c(a[b)",
			"--d: u\\rl(a[b)",
			"color: red",
		].join(";"),
	);
	expect(decl).toEqual({
		"--a": "u\\72l(a[b)",
		"--b": "\\75 rl(a[b)",
		"--c": "\\55\\52\\4c(a[b)",
		"--d": "u\\rl(a[b)",
		color: "red",
	});
});

it("should not handle other identifiers decoding to url as url", () => {
	expect.assertions(10);
	/* each of these is a regular function (or a dimension, hash or at-keyword) */
	const prefixes = ["m\\75rl", "\\6d url", "-url", "\\-url", "1url", "#url", "@url"];
	/* invalid code points decode to U+FFFD */
	prefixes.push("u\\0 rl", "u\\d800 rl", "u\\110000 rl");
	for (const prefix of prefixes) {
		expect(parseCssDeclaration(`--a: ${prefix}(a[b); color: red`)).toEqual({
			"--a": `${prefix}(a[b); color: red`,
		});
	}
});

it("should keep backslash not forming a valid escape", () => {
	expect.assertions(2);
	expect(parseCssDeclaration("--a: a\\\n(b; color: red")).toEqual({
		"--a": "a\\\n(b; color: red",
	});
	expect(parseCssDeclaration("--a: a; color: red\\")).toEqual({
		"--a": "a",
		color: "red\\",
	});
});

it("should handle url after CDO token as url", () => {
	expect.assertions(4);
	expect(parseCssDeclaration('--a: <!--url(a"b); color: red')).toEqual({
		"--a": '<!--url(a"b)',
		color: "red",
	});
	expect(parseCssDeclaration("--a: <!--a; color: red")).toEqual({
		"--a": "<!--a",
		color: "red",
	});
	/* not a CDO token, `-url(` and `--url(` are regular functions */
	expect(parseCssDeclaration('--a: <!-url(a"b); color: red')).toEqual({
		"--a": '<!-url(a"b); color: red',
	});
	expect(parseCssDeclaration('--a: a--url(a"b); color: red')).toEqual({
		"--a": 'a--url(a"b); color: red',
	});
});

it("should handle url after delimiter as url", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a: .url(a[b); color: red");
	expect(decl).toEqual({
		"--a": ".url(a[b)",
		color: "red",
	});
});

it("should ignore mismatched closing brackets", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("--a: (a]; b); --b: a); color: red");
	expect(decl).toEqual({
		"--a": "(a]; b)",
		"--b": "a)",
		color: "red",
	});
});

it("should handle unterminated blocks", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red (; background: blue");
	expect(decl).toEqual({
		color: "red (; background: blue",
	});
});

it("should end strings at unescaped newline", () => {
	expect.assertions(4);
	expect(parseCssDeclaration('content: "a\n; color: red')).toEqual({
		content: '"a',
		color: "red",
	});
	expect(parseCssDeclaration("content: 'a\r\n; color: red")).toEqual({
		content: "'a",
		color: "red",
	});
	expect(parseCssDeclaration('content: "a\r; color: red')).toEqual({
		content: '"a',
		color: "red",
	});
	expect(parseCssDeclaration('content: "a\f; color: red')).toEqual({
		content: '"a',
		color: "red",
	});
});

it("should not end strings at escaped newline", () => {
	expect.assertions(2);
	expect(parseCssDeclaration('content: "a\\\n; b"; color: red')).toEqual({
		content: '"a\\\n; b"',
		color: "red",
	});
	expect(parseCssDeclaration('content: "a\\\r\n; b"; color: red')).toEqual({
		content: '"a\\\r\n; b"',
		color: "red",
	});
});

it("should not end strings at newline terminating a hex escape", () => {
	expect.assertions(4);
	expect(parseCssDeclaration('content: "\\41\n; b"; color: red')).toEqual({
		content: '"\\41\n; b"',
		color: "red",
	});
	expect(parseCssDeclaration('content: "\\41\r\n; b"; color: red')).toEqual({
		content: '"\\41\r\n; b"',
		color: "red",
	});
	expect(parseCssDeclaration('content: "\\41\f; b"; color: red')).toEqual({
		content: '"\\41\f; b"',
		color: "red",
	});
	expect(parseCssDeclaration("content: '\\00004a\n; b'; color: red")).toEqual({
		content: "'\\00004a\n; b'",
		color: "red",
	});
});

it("should end strings at newline after a complete hex escape", () => {
	expect.assertions(3);
	/* hex escape is at most six digits, the seventh is a regular character */
	expect(parseCssDeclaration('content: "\\0000411\n; color: red')).toEqual({
		content: '"\\0000411',
		color: "red",
	});
	/* only a single whitespace is consumed by the hex escape */
	expect(parseCssDeclaration('content: "\\41 \n; color: red')).toEqual({
		content: '"\\41',
		color: "red",
	});
	/* non-hex escape */
	expect(parseCssDeclaration('content: "\\g\n; color: red')).toEqual({
		content: '"\\g',
		color: "red",
	});
});

it("should omit empty declarations", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("color: red;; ; /* a */; background: blue");
	expect(decl).toEqual({
		color: "red",
		background: "blue",
	});
});

it("should handle empty string", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration("");
	expect(decl).toEqual({});
});

it("should handle null string", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(null);
	expect(decl).toEqual({});
});

it("should handle dynamic value", () => {
	expect.assertions(1);
	const decl = parseCssDeclaration(new DynamicValue("expr"));
	expect(decl).toEqual({});
});
