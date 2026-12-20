import { describe, expect, it } from "@jest/globals";
import { decodeCharacterReferences } from "./decode-character-references";

it("should return text without character references as-is", () => {
	expect.assertions(2);
	expect(decodeCharacterReferences("")).toBe("");
	expect(decodeCharacterReferences("lorem ipsum")).toBe("lorem ipsum");
});

describe("numeric character references", () => {
	it("should decode decimal references", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#115;")).toBe("s");
		expect(decodeCharacterReferences("&#108;tr")).toBe("ltr");
	});

	it("should decode hexadecimal references with either case of x", () => {
		expect.assertions(3);
		expect(decodeCharacterReferences("&#x73;")).toBe("s");
		expect(decodeCharacterReferences("&#X73;")).toBe("s");
		expect(decodeCharacterReferences("&#x1F600;")).toBe("\u{1F600}");
	});

	it("should decode references without semicolon", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#115 ")).toBe("s ");
		expect(decodeCharacterReferences("&#x73")).toBe("s");
	});

	it("should replace null, surrogates and out-of-range code points with U+FFFD", () => {
		expect.assertions(4);
		expect(decodeCharacterReferences("&#0;")).toBe("\u{FFFD}");
		expect(decodeCharacterReferences("&#xD800;")).toBe("\u{FFFD}");
		expect(decodeCharacterReferences("&#x110000;")).toBe("\u{FFFD}");
		expect(decodeCharacterReferences("&#99999999999999999999;")).toBe("\u{FFFD}");
	});

	it("should replace C1 control code points with windows-1252 characters", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#x80;")).toBe("\u{20AC}");
		expect(decodeCharacterReferences("&#x81;")).toBe("\u{81}");
	});

	it("should keep references without digits as-is", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#;")).toBe("&#;");
		expect(decodeCharacterReferences("&#xZ;")).toBe("&#xZ;");
	});
});

describe("named character references", () => {
	it("should decode named references", () => {
		expect.assertions(4);
		expect(decodeCharacterReferences("&amp;")).toBe("&");
		expect(decodeCharacterReferences("&lt;&gt;")).toBe("<>");
		expect(decodeCharacterReferences("&nbsp;")).toBe("\u{A0}");
		expect(decodeCharacterReferences("a &amp; b")).toBe("a & b");
	});

	it("should decode references expanding to multiple code points", () => {
		expect.assertions(1);
		expect(decodeCharacterReferences("&NotEqualTilde;")).toBe("\u{2242}\u{338}");
	});

	it("should be case-sensitive", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&AMP;")).toBe("&");
		expect(decodeCharacterReferences("&Amp;")).toBe("&Amp;");
	});

	it("should keep unknown references and bare ampersands as-is", () => {
		expect.assertions(3);
		expect(decodeCharacterReferences("&foobar;")).toBe("&foobar;");
		expect(decodeCharacterReferences("&")).toBe("&");
		expect(decodeCharacterReferences("a & b")).toBe("a & b");
	});

	it("should decode legacy references without semicolon", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&amp")).toBe("&");
		expect(decodeCharacterReferences("&copy 2026")).toBe("\u{A9} 2026");
	});

	it("should keep legacy references followed by an alphanumeric character or equals sign as-is", () => {
		expect.assertions(3);
		expect(decodeCharacterReferences("?a=1&copy=2")).toBe("?a=1&copy=2");
		expect(decodeCharacterReferences("&ampx")).toBe("&ampx");
		expect(decodeCharacterReferences("&notit;")).toBe("&notit;");
	});

	it("should keep long alphanumeric runs without a matching reference as-is", () => {
		expect.assertions(2);
		const long = `&${"a".repeat(10_000)};`;
		expect(decodeCharacterReferences(long)).toBe(long);
		expect(decodeCharacterReferences("&CounterClockwiseContourIntegral;")).toBe("\u{2233}");
	});

	it("should decode the longest matching reference", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&notin;")).toBe("\u{2209}");
		expect(decodeCharacterReferences("&not;in")).toBe("\u{AC}in");
	});
});
