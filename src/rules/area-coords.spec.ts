import { describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import { type AttributeData } from "../parser";
import { processAttribute } from "../transform/mocks/attribute";
import { type RuleContext } from "./area-coords";
import "html-validate/jest";

const htmlvalidate = new HtmlValidate({
	root: true,
	rules: { "area-coords": "error" },
});

describe("rule area-coords", () => {
	it("should not report error when coords match circle", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" coords="10,10,5" />
				<area shape="circle" coords="1.5,2.5,0" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when coords match polygon", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="poly" coords="0,0,10,0,5,10" />
				<area shape="poly" coords="0,0,10,0,10,10,0,10" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when coords match rectangle", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="rect" coords="0,0,10,10" />
				<area coords="0,0,10,10" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should handle shape keyword case-insensitive", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="CIRCLE" coords="10,10,5" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when circle does not have exactly 3 values", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" coords="10,10" />
				<area shape="circle" coords="10,10,5,5" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a circle must contain exactly 3 values (found 2) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area shape="circle" coords="10,10" />
			    | 				                             ^^^^^
			  4 | 				<area shape="circle" coords="10,10,5,5" />
			  5 | 			</map>
			  6 |
			Selector: map > area:nth-child(1)
			error: "coords" for a circle must contain exactly 3 values (found 4) (area-coords)
			  2 | 			<map name="foo">
			  3 | 				<area shape="circle" coords="10,10" />
			> 4 | 				<area shape="circle" coords="10,10,5,5" />
			    | 				                             ^^^^^^^^^
			  5 | 			</map>
			  6 |
			Selector: map > area:nth-child(2)"
		`);
	});

	it("should report error when polygon has fewer than 6 values", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="poly" coords="0,0,10,0" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a polygon must contain an even number of values, at least 6 (found 4) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area shape="poly" coords="0,0,10,0" />
			    | 				                           ^^^^^^^^
			  4 | 			</map>
			  5 |
			Selector: map > area"
		`);
	});

	it("should report error when polygon has an odd number of values", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="poly" coords="0,0,10,0,5,10,5" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a polygon must contain an even number of values, at least 6 (found 7) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area shape="poly" coords="0,0,10,0,5,10,5" />
			    | 				                           ^^^^^^^^^^^^^^^
			  4 | 			</map>
			  5 |
			Selector: map > area"
		`);
	});

	it("should report error when rectangle does not have exactly 4 values", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="rect" coords="0,0,10" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a rectangle must contain exactly 4 values (found 3) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area shape="rect" coords="0,0,10" />
			    | 				                           ^^^^^^
			  4 | 			</map>
			  5 |
			Selector: map > area"
		`);
	});

	it("should validate as rectangle when shape is omitted", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area coords="10,10,5" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a rectangle must contain exactly 4 values (found 3) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area coords="10,10,5" />
			    | 				              ^^^^^^^
			  4 | 			</map>
			  5 |
			Selector: map > area"
		`);
	});

	it("should validate non-conforming shape aliases", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circ" coords="10,10,5" />
				<area shape="polygon" coords="0,0,10,0,5,10" />
				<area shape="rectangle" coords="0,0,10,10" />
				<area shape="circ" coords="0,0,10,10" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a circle must contain exactly 3 values (found 4) (area-coords)
			  4 | 				<area shape="polygon" coords="0,0,10,0,5,10" />
			  5 | 				<area shape="rectangle" coords="0,0,10,10" />
			> 6 | 				<area shape="circ" coords="0,0,10,10" />
			    | 				                           ^^^^^^^^^
			  7 | 			</map>
			  8 |
			Selector: map > area:nth-child(4)"
		`);
	});

	it("should not report error when shape is default or invalid", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="default" coords="0,0" />
				<area shape="foobar" coords="0,0" />
				<area shape="constructor" coords="0,0" />
				<area shape="__proto__" coords="0,0" />
				<area shape="toString" coords="0,0" />
				<area shape coords="0,0" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when coords is missing, empty or not a valid list", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" />
				<area shape="circle" coords />
				<area shape="circle" coords="" />
				<area shape="circle" coords="1, 2" />
				<area shape="circle" coords="1,,2" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error when attributes are dynamic", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" dynamic-coords="coords" />
				<area dynamic-shape="shape" coords="0,0" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error for other elements", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <custom-element shape="circle" coords="0,0"></custom-element> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error when circle has a negative radius", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" coords="10,10,-5" />
				<area shape="circle" coords="10,10,0" />
				<area shape="circle" coords="-10,-10,-0" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
		"error: "coords" for a circle must have a non-negative radius (found -5) (area-coords)
		  1 |
		  2 | 			<map name="foo">
		> 3 | 				<area shape="circle" coords="10,10,-5" />
		    | 				                                   ^^
		  4 | 				<area shape="circle" coords="10,10,0" />
		  5 | 				<area shape="circle" coords="-10,-10,-0" />
		  6 | 			</map>
		Selector: map > area:nth-child(1)"
	`);
	});

	it("should report error when circle has a negative radius without value location", async () => {
		expect.assertions(2);
		/* attribute without value has no value location, inject a value */
		function* injectValue(attr: AttributeData): Iterable<AttributeData> {
			yield attr.key === "coords" ? { ...attr, value: "10,10,-5" } : attr;
		}
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="circle" coords />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute: injectValue,
		});
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "coords" for a circle must have a non-negative radius (found -5) (area-coords)
			  1 |
			  2 | 			<map name="foo">
			> 3 | 				<area shape="circle" coords />
			    | 				                            ^^
			  4 | 			</map>
			  5 |
			Selector: map > area"
		`);
	});

	it("should report error when rectangle edges are not in order", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="rect" coords="100,0,0,100" />
				<area shape="rect" coords="0,100,100,0" />
				<area coords="100,100,0,0" />
				<area shape="rect" coords="0,0,0,100" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
		"error: "coords" for a rectangle must have left less than right (found left 100 and right 0) (area-coords)
		  1 |
		  2 | 			<map name="foo">
		> 3 | 				<area shape="rect" coords="100,0,0,100" />
		    | 				                           ^^^^^^^^^^^
		  4 | 				<area shape="rect" coords="0,100,100,0" />
		  5 | 				<area coords="100,100,0,0" />
		  6 | 				<area shape="rect" coords="0,0,0,100" />
		Selector: map > area:nth-child(1)
		error: "coords" for a rectangle must have top less than bottom (found top 100 and bottom 0) (area-coords)
		  2 | 			<map name="foo">
		  3 | 				<area shape="rect" coords="100,0,0,100" />
		> 4 | 				<area shape="rect" coords="0,100,100,0" />
		    | 				                           ^^^^^^^^^^^
		  5 | 				<area coords="100,100,0,0" />
		  6 | 				<area shape="rect" coords="0,0,0,100" />
		  7 | 			</map>
		Selector: map > area:nth-child(2)
		error: "coords" for a rectangle must have left less than right (found left 100 and right 0) (area-coords)
		  3 | 				<area shape="rect" coords="100,0,0,100" />
		  4 | 				<area shape="rect" coords="0,100,100,0" />
		> 5 | 				<area coords="100,100,0,0" />
		    | 				              ^^^^^^^^^^^
		  6 | 				<area shape="rect" coords="0,0,0,100" />
		  7 | 			</map>
		  8 |
		Selector: map > area:nth-child(3)
		error: "coords" for a rectangle must have top less than bottom (found top 100 and bottom 0) (area-coords)
		  3 | 				<area shape="rect" coords="100,0,0,100" />
		  4 | 				<area shape="rect" coords="0,100,100,0" />
		> 5 | 				<area coords="100,100,0,0" />
		    | 				              ^^^^^^^^^^^
		  6 | 				<area shape="rect" coords="0,0,0,100" />
		  7 | 			</map>
		  8 |
		Selector: map > area:nth-child(3)
		error: "coords" for a rectangle must have left less than right (found left 0 and right 0) (area-coords)
		  4 | 				<area shape="rect" coords="0,100,100,0" />
		  5 | 				<area coords="100,100,0,0" />
		> 6 | 				<area shape="rect" coords="0,0,0,100" />
		    | 				                           ^^^^^^^^^
		  7 | 			</map>
		  8 |
		Selector: map > area:nth-child(4)"
	`);
	});

	it("should not report error when rectangle edges are in order", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<map name="foo">
				<area shape="rect" coords="-10,-10,0,0" />
				<area shape="rect" coords="0.5,0.5,1.5,1.5" />
				<area shape="poly" coords="100,100,0,0,50,-50" />
			</map>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it.each`
		shape       | count
		${"circle"} | ${2}
		${"poly"}   | ${5}
		${"rect"}   | ${3}
	`("should contain documentation ($shape)", async ({ shape, count }) => {
		expect.assertions(1);
		const context = { kind: "count", shape, count } as RuleContext;
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "area-coords",
			context,
		});
		expect(docs).toMatchSnapshot();
	});

	it("should contain documentation (radius)", async () => {
		expect.assertions(1);
		const context: RuleContext = { kind: "radius", radius: -5 };
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "area-coords",
			context,
		});
		expect(docs).toMatchSnapshot();
	});

	it.each`
		axis            | start  | end
		${"horizontal"} | ${100} | ${0}
		${"vertical"}   | ${50}  | ${50}
	`("should contain documentation (rectangle $axis)", async ({ axis, start, end }) => {
		expect.assertions(1);
		const context = { kind: "rectangle", axis, start, end } as RuleContext;
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "area-coords",
			context,
		});
		expect(docs).toMatchSnapshot();
	});
});
