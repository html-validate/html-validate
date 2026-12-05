import { type AriaVersion, type NormalizedRole, getAriaData } from "@html-validate/w3c-data/aria";
import { describe, expect, it } from "@jest/globals";
import { getAriaAttributeData, getKnownAriaAttributes } from "./aria-attributes";

function getRoles(version: AriaVersion): Parameters<typeof getKnownAriaAttributes>[0] {
	return Object.values(getAriaData(version).default).filter((it) => it !== undefined);
}

describe("getKnownAriaAttributes()", () => {
	it("should include both properties and states", () => {
		expect.assertions(4);
		const known = getKnownAriaAttributes(getRoles("1.2"));
		expect(known.has("aria-label")).toBe(true);
		expect(known.has("aria-checked")).toBe(true);
		expect(known.has("aria-invalid")).toBe(true);
		expect(known.has("aria-valuenow")).toBe(true);
	});

	it("should not include unknown attributes", () => {
		expect.assertions(1);
		const known = getKnownAriaAttributes(getRoles("1.2"));
		expect(known.has("aria-foobar")).toBe(false);
	});

	it("should only include attributes from the given version", () => {
		expect.assertions(2);
		expect(getKnownAriaAttributes(getRoles("1.2")).has("aria-description")).toBe(false);
		expect(getKnownAriaAttributes(getRoles("1.3")).has("aria-description")).toBe(true);
	});

	it("should handle empty list of roles", () => {
		expect.assertions(1);
		expect(getKnownAriaAttributes([]).size).toBe(0);
	});
});

describe("getAriaAttributeData()", () => {
	function getRoleData(name: string): NormalizedRole {
		const role = getAriaData("1.2").getRoleData(name);
		if (!role) {
			throw new Error(`Unknown role "${name}"`);
		}
		return role;
	}

	it("should return data for property", () => {
		expect.assertions(1);
		const role = getRoleData("radio");
		expect(getAriaAttributeData(role, "aria-posinset")).toEqual(
			expect.objectContaining({ deprecated: false }),
		);
	});

	it("should return data for state", () => {
		expect.assertions(1);
		const role = getRoleData("radio");
		expect(getAriaAttributeData(role, "aria-checked")).toEqual(
			expect.objectContaining({ required: true }),
		);
	});

	it("should return data for inherited state", () => {
		expect.assertions(1);
		const role = getRoleData("radio");
		expect(getAriaAttributeData(role, "aria-invalid")).toEqual(
			expect.objectContaining({ inherited: true, deprecated: true }),
		);
	});

	it("should return undefined for unsupported attribute", () => {
		expect.assertions(1);
		const role = getRoleData("generic");
		expect(getAriaAttributeData(role, "aria-checked")).toBeUndefined();
	});
});
