import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ensureError, isUserError } from "../../../error";
import { importResolve } from "../../../resolve";
import { ConfigError } from "../../error";
import { type ResolverOptions } from "../resolver";
import { importFunction } from "./import-function";

/**
 * @internal
 */
export interface ImportError extends Error {
	code: string;
	requireStack?: string[];
}

/**
 * Error codes signalling that the module itself could not be resolved (as
 * opposed to a module that was found but failed to load).
 */
const notFoundCodes = new Set([
	"MODULE_NOT_FOUND" /* CJS `require.resolve(..)` */,
	"ERR_MODULE_NOT_FOUND" /* ESM `import.meta.resolve(..)` */,
	"ERR_PACKAGE_PATH_NOT_EXPORTED" /* subpath missing from package "exports" */,
]);

function isImportError(error: unknown): error is ImportError {
	return Boolean(error && typeof error === "object" && "code" in error);
}

/**
 * Resolve module id to an URL or `null` if the module cannot be found.
 */
function resolveModule(id: string, rootDir: string): URL | null {
	if (existsSync(id)) {
		return pathToFileURL(id);
	}
	const moduleName = id.replace("<rootDir>", () => rootDir);
	try {
		return importResolve(moduleName);
	} catch (err: unknown) {
		if (isImportError(err) && notFoundCodes.has(err.code)) {
			return null;
		}
		throw err;
	}
}

/**
 * Cachebusting in ESM is tricky, we cannot flush the cache of the old import
 * but a common workaround is to append ?something to the path. It only works
 * with absolute paths though so we must first use `import.meta.resolve(..)`
 * which doesn't play nice with CJS. Then we will leak memory each time a
 * fresh copy is loaded and there doesn't seem to be a way to deal with this
 * yet. We use the file mtime to at least try to retain the copy as long as
 * possible but this will fail for transitive imports but at least with
 * directly loaded configurations it would reload property.
 */
/* istanbul ignore next: the tests only runs the cached versions */
async function cacheBust(url: URL): Promise<URL> {
	const stat = await fs.stat(url);
	url.searchParams.append("mtime", String(stat.mtime.getTime()));
	return url;
}

async function importModule<T>(id: string, url: URL, cache: boolean): Promise<T> {
	/* istanbul ignore next: the tests only runs the cached versions */
	const resolved = cache ? url : await cacheBust(url);
	const moduleName = resolved.href;
	const { default: defaultImport } = (await importFunction(moduleName)) as { default: T };
	if (!defaultImport) {
		throw new ConfigError(`"${id}" does not have a default export`);
	}
	return defaultImport;
}

/**
 * @internal
 */
export async function internalImport<T = unknown>(
	id: string,
	rootDir: string,
	{ cache }: ResolverOptions,
): Promise<T | null> {
	/* this is a workaround for rollup which mangles import attributes so we
	 * cannot use `import(.., { with: { type: "json" } })` to import a JSON
	 * file. */
	/* istanbul ignore if: workaround, not tested, should be removed if the compiler bug is fixed */
	if (id.endsWith(".json")) {
		const content = await fs.readFile(id, "utf-8");
		return JSON.parse(content) as T;
	}

	try {
		const url = resolveModule(id, rootDir);
		if (url?.protocol !== "file:") {
			return null;
		}
		return await importModule<T>(id, url, cache);
	} catch (err: unknown) {
		/* the module was found but failed to load (e.g. the file is missing or a
		 * transitive import failed), this is caused by the users configuration
		 * or environment rather than a bug in html-validate */
		if (isUserError(err)) {
			throw err;
		}
		const error = ensureError(err);
		throw new ConfigError(error.message, error);
	}
}
