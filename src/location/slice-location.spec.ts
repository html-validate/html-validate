import { beforeEach, describe, expect, it } from "@jest/globals";
import { codeFrameColumns } from "../utils/code-frame-columns";
import { type Location, type LocationRW } from "./location";
import { sliceLocation } from "./slice-location";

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

/**
 * Render a codeframe for the given location in the source.
 *
 * The start marker is placed using `line` and `column` (not `offset`) so the
 * codeframe shows exactly what the line/column/size of the location refers
 * to.
 *
 * The first line is a summary of the location. Besides being useful in itself
 * it also works around jest inline snapshots failing to strip indentation
 * when the first line of the snapshot begins with whitespace (as codeframes
 * with leading context lines do).
 */
function codeframe(source: string, location: Location): string {
	const lines = source.split("\n");
	const lineOffset = lines.slice(0, location.line - 1).reduce((sum, it) => sum + it.length + 1, 0);
	const offset = lineOffset + location.column - 1;
	let line = location.line;
	let column = location.column;
	for (let i = 0; i < location.size; i++) {
		if (source.charAt(offset + i) === "\n") {
			line++;
			column = 1;
		} else {
			column++;
		}
	}
	const sourceLocation = {
		start: { line: location.line, column: location.column },
		end: { line, column },
	};
	const { filename, line: startLine, column: startColumn, size } = location;
	const header = `${filename}:${String(startLine)}:${String(startColumn)} (size ${String(size)})`;
	const frame = codeFrameColumns(source, sourceLocation);
	return `${codeframePrefix}${header}\n${frame}`;
}

describe("sliceLocation()", () => {
	const source = "0123456789";
	let location: LocationRW;

	beforeEach(() => {
		location = {
			filename: "-",
			offset: 0,
			line: 1,
			column: 1,
			size: 10,
		};
	});

	it("should handle falsy values", () => {
		expect.assertions(2);
		expect(sliceLocation(undefined, 1)).toBeNull();
		expect(sliceLocation(null, 1)).toBeNull();
	});

	it("should slice off beginning", () => {
		expect.assertions(2);
		const result = sliceLocation(location, 1);
		expect(result).toEqual({
			filename: "-",
			offset: 1,
			line: 1,
			column: 2,
			size: 9,
		});
		expect(codeframe(source, result)).toMatchInlineSnapshot(`
		-:1:2 (size 9)
		> 1 | 0123456789
		    |  ^^^^^^^^^
	`);
	});

	it("should slice off end", () => {
		expect.assertions(2);
		const result = sliceLocation(location, 0, 9);
		expect(result).toEqual({
			filename: "-",
			offset: 0,
			line: 1,
			column: 1,
			size: 9,
		});
		expect(codeframe(source, result)).toMatchInlineSnapshot(`
		-:1:1 (size 9)
		> 1 | 0123456789
		    | ^^^^^^^^^
	`);
	});

	it("should slice off end using negative index", () => {
		expect.assertions(2);
		const result = sliceLocation(location, 0, -2);
		expect(result).toEqual({
			filename: "-",
			offset: 0,
			line: 1,
			column: 1,
			size: 8,
		});
		expect(codeframe(source, result)).toMatchInlineSnapshot(`
		-:1:1 (size 8)
		> 1 | 0123456789
		    | ^^^^^^^^
	`);
	});

	it("should slice off both ends", () => {
		expect.assertions(2);
		const result = sliceLocation(location, 1, 9);
		expect(result).toEqual({
			filename: "-",
			offset: 1,
			line: 1,
			column: 2,
			size: 8,
		});
		expect(codeframe(source, result)).toMatchInlineSnapshot(`
		-:1:2 (size 8)
		> 1 | 0123456789
		    |  ^^^^^^^^
	`);
	});

	it("should handle missing size", () => {
		expect.assertions(1);
		/* @ts-expect-error -- typing does not allow this but want to ensure it still works */
		location.size = null;
		expect(sliceLocation(location, 1)).toEqual({
			filename: "-",
			offset: 1,
			line: 1,
			column: 2,
			size: null,
		});
	});

	it("should wrap line/column when newlines are present", () => {
		expect.assertions(4);
		const text = "foo\nbar baz\nspam";
		location.size = text.length;
		const result1 = sliceLocation(location, 8, 11, text);
		const result2 = sliceLocation(location, 12, 16, text);
		expect(result1).toEqual({
			filename: "-",
			offset: 8,
			line: 2,
			column: 5,
			size: 3,
		});
		expect(result2).toEqual({
			filename: "-",
			offset: 12,
			line: 3,
			column: 1,
			size: 4,
		});
		expect(codeframe(text, result1)).toMatchInlineSnapshot(`
		-:2:5 (size 3)
		  1 | foo
		> 2 | bar baz
		    |     ^^^
		  3 | spam
	`);
		expect(codeframe(text, result2)).toMatchInlineSnapshot(`
		-:3:1 (size 4)
		  1 | foo
		  2 | bar baz
		> 3 | spam
		    | ^^^^
	`);
	});

	it("should wrap column relative to the new line when location does not start at first column", () => {
		expect.assertions(6);
		const text = "foo\nbar baz\nspam";
		/* the location starts at column 10, i.e. there are 9 characters preceding it on the first line */
		const source = `123456789${text}`;
		location.column = 10;
		location.size = text.length;
		const result1 = sliceLocation(location, 1, 3, text);
		const result2 = sliceLocation(location, 8, 11, text);
		const result3 = sliceLocation(location, 12, 16, text);
		expect(result1).toEqual({
			filename: "-",
			offset: 1,
			line: 1,
			column: 11,
			size: 2,
		});
		expect(result2).toEqual({
			filename: "-",
			offset: 8,
			line: 2,
			column: 5,
			size: 3,
		});
		expect(result3).toEqual({
			filename: "-",
			offset: 12,
			line: 3,
			column: 1,
			size: 4,
		});
		expect(codeframe(source, result1)).toMatchInlineSnapshot(`
		-:1:11 (size 2)
		> 1 | 123456789foo
		    |           ^^
		  2 | bar baz
		  3 | spam
	`);
		expect(codeframe(source, result2)).toMatchInlineSnapshot(`
		-:2:5 (size 3)
		  1 | 123456789foo
		> 2 | bar baz
		    |     ^^^
		  3 | spam
	`);
		expect(codeframe(source, result3)).toMatchInlineSnapshot(`
		-:3:1 (size 4)
		  1 | 123456789foo
		  2 | bar baz
		> 3 | spam
		    | ^^^^
	`);
	});
});
