import { beforeEach, expect, it, jest } from "@jest/globals";
import { type ResolvedConfig, Config, HtmlValidate } from "../..";
import { MemoryStream } from "../../test-helpers";
import { printConfig } from "./print-config";

let stdout: MemoryStream;

beforeEach(() => {
	stdout = new MemoryStream();
});

it("should print config for given filename", async () => {
	expect.assertions(3);
	const htmlvalidate = new HtmlValidate();
	const config = Config.defaultConfig().resolve() as ResolvedConfig;
	const getConfigFor = jest.spyOn(htmlvalidate, "getConfigFor").mockResolvedValue(config);
	const success = await printConfig(htmlvalidate, stdout, ["/path/to/my/file.html"]);
	expect(success).toBeTruthy();
	expect(getConfigFor).toHaveBeenCalledWith("/path/to/my/file.html");
	expect(stdout.toString()).toMatchInlineSnapshot(`
		"{
		  "extends": [],
		  "plugins": [],
		  "rules": {},
		  "transform": {}
		}
		"
	`);
});

it("should return unsuccessful if passing multiple filenames", async () => {
	expect.assertions(2);
	const htmlvalidate = new HtmlValidate();
	const success = await printConfig(htmlvalidate, stdout, [
		"/path/to/my/file.html",
		"/path/to/another/file.html",
	]);
	expect(success).toBeFalsy();
	expect(stdout.toString()).toMatchInlineSnapshot(`
		"\`--print-config\` expected a single filename but got multiple:

		  - /path/to/my/file.html
		  - /path/to/another/file.html

		"
	`);
});
