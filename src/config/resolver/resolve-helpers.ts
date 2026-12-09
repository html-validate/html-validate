import { UserError } from "../../error";
import { type MetaDataTable } from "../../meta";
import { type Plugin } from "../../plugin";
import { type Transformer } from "../../transform/transformer";
import { isThenable } from "../../utils/is-thenable";
import { type ConfigData } from "../config-data";
import { type Resolver, type ResolverOptions } from "./resolver";

type BoundResolver<K extends keyof Resolver> = Resolver & Required<Pick<Resolver, K>>;

function haveResolver<K extends keyof Resolver>(
	key: K,
	value: Resolver,
): value is BoundResolver<K> {
	return Object.hasOwn(value, key);
}

function haveConfigResolver(value: Resolver): value is BoundResolver<"resolveConfig"> {
	return haveResolver("resolveConfig", value);
}

function haveElementsResolver(value: Resolver): value is BoundResolver<"resolveElements"> {
	return haveResolver("resolveElements", value);
}

function havePluginResolver(value: Resolver): value is BoundResolver<"resolvePlugin"> {
	return haveResolver("resolvePlugin", value);
}

function haveTransformerResolver(value: Resolver): value is BoundResolver<"resolveTransformer"> {
	return haveResolver("resolveTransformer", value);
}

/**
 * Continue resolving asynchronously from a pending result. If the pending
 * result is `null` the remaining resolvers are queried.
 *
 * The pending promise must be awaited (instead of discarded and recreated by
 * the async variant) or a rejection would end up unhandled.
 */
async function continueAsync<T>(pending: Promise<T | null>, next: () => Promise<T>): Promise<T> {
	const result = await pending;
	return result ?? next();
}

/**
 * @internal
 */
export function resolveConfig(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): ConfigData | Promise<ConfigData> {
	for (const [index, resolver] of resolvers.entries()) {
		if (!haveConfigResolver(resolver)) {
			continue;
		}
		const config = resolver.resolveConfig(id, options);
		if (isThenable(config)) {
			return continueAsync(config, () =>
				resolveConfigAsync(resolvers.slice(index + 1), id, options),
			);
		}
		if (config) {
			return config;
		}
	}
	throw new UserError(`Failed to load configuration from "${id}"`);
}

/**
 * @internal
 */
export async function resolveConfigAsync(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Promise<ConfigData> {
	for (const resolver of resolvers) {
		if (!haveConfigResolver(resolver)) {
			continue;
		}
		const config = await resolver.resolveConfig(id, options);
		if (config) {
			return config;
		}
	}
	throw new UserError(`Failed to load configuration from "${id}"`);
}

/**
 * @internal
 */
export function resolveElements(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): MetaDataTable | Promise<MetaDataTable> {
	for (const [index, resolver] of resolvers.entries()) {
		if (!haveElementsResolver(resolver)) {
			continue;
		}
		const elements = resolver.resolveElements(id, options);
		if (isThenable(elements)) {
			return continueAsync(elements, () =>
				resolveElementsAsync(resolvers.slice(index + 1), id, options),
			);
		}
		if (elements) {
			return elements;
		}
	}
	throw new UserError(`Failed to load elements from "${id}"`);
}

/**
 * @internal
 */
export async function resolveElementsAsync(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Promise<MetaDataTable> {
	for (const resolver of resolvers) {
		if (!haveElementsResolver(resolver)) {
			continue;
		}
		const elements = await resolver.resolveElements(id, options);
		if (elements) {
			return elements;
		}
	}
	throw new UserError(`Failed to load elements from "${id}"`);
}

/**
 * @internal
 */
export function resolvePlugin(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Plugin | Promise<Plugin> {
	for (const [index, resolver] of resolvers.entries()) {
		if (!havePluginResolver(resolver)) {
			continue;
		}
		const plugin = resolver.resolvePlugin(id, options);
		if (isThenable(plugin)) {
			return continueAsync(plugin, () =>
				resolvePluginAsync(resolvers.slice(index + 1), id, options),
			);
		}
		if (plugin) {
			return plugin;
		}
	}
	throw new UserError(`Failed to load plugin from "${id}"`);
}

/**
 * @internal
 */
export async function resolvePluginAsync(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Promise<Plugin> {
	for (const resolver of resolvers) {
		if (!havePluginResolver(resolver)) {
			continue;
		}
		const plugin = await resolver.resolvePlugin(id, options);
		if (plugin) {
			return plugin;
		}
	}
	throw new UserError(`Failed to load plugin from "${id}"`);
}

/**
 * @internal
 */
export function resolveTransformer(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Transformer | Promise<Transformer> {
	for (const [index, resolver] of resolvers.entries()) {
		if (!haveTransformerResolver(resolver)) {
			continue;
		}
		const transformer = resolver.resolveTransformer(id, options);
		if (isThenable(transformer)) {
			return continueAsync(transformer, () =>
				resolveTransformerAsync(resolvers.slice(index + 1), id, options),
			);
		}
		if (transformer) {
			return transformer;
		}
	}
	throw new UserError(`Failed to load transformer from "${id}"`);
}

/**
 * @internal
 */
export async function resolveTransformerAsync(
	resolvers: Resolver[],
	id: string,
	options: ResolverOptions,
): Promise<Transformer> {
	for (const resolver of resolvers) {
		if (!haveTransformerResolver(resolver)) {
			continue;
		}
		const transformer = await resolver.resolveTransformer(id, options);
		if (transformer) {
			return transformer;
		}
	}
	throw new UserError(`Failed to load transformer from "${id}"`);
}
