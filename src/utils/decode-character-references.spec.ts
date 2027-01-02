import { describe, expect, it } from "@jest/globals";
import { decodeCharacterReferences } from "./decode-character-references";

const GRINNING_FACE = "\u{1F600}";
const REPLACEMENT_CHARACTER = "\u{FFFD}";
const EURO_SIGN = "\u{20AC}";
const HIGH_OCTET_PRESET = "\u{81}";
const NO_BREAK_SPACE = "\u{A0}";
const MINUS_TILDE = "\u{2242}";
const COMBINING_LONG_SOLIDUS_OVERLAY = "\u{338}";
const COPYRIGHT_SIGN = "\u{A9}";
const ANTICLOCKWISE_CONTOUR_INTEGRAL = "\u{2233}";
const NOT_AN_ELEMENT_OF = "\u{2209}";
const NOT_SIGN = "\u{AC}";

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
		expect(decodeCharacterReferences("&#x1F600;")).toBe(GRINNING_FACE);
	});

	it("should decode references without semicolon", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#115 ")).toBe("s ");
		expect(decodeCharacterReferences("&#x73")).toBe("s");
	});

	it("should replace null, surrogates and out-of-range code points with U+FFFD", () => {
		expect.assertions(4);
		expect(decodeCharacterReferences("&#0;")).toBe(REPLACEMENT_CHARACTER);
		expect(decodeCharacterReferences("&#xD800;")).toBe(REPLACEMENT_CHARACTER);
		expect(decodeCharacterReferences("&#x110000;")).toBe(REPLACEMENT_CHARACTER);
		expect(decodeCharacterReferences("&#99999999999999999999;")).toBe(REPLACEMENT_CHARACTER);
	});

	it("should replace C1 control code points with windows-1252 characters", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&#x80;")).toBe(EURO_SIGN);
		expect(decodeCharacterReferences("&#x81;")).toBe(HIGH_OCTET_PRESET);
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
		expect(decodeCharacterReferences("&nbsp;")).toBe(NO_BREAK_SPACE);
		expect(decodeCharacterReferences("a &amp; b")).toBe("a & b");
	});

	it("should decode references expanding to multiple code points", () => {
		expect.assertions(1);
		expect(decodeCharacterReferences("&NotEqualTilde;")).toBe(
			`${MINUS_TILDE}${COMBINING_LONG_SOLIDUS_OVERLAY}`,
		);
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
		expect(decodeCharacterReferences("&copy 2026")).toBe(`${COPYRIGHT_SIGN} 2026`);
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
		expect(decodeCharacterReferences("&CounterClockwiseContourIntegral;")).toBe(
			ANTICLOCKWISE_CONTOUR_INTEGRAL,
		);
	});

	it("should decode the longest matching reference", () => {
		expect.assertions(2);
		expect(decodeCharacterReferences("&notin;")).toBe(NOT_AN_ELEMENT_OF);
		expect(decodeCharacterReferences("&not;in")).toBe(`${NOT_SIGN}in`);
	});
});
