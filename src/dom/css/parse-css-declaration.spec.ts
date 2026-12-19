import { expect, it } from "@jest/globals";
import { DynamicValue } from "../dynamic-value";
import { parseCssDeclaration } from "./parse-css-declaration";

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
	const decl = parseCssDeclaration("\u{212A}olor: red");
	expect(decl).toEqual({
		"\u{212A}olor": "red",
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
