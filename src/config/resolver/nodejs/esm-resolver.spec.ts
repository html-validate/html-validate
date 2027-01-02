import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { type Source } from "../../../context";
import * as ResolveModule from "../../../resolve";
import { ConfigError } from "../../error";
import { determineRootDir } from "./determine-root-dir";
import { esmResolver } from "./esm-resolver";
import * as ImportFunctionModule from "./import-function";
import { type ImportError } from "./internal-import";

const NULL = "\u{0}";

let mockModules: Record<string, unknown>;
const mockResolve = jest.spyOn(ResolveModule, "importResolve");
const mockImport = ImportFunctionModule.importFunction as jest.Mock<(id: string) => unknown>; // mocked in jest.setup.cjs
const resolver = esmResolver();

function createMockedModule(name: string, content: unknown, options?: { default: boolean }): void {
	const { default: useDefault = true } = options ?? {};
	if (useDefault) {
		mockModules[name] = { default: content };
	} else {
		mockModules[name] = content;
	}
}

function moduleNotFound(name: string): never {
	const error = new Error(`No mocked module named "${name}"`) as ImportError;
	error.code = "MODULE_NOT_FOUND";
	throw error;
}

beforeEach(() => {
	mockModules = {};
	mockResolve.mockReset().mockImplementation((name: string) => {
		if (Object.hasOwn(mockModules, name)) {
			return new URL(`file:///${NULL}${name}`);
		}
		moduleNotFound(name);
	});
	mockImport.mockReset().mockImplementation((name) => {
		name = fileURLToPath(name);
		if (name.startsWith(`/${NULL}`)) {
			name = name.slice(2);
		}
		if (Object.hasOwn(mockModules, name)) {
			return mockModules[name];
		}
		moduleNotFound(name);
	});
});

it("should return null if no entry was found", async () => {
	expect.assertions(4);
	const elements = await resolver.resolveElements("non-existing", { cache: true });
	const config = await resolver.resolveConfig("non-existing", { cache: true });
	const plugin = await resolver.resolvePlugin("non-existing", { cache: true });
	const transfomer = await resolver.resolveTransformer("non-existing", { cache: true });
	expect(elements).toBeNull();
	expect(config).toBeNull();
	expect(plugin).toBeNull();
	expect(transfomer).toBeNull();
});

it("should return null if entry resolves to non-file protocol", async () => {
	expect.assertions(4);
	mockResolve.mockImplementation(() => {
		return new URL("https://example.net");
	});
	const elements = await resolver.resolveElements("non-file", { cache: true });
	const config = await resolver.resolveConfig("non-file", { cache: true });
	const plugin = await resolver.resolvePlugin("non-file", { cache: true });
	const transfomer = await resolver.resolveTransformer("non-file", { cache: true });
	expect(elements).toBeNull();
	expect(config).toBeNull();
	expect(plugin).toBeNull();
	expect(transfomer).toBeNull();
});

it("should throw original error", async () => {
	expect.assertions(4);
	mockResolve.mockImplementation(() => {
		throw new Error("mock error");
	});
	const elements = (): unknown => resolver.resolveElements("faulty-module", { cache: true });
	const config = (): unknown => resolver.resolveConfig("faulty-module", { cache: true });
	const plugin = (): unknown => resolver.resolvePlugin("faulty-module", { cache: true });
	const transfomer = (): unknown => resolver.resolveTransformer("faulty-module", { cache: true });
	await expect(elements).rejects.toThrow("mock error");
	await expect(config).rejects.toThrow("mock error");
	await expect(plugin).rejects.toThrow("mock error");
	await expect(transfomer).rejects.toThrow("mock error");
});

it.each(["MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND", "ERR_PACKAGE_PATH_NOT_EXPORTED"])(
	"should return null if module cannot be resolved (%s)",
	async (code) => {
		expect.assertions(4);
		mockResolve.mockImplementation(() => {
			const error = new Error("mock error") as ImportError;
			error.code = code;
			throw error;
		});
		const elements = await resolver.resolveElements("missing", { cache: true });
		const config = await resolver.resolveConfig("missing", { cache: true });
		const plugin = await resolver.resolvePlugin("missing", { cache: true });
		const transfomer = await resolver.resolveTransformer("missing", { cache: true });
		expect(elements).toBeNull();
		expect(config).toBeNull();
		expect(plugin).toBeNull();
		expect(transfomer).toBeNull();
	},
);

it("should throw ConfigError if resolved module fails to import", async () => {
	expect.assertions(3);
	/* module resolves (e.g. via package "exports") but the target file is missing */
	createMockedModule("broken-module", {});
	const original = new Error(
		`Cannot find module '/path/to/broken-module/index.mjs'`,
	) as ImportError;
	original.code = "ERR_MODULE_NOT_FOUND";
	mockImport.mockImplementation(() => {
		throw original;
	});
	const plugin = resolver.resolvePlugin("broken-module", { cache: true });
	await expect(plugin).rejects.toThrow(ConfigError);
	await expect(plugin).rejects.toThrow(`Cannot find module '/path/to/broken-module/index.mjs'`);
	await expect(plugin).rejects.toHaveProperty(
		"stack",
		expect.stringContaining(`Caused by: ${String(original.stack)}`),
	);
});

it("should throw ConfigError if module throws when evaluated", async () => {
	expect.assertions(2);
	createMockedModule("throwing-module", {});
	mockImport.mockImplementation(() => {
		throw new SyntaxError("Unexpected token");
	});
	const elements = resolver.resolveElements("throwing-module", { cache: true });
	await expect(elements).rejects.toThrow(ConfigError);
	await expect(elements).rejects.toThrow("Unexpected token");
});

it("should throw error if not using default export", async () => {
	expect.assertions(4);
	createMockedModule("named-export-only", {}, { default: false });
	const elements = (): unknown => resolver.resolveElements("named-export-only", { cache: true });
	const config = (): unknown => resolver.resolveConfig("named-export-only", { cache: true });
	const plugin = (): unknown => resolver.resolvePlugin("named-export-only", { cache: true });
	const transfomer = (): unknown =>
		resolver.resolveTransformer("named-export-only", { cache: true });
	await expect(elements).rejects.toThrow(`"named-export-only" does not have a default export`);
	await expect(config).rejects.toThrow(`"named-export-only" does not have a default export`);
	await expect(plugin).rejects.toThrow(`"named-export-only" does not have a default export`);
	await expect(transfomer).rejects.toThrow(`"named-export-only" does not have a default export`);
});

describe("resolveElements()", () => {
	it("should resolve elements from module", async () => {
		expect.assertions(1);
		createMockedModule("mock-elements", { "my-element": {} });
		const result = await resolver.resolveElements("mock-elements", { cache: true });
		expect(result).toEqual({ "my-element": {} });
	});
});

describe("resolveConfig()", () => {
	it("should resolve config from module", async () => {
		expect.assertions(1);
		createMockedModule("mock-config", { rules: { "my-rule": "error" } });
		const result = await resolver.resolveConfig("mock-config", { cache: true });
		expect(result).toStrictEqual({
			rules: { "my-rule": "error" },
		});
	});

	it("should expand relative paths to be relative to folder containing the module", async () => {
		expect.assertions(1);
		createMockedModule("/home/foo/projects/bar/mock-config", {
			elements: ["./my-elements", "other-elements"],
			extends: ["./my-extend", "other-extend"],
			plugins: ["./my-plugin", "other-plugin"],
		});
		const result = await resolver.resolveConfig("/home/foo/projects/bar/mock-config", {
			cache: true,
		});
		expect(result).toStrictEqual({
			elements: ["/home/foo/projects/bar/my-elements", "other-elements"],
			extends: ["/home/foo/projects/bar/my-extend", "other-extend"],
			plugins: ["/home/foo/projects/bar/my-plugin", "other-plugin"],
		});
	});
});

describe("resolvePlugin()", () => {
	it("should resolve plugin from module", async () => {
		expect.assertions(1);
		createMockedModule("mock-plugin", { name: "mock-plugin" });
		const result = await resolver.resolvePlugin("mock-plugin", { cache: true });
		expect(result).toEqual({ name: "mock-plugin" });
	});
});

describe("resolveTransformer()", () => {
	it("should resolve transformer function from module", async () => {
		expect.assertions(1);
		function foo(): Source[] {
			return [];
		}
		createMockedModule("mock-transformer", foo);
		const result = await resolver.resolveTransformer("mock-transformer", { cache: true });
		expect(result).toEqual(foo);
	});

	it("should throw helpful error when trying to load unregistered plugin as transformer", async () => {
		expect.assertions(1);
		createMockedModule("mock-plugin-unregistered", { transformer: {} });
		await expect(() => {
			return resolver.resolveTransformer("mock-plugin-unregistered", { cache: true });
		}).rejects.toThrowErrorMatchingInlineSnapshot(
			`"Module "mock-plugin-unregistered" is not a valid transformer. This looks like a plugin, did you forget to load the plugin first?"`,
		);
	});

	it("should throw error when trying to load garbage as transformer", async () => {
		expect.assertions(1);
		createMockedModule("mock-garbage", "foobar");
		await expect(() => {
			return resolver.resolveTransformer("mock-garbage", { cache: true });
		}).rejects.toThrowErrorMatchingInlineSnapshot(
			`"Module "mock-garbage" is not a valid transformer."`,
		);
	});
});

describe("<rootDir>", () => {
	it("should resolve item with <rootDir> (default root dir)", async () => {
		expect.assertions(1);
		const rootDir = determineRootDir();
		const resolver = esmResolver({});
		createMockedModule(path.join(rootDir, "mock-elements"), { "my-element": {} });
		const result = await resolver.resolveElements("<rootDir>/mock-elements", { cache: true });
		expect(result).toEqual({ "my-element": {} });
	});

	it("should resolve item with <rootDir> (explicit root dir)", async () => {
		expect.assertions(1);
		const rootDir = "/home/foo/project/bar";
		const resolver = esmResolver({ rootDir });
		createMockedModule(path.join(rootDir, "mock-elements"), { "my-element": {} });
		const result = await resolver.resolveElements("<rootDir>/mock-elements", { cache: true });
		expect(result).toEqual({ "my-element": {} });
	});
});
