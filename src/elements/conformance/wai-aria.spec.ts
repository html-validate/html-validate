/**
 * Conformance tests for WAI-ARIA specification
 * https://www.w3.org/TR/wai-aria
 */

import fs from "node:fs";
import path from "node:path";
import { getAriaData } from "@html-validate/w3c-data/aria";
import { describe, expect, it } from "@jest/globals";
import "html-validate/jest";
import { DEFAULT_ARIA_VERSION } from "../../config/aria-version";
import { type Source } from "../../context";
import { type HtmlElement } from "../../dom";
import { HtmlValidate } from "../../htmlvalidate";
import { ariaNaming } from "../../rules/helper";
import waiAria from "./wai-aria";

/* abstract roles cannot be used by authors and are ignored when resolving the
 * role of an element (see `no-abstract-role`) */
const { getRoleData } = getAriaData(DEFAULT_ARIA_VERSION);
const authorRoles = waiAria.filter(({ role }) => getRoleData(role)?.category !== "abstract");

const htmlvalidate = new HtmlValidate({
	root: true,
	extends: ["html-validate:recommended"],
	elements: ["html5"],
});

async function getElement(role: string): Promise<HtmlElement | null> {
	const source: Source = {
		data: `<div role="${role}"></role>`,
		filename: "inline",
		line: 1,
		column: 1,
		offset: 0,
	};
	const parser = await htmlvalidate.getParserFor(source);
	const doc = parser.parseHtml(source.data);
	return doc.querySelector("div");
}

async function naming(role: string): Promise<string | null> {
	const element = await getElement(role);
	if (!element) {
		return null;
	}
	return ariaNaming(element);
}

describe("§5 The Roles Model", () => {
	describe("§5.2.8.5 Roles Supporting Name from Content", () => {
		it.each(authorRoles)("$role", async ({ role, naming: expectedNaming }) => {
			expect.assertions(1);
			const result = await naming(role);
			expect(result).toBe(expectedNaming);
		});
	});
});

describe("validator test-files", () => {
	const mapping = {
		"abstract-roles-prohibited.html": {
			"no-abstract-role": "error",
		},
	} as const;

	const fixtureDir = "test-files/wai-aria";
	const files = fs
		.globSync("*.html", { cwd: fixtureDir })
		.map((it) => it.replaceAll("\\", "/")) as Array<keyof typeof mapping>;

	it.each(files)("%s", async (filename) => {
		expect.assertions(1);
		const filePath = path.join(fixtureDir, filename);
		const htmlvalidate = new HtmlValidate({
			root: true,
			rules: mapping[filename],
		});
		const report = await htmlvalidate.validateFile(filePath);
		expect(report).toMatchCodeframe();
	});
});
