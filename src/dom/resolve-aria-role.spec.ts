import { getAriaData } from "@html-validate/w3c-data/aria";
import { expect, it } from "@jest/globals";
import { type Location } from "../location";
import { MetaTable } from "../meta";
import { resolveAriaRole } from "./resolve-aria-role";
import { DynamicValue, HtmlElement } from ".";

const aria = getAriaData("1.2");

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

const { getRoleData } = getAriaData("1.2");

const table = new MetaTable();
table.loadFromObject({
	"implicit-generic": {
		aria: {
			implicitRole: "generic",
		},
	},
	"no-role": {},
});
table.init();

function createElement(tagName: string, role?: string | DynamicValue | null): HtmlElement {
	const element = HtmlElement.createElement(tagName, location, {
		meta: table.getMetaFor(tagName),
		aria,
	});
	if (role !== undefined) {
		element.setAttribute("role", role, location, location, location);
	}
	return element;
}

it("should resolve implicit role", () => {
	expect.assertions(3);
	const element = createElement("implicit-generic");
	const result = resolveAriaRole(element, getRoleData);
	expect(result).not.toBeNull();
	expect(result?.data.role).toBe("generic");
	expect(result?.explicit).toBe(false);
});

it("should resolve explicit role", () => {
	expect.assertions(3);
	const element = createElement("implicit-generic", "checkbox");
	const result = resolveAriaRole(element, getRoleData);
	expect(result).not.toBeNull();
	expect(result?.data.role).toBe("checkbox");
	expect(result?.explicit).toBe(true);
});

it("should use first defined role as fallback", () => {
	expect.assertions(1);
	const element = createElement("implicit-generic", "invalid checkbox button");
	const result = resolveAriaRole(element, getRoleData);
	expect(result?.data.role).toBe("checkbox");
});

it("should match roles case-insensitively", () => {
	expect.assertions(1);
	const element = createElement("implicit-generic", "Checkbox button");
	const result = resolveAriaRole(element, getRoleData);
	expect(result?.data.role).toBe("checkbox");
});

it("should skip abstract roles", () => {
	expect.assertions(1);
	const element = createElement("implicit-generic", "widget checkbox");
	const result = resolveAriaRole(element, getRoleData);
	expect(result?.data.role).toBe("checkbox");
});

it.each(["invalid", "widget"])("should return null for role %j", (role) => {
	expect.assertions(1);
	const element = createElement("implicit-generic", role);
	expect(resolveAriaRole(element, getRoleData)).toBeNull();
});

it.each(["", "  "])("should fall back to implicit role for empty role %j", (role) => {
	expect.assertions(2);
	const element = createElement("implicit-generic", role);
	const result = resolveAriaRole(element, getRoleData);
	expect(result?.data.role).toBe("generic");
	expect(result?.explicit).toBe(false);
});

it("should return null for empty role when element has no implicit role", () => {
	expect.assertions(1);
	const element = createElement("no-role", "");
	expect(resolveAriaRole(element, getRoleData)).toBeNull();
});

it("should fall back to implicit role for valueless role attribute", () => {
	expect.assertions(2);
	const element = createElement("implicit-generic", null);
	const result = resolveAriaRole(element, getRoleData);
	expect(result?.data.role).toBe("generic");
	expect(result?.explicit).toBe(false);
});

it("should return null for valueless role when element has no implicit role", () => {
	expect.assertions(1);
	const element = createElement("no-role", null);
	expect(resolveAriaRole(element, getRoleData)).toBeNull();
});

it("should return null for dynamic role", () => {
	expect.assertions(1);
	const element = createElement("implicit-generic", new DynamicValue("expr"));
	expect(resolveAriaRole(element, getRoleData)).toBeNull();
});

it("should return null when element has no role", () => {
	expect.assertions(1);
	const element = createElement("no-role");
	expect(resolveAriaRole(element, getRoleData)).toBeNull();
});
