import { describe, expect, it } from "@jest/globals";
import { type Location } from "../location";
import { DynamicValue } from "./dynamic-value";
import { TokenList } from "./tokenlist";

const NBSP = "\u{A0}";

const location: Location = {
	filename: "mock",
	line: 1,
	column: 1,
	offset: 0,
	size: 20,
};

function locations(list: TokenList): Array<Pick<Location, "offset" | "size">> {
	return Array.from(list.iterator(), ({ location }) => ({
		offset: location.offset,
		size: location.size,
	}));
}

describe("TokenList", () => {
	describe("string delimiter", () => {
		it("should split string by delimiter", () => {
			expect.assertions(1);
			const list = new TokenList("foo,bar,baz", location, { delimiter: "," });
			expect(Array.from(list)).toEqual(["foo", "bar", "baz"]);
		});

		it("should retain empty tokens", () => {
			expect.assertions(4);
			expect(Array.from(new TokenList("foo,,bar", location, { delimiter: "," }))).toEqual([
				"foo",
				"",
				"bar",
			]);
			expect(Array.from(new TokenList("foo,", location, { delimiter: "," }))).toEqual(["foo", ""]);
			expect(Array.from(new TokenList(",", location, { delimiter: "," }))).toEqual(["", ""]);
			expect(Array.from(new TokenList("", location, { delimiter: "," }))).toEqual([""]);
		});

		it("should retain whitespace", () => {
			expect.assertions(1);
			const list = new TokenList(" foo , bar ", location, { delimiter: "," });
			expect(Array.from(list)).toEqual([" foo ", " bar "]);
		});

		it("should throw error if delimiter is empty", () => {
			expect.assertions(1);
			expect(() => new TokenList("foo", location, { delimiter: "" })).toThrow(
				"TokenList delimiter must not be empty",
			);
		});

		it("should handle multi-character delimiter", () => {
			expect.assertions(2);
			const list = new TokenList("foo::bar:baz", location, { delimiter: "::" });
			expect(Array.from(list)).toEqual(["foo", "bar:baz"]);
			expect(locations(list)).toEqual([
				{ offset: 0, size: 3 },
				{ offset: 5, size: 7 },
			]);
		});

		it("should return location of each token", () => {
			expect.assertions(1);
			const list = new TokenList("foo,,bar", location, { delimiter: "," });
			expect(locations(list)).toEqual([
				{ offset: 0, size: 3 },
				{ offset: 4, size: 0 },
				{ offset: 5, size: 3 },
			]);
		});
	});

	describe("regexp delimiter", () => {
		it("should split string by delimiter", () => {
			expect.assertions(2);
			const list = new TokenList("foo, bar ,baz", location, { delimiter: /\s*,\s*/ });
			expect(Array.from(list)).toEqual(["foo", "bar", "baz"]);
			expect(locations(list)).toEqual([
				{ offset: 0, size: 3 },
				{ offset: 5, size: 3 },
				{ offset: 10, size: 3 },
			]);
		});

		it("should handle global regexp", () => {
			expect.assertions(2);
			const delimiter = /,/g;
			expect(Array.from(new TokenList("foo,bar", location, { delimiter }))).toEqual(["foo", "bar"]);
			expect(Array.from(new TokenList("foo,bar", location, { delimiter }))).toEqual(["foo", "bar"]);
		});

		it("should match anchors against the original value", () => {
			expect.assertions(1);
			const list = new TokenList(",,x", location, { delimiter: /^,/ });
			expect(Array.from(list)).toEqual(["", ",x"]);
		});

		it("should match lookbehind against the original value", () => {
			expect.assertions(1);
			const list = new TokenList("a,,b", location, { delimiter: /(?<!,),/ });
			expect(Array.from(list)).toEqual(["a", ",b"]);
		});

		it("should not modify lastIndex of the delimiter", () => {
			expect.assertions(2);
			const delimiter = /,/g;
			delimiter.lastIndex = 2;
			const list = new TokenList("foo,bar", location, { delimiter });
			expect(Array.from(list)).toEqual(["foo", "bar"]);
			expect(delimiter.lastIndex).toBe(2);
		});

		it("should throw error if delimiter matches empty string", () => {
			expect.assertions(1);
			expect(() => new TokenList("foo", location, { delimiter: /,*/ })).toThrow(
				"TokenList delimiter must not match the empty string",
			);
		});
	});

	describe("trim", () => {
		it("should remove whitespace surrounding each token", () => {
			expect.assertions(2);
			const list = new TokenList(" foo ,\tbar\n, ", location, { delimiter: ",", trim: true });
			expect(Array.from(list)).toEqual(["foo", "bar", ""]);
			expect(locations(list)).toEqual([
				{ offset: 1, size: 3 },
				{ offset: 7, size: 3 },
				{ offset: 13, size: 0 },
			]);
		});

		it("should only remove ASCII whitespace", () => {
			expect.assertions(1);
			const list = new TokenList(`${NBSP}foo${NBSP}`, location, {
				delimiter: ",",
				trim: true,
			});
			expect(Array.from(list)).toEqual([`${NBSP}foo${NBSP}`]);
		});
	});

	describe("skipEmpty", () => {
		it("should exclude empty tokens", () => {
			expect.assertions(2);
			const list = new TokenList(",foo,,bar,", location, { delimiter: ",", skipEmpty: true });
			expect(Array.from(list)).toEqual(["foo", "bar"]);
			expect(locations(list)).toEqual([
				{ offset: 1, size: 3 },
				{ offset: 6, size: 3 },
			]);
		});

		it("should exclude tokens empty after trimming", () => {
			expect.assertions(1);
			const list = new TokenList("foo, ,bar", location, {
				delimiter: ",",
				trim: true,
				skipEmpty: true,
			});
			expect(Array.from(list)).toEqual(["foo", "bar"]);
		});

		it("should return empty list for empty string", () => {
			expect.assertions(1);
			const list = new TokenList("", location, { delimiter: ",", skipEmpty: true });
			expect(Array.from(list)).toEqual([]);
		});
	});

	it("should handle large number of tokens", () => {
		expect.assertions(3);
		const count = 500_000;
		const value = Array.from({ length: count }, () => "1").join(",");
		const list = new TokenList(value, null, { delimiter: "," });
		expect(list).toHaveLength(count);
		expect(list.item(0)).toBe("1");
		expect(list.item(count - 1)).toBe("1");
	});

	it("should handle null", () => {
		expect.assertions(2);
		const list = new TokenList(null, location, { delimiter: "," });
		expect(Array.from(list)).toEqual([]);
		expect(list.value).toBe("");
	});

	it("should handle DynamicValue", () => {
		expect.assertions(2);
		const list = new TokenList(new DynamicValue("foo"), location, { delimiter: "," });
		expect(Array.from(list)).toEqual([]);
		expect(list.value).toBe("foo");
	});

	it(".value should return original value", () => {
		expect.assertions(1);
		const list = new TokenList(" foo , bar ", location, { delimiter: ",", trim: true });
		expect(list.value).toBe(" foo , bar ");
	});

	it("should return plain arrays from inherited array methods", () => {
		expect.assertions(6);
		const list = new TokenList("foo,bar,baz", location, { delimiter: "," });
		const filtered = list.filter((it) => it !== "bar");
		const mapped = list.map((it) => it.toUpperCase());
		const sliced = list.slice(1);
		expect(filtered).toEqual(["foo", "baz"]);
		expect(mapped).toEqual(["FOO", "BAR", "BAZ"]);
		expect(sliced).toEqual(["bar", "baz"]);
		expect(Object.getPrototypeOf(filtered)).toBe(Array.prototype);
		expect(Object.getPrototypeOf(mapped)).toBe(Array.prototype);
		expect(Object.getPrototypeOf(sliced)).toBe(Array.prototype);
	});

	it("should have string value when created by static array methods", () => {
		expect.assertions(3);
		const list = TokenList.of("foo", "bar");
		expect(list).toBeInstanceOf(TokenList);
		expect(Array.from(list)).toEqual(["foo", "bar"]);
		expect(list).toHaveProperty("value", "");
	});

	it("should throw error when accessing location without base location", () => {
		expect.assertions(1);
		const list = new TokenList("foo", null, { delimiter: "," });
		expect(() => list.location(0)).toThrow(
			"Trying to access token location when base location isn't set",
		);
	});
});
