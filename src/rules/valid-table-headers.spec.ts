import { beforeAll, describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import "html-validate/jest";
import { processAttribute } from "../transform/mocks/attribute";
import { type RuleContext } from "./valid-table-headers";

describe("rule valid-table-headers", () => {
	let htmlvalidate: HtmlValidate;

	beforeAll(() => {
		htmlvalidate = new HtmlValidate({
			rules: { "valid-table-headers": "error" },
		});
	});

	it("should not report when headers references <th> in the same table", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="header1">Projects</th>
					<th id="header2">Objective</th>
				</tr>
				<tr>
					<td headers="header1">15%</td>
					<td headers="header2">10%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when headers references multiple <th> in the same table", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<thead>
					<tr>
						<th id="header1">Projects</th>
						<th id="header2">Exams</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td colspan="2" headers="header1 header2">15%</td>
					</tr>
				</tbody>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when headers references <td> with columnheader or rowheader role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td role="columnheader" id="header1">Projects</td>
					<td role="rowheader" id="header2">Objective</td>
				</tr>
				<tr>
					<td headers="header1">15%</td>
					<td headers="header2">10%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when headers references <td> with dynamic role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td dynamic-role="role" id="header1">Projects</td>
				</tr>
				<tr>
					<td headers="header1">15%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup, { processAttribute });
		expect(report).toBeValid();
	});

	it("should not report when <th> headers references chain without cycles", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th colspan="2" id="header1">Projects</th>
					<th colspan="2" id="header2">Exams</th>
				</tr>
				<tr>
					<th id="e1" headers="header1">1</th>
					<th id="e2" headers="header1">2</th>
					<th id="p1" headers="header2">1</th>
					<th id="p2" headers="header2 p1">2</th>
				</tr>
				<tr>
					<td colspan="2" headers="header1 e1 e2">15%</td>
					<td headers="header2 p1">15%</td>
					<td headers="header2 p2">45%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when <th> headers references converge on the same header", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="top">Top</th>
				</tr>
				<tr>
					<th id="left" headers="top">Left</th>
					<th id="right" headers="top">Right</th>
				</tr>
				<tr>
					<th id="both" headers="left right">Both</th>
					<th headers="both">Cell</th>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when cell in nested table references <th> in the same nested table", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="outer">Outer</th>
				</tr>
				<tr>
					<td headers="outer">
						<table>
							<tr>
								<th id="inner">Inner</th>
							</tr>
							<tr>
								<td headers="inner">1</td>
							</tr>
						</table>
					</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when referenced element is missing (handled by no-missing-references)", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="header" headers="missing">Projects</th>
				</tr>
				<tr>
					<td headers="missing">15%</td>
					<td headers="header">10%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when headers attribute is empty or omitted", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td headers="">1</td>
					<td headers>2</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report when headers attribute is dynamic", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td id="foo" dynamic-headers="foo">1</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup, { processAttribute });
		expect(report).toBeValid();
	});

	it("should not report when cell is not inside a <table>", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<template>
				<td id="foo" headers="foo">1</td>
			</template>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report when headers references <th> in another table", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="headOfColumn1">Projects</th>
				</tr>
			</table>
			<table>
				<tr>
					<td headers="headOfColumn1">15%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element in the same <table> (valid-table-headers)
			   7 | 			<table>
			   8 | 				<tr>
			>  9 | 					<td headers="headOfColumn1">15%</td>
			     | 					             ^^^^^^^^^^^^^
			  10 | 				</tr>
			  11 | 			</table>
			  12 |
			Selector: table:nth-child(2) > tr > td"
		`);
	});

	it("should report when headers in nested table references <th> in outer table", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="outer">Outer</th>
				</tr>
				<tr>
					<td>
						<table>
							<tr>
								<td headers="outer">1</td>
							</tr>
						</table>
					</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element in the same <table> (valid-table-headers)
			   8 | 						<table>
			   9 | 							<tr>
			> 10 | 								<td headers="outer">1</td>
			     | 								             ^^^^^
			  11 | 							</tr>
			  12 | 						</table>
			  13 | 					</td>
			Selector: table > tr:nth-child(2) > td > table > tr > td"
		`);
	});

	it("should report when cell references itself", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th>Event Type</th>
				</tr>
				<tr>
					<td id="headerBday" headers="headerBday">Birthday</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must not reference the cell itself (valid-table-headers)
			   5 | 				</tr>
			   6 | 				<tr>
			>  7 | 					<td id="headerBday" headers="headerBday">Birthday</td>
			     | 					                             ^^^^^^^^^^
			   8 | 				</tr>
			   9 | 			</table>
			  10 |
			Selector: #headerBday"
		`);
	});

	it("should report when <th> cells reference each other", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="a" headers="b">A</th>
					<th id="b" headers="c">B</th>
					<th id="c" headers="a">C</th>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must not reference "b" as it leads back to this cell (circular reference) (valid-table-headers)
			  2 | 			<table>
			  3 | 				<tr>
			> 4 | 					<th id="a" headers="b">A</th>
			    | 					                    ^
			  5 | 					<th id="b" headers="c">B</th>
			  6 | 					<th id="c" headers="a">C</th>
			  7 | 				</tr>
			Selector: #a
			error: "headers" attribute must not reference "c" as it leads back to this cell (circular reference) (valid-table-headers)
			  3 | 				<tr>
			  4 | 					<th id="a" headers="b">A</th>
			> 5 | 					<th id="b" headers="c">B</th>
			    | 					                    ^
			  6 | 					<th id="c" headers="a">C</th>
			  7 | 				</tr>
			  8 | 			</table>
			Selector: #b
			error: "headers" attribute must not reference "a" as it leads back to this cell (circular reference) (valid-table-headers)
			  4 | 					<th id="a" headers="b">A</th>
			  5 | 					<th id="b" headers="c">B</th>
			> 6 | 					<th id="c" headers="a">C</th>
			    | 					                    ^
			  7 | 				</tr>
			  8 | 			</table>
			  9 |
			Selector: #c"
		`);
	});

	it("should report when headers references element inside a cell", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td><span id="headerProject">Projects</span></td>
				</tr>
				<tr>
					<td headers="headerProject">15%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element (valid-table-headers)
			   5 | 				</tr>
			   6 | 				<tr>
			>  7 | 					<td headers="headerProject">15%</td>
			     | 					             ^^^^^^^^^^^^^
			   8 | 				</tr>
			   9 | 			</table>
			  10 |
			Selector: table > tr:nth-child(2) > td"
		`);
	});

	it("should report when headers references <td> without header role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<td id="header1">Projects</td>
					<td role="cell" id="header2">Objective</td>
				</tr>
				<tr>
					<td headers="header1">15%</td>
					<td headers="header2">10%</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element (valid-table-headers)
			   6 | 				</tr>
			   7 | 				<tr>
			>  8 | 					<td headers="header1">15%</td>
			     | 					             ^^^^^^^
			   9 | 					<td headers="header2">10%</td>
			  10 | 				</tr>
			  11 | 			</table>
			Selector: table > tr:nth-child(2) > td:nth-child(1)
			error: "headers" attribute must reference a <th> element (valid-table-headers)
			   7 | 				<tr>
			   8 | 					<td headers="header1">15%</td>
			>  9 | 					<td headers="header2">10%</td>
			     | 					             ^^^^^^^
			  10 | 				</tr>
			  11 | 			</table>
			  12 |
			Selector: table > tr:nth-child(2) > td:nth-child(2)"
		`);
	});

	it("should not report cyclic reference through header cell in another table", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="a" headers="b">A</th>
					<th id="b" headers="c">B</th>
				</tr>
			</table>
			<table>
				<tr>
					<th id="c" headers="a">C</th>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element in the same <table> (valid-table-headers)
			  3 | 				<tr>
			  4 | 					<th id="a" headers="b">A</th>
			> 5 | 					<th id="b" headers="c">B</th>
			    | 					                    ^
			  6 | 				</tr>
			  7 | 			</table>
			  8 | 			<table>
			Selector: #b
			error: "headers" attribute must reference a <th> element in the same <table> (valid-table-headers)
			   8 | 			<table>
			   9 | 				<tr>
			> 10 | 					<th id="c" headers="a">C</th>
			     | 					                    ^
			  11 | 				</tr>
			  12 | 			</table>
			  13 |
			Selector: #c"
		`);
	});

	it("should not report cyclic reference through <td> without header role", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<table>
				<tr>
					<th id="a" headers="b">A</th>
					<td id="b" headers="a">B</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element (valid-table-headers)
			  2 | 			<table>
			  3 | 				<tr>
			> 4 | 					<th id="a" headers="b">A</th>
			    | 					                    ^
			  5 | 					<td id="b" headers="a">B</td>
			  6 | 				</tr>
			  7 | 			</table>
			Selector: #a"
		`);
	});

	it("should report each invalid token", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<p id="text">lorem ipsum</p>
			<table>
				<tr>
					<th id="valid">Valid</th>
					<td id="self" headers="valid text self missing">1</td>
				</tr>
			</table>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: "headers" attribute must reference a <th> element (valid-table-headers)
			  4 | 				<tr>
			  5 | 					<th id="valid">Valid</th>
			> 6 | 					<td id="self" headers="valid text self missing">1</td>
			    | 					                             ^^^^
			  7 | 				</tr>
			  8 | 			</table>
			  9 |
			Selector: #self
			error: "headers" attribute must not reference the cell itself (valid-table-headers)
			  4 | 				<tr>
			  5 | 					<th id="valid">Valid</th>
			> 6 | 					<td id="self" headers="valid text self missing">1</td>
			    | 					                                  ^^^^
			  7 | 				</tr>
			  8 | 			</table>
			  9 |
			Selector: #self"
		`);
	});

	it("should contain documentation", async () => {
		expect.assertions(4);
		const contexts: RuleContext[] = [
			"self-reference",
			"cyclic-reference",
			"not-header-cell",
			"different-table",
		];
		for (const context of contexts) {
			const docs = await htmlvalidate.getContextualDocumentation({
				ruleId: "valid-table-headers",
				context,
			});
			expect(docs).toMatchSnapshot();
		}
	});
});
