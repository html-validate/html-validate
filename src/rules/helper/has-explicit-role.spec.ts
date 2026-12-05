import { beforeAll, expect, it } from "@jest/globals";
import { Config } from "../../config";
import { type HtmlElement } from "../../dom";
import { Parser } from "../../parser";
import { hasExplicitRole } from "./has-explicit-role";

let parser: Parser;

beforeAll(async () => {
	const config = await Config.defaultConfig().resolve();
	parser = new Parser(config);
});

function parse(data: string): HtmlElement {
	return parser.parseHtml({
		data,
		filename: "inline",
		line: 1,
		column: 1,
		offset: 0,
	});
}

it("should return true when role attribute has a value", () => {
	expect.assertions(1);
	const markup = /* HTML */ ` <div role="button"></div> `;
	const root = parse(markup);
	const element = root.querySelector("div")!;
	expect(hasExplicitRole(element)).toBe(true);
});

it("should return false when role attribute is missing", () => {
	expect.assertions(1);
	const markup = /* HTML */ ` <div></div> `;
	const root = parse(markup);
	const element = root.querySelector("div")!;
	expect(hasExplicitRole(element)).toBe(false);
});

it.each(["", "  "])("should return false for empty role %j", (role) => {
	expect.assertions(1);
	const markup = /* HTML */ ` <div role="${role}"></div> `;
	const root = parse(markup);
	const element = root.querySelector("div")!;
	expect(hasExplicitRole(element)).toBe(false);
});

it("should return false for valueless role attribute", () => {
	expect.assertions(1);
	const markup = /* HTML */ ` <div role></div> `;
	const root = parse(markup);
	const element = root.querySelector("div")!;
	expect(hasExplicitRole(element)).toBe(false);
});
