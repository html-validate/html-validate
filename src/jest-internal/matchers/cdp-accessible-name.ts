/*
 * Opt-in CDP checks: run `HTML_VALIDATE_CDP=1 npx jest <test-file>`.
 * Set CHROME_BIN if Chrome is not at /opt/google/chrome/chrome.
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll } from "@jest/globals";
import { type MatcherContext, type SyncExpectationResult } from "expect";

declare module "expect" {
	interface Matchers<R extends void | Promise<void>, T = unknown> {
		/**
		 * Compare an expected accessible name with Chrome's computed name, using Chrome as an
		 * independent oracle to verify assumptions about accessible-name computation.
		 *
		 * CDP checks are opt-in. Enable them by setting `HTML_VALIDATE_CDP=1` when running Jest:
		 * `env HTML_VALIDATE_CDP=1 npx jest <test-file>`.
		 *
		 * @internal
		 */
		cdpAccessibleName(
			selector: string,
			expectedName: string,
		): T extends string ? Promise<R> : never;

		/**
		 * Compare an expected ARIA role with the role Chrome exposes in its accessibility tree,
		 * using Chrome as an independent oracle to verify assumptions about role resolution.
		 *
		 * CDP checks are opt-in. Enable them by setting `HTML_VALIDATE_CDP=1` when running Jest:
		 * `env HTML_VALIDATE_CDP=1 npx jest <test-file>`.
		 *
		 * @internal
		 */
		cdpRole(selector: string, expectedRole: string): T extends string ? Promise<R> : never;
	}
}

interface CdpAXNode {
	role: string;
	name: string;
	ignored: boolean;
}

/* Subset of the CDP protocol types used by the matchers */

interface CdpTarget {
	id: string;
	webSocketDebuggerUrl: string;
}

interface CdpProtocolAXNode {
	backendDOMNodeId?: number;
	role?: { value?: unknown };
	name?: { value?: unknown };
	ignored?: boolean;
}

interface CdpMethods {
	"Accessibility.enable": { params: undefined; result: unknown };
	"Accessibility.getPartialAXTree": {
		params: { nodeId: number; fetchRelatives: boolean };
		result: { nodes: CdpProtocolAXNode[] };
	};
	"Accessibility.getFullAXTree": { params: undefined; result: { nodes: CdpProtocolAXNode[] } };
	"DOM.enable": { params: undefined; result: unknown };
	"DOM.getDocument": { params: { depth: number }; result: { root: { nodeId: number } } };
	"DOM.querySelector": {
		params: { nodeId: number; selector: string };
		result: { nodeId: number };
	};
	"DOM.describeNode": { params: { nodeId: number }; result: { node: { backendNodeId: number } } };
	"Page.enable": { params: undefined; result: unknown };
	"Page.navigate": { params: { url: string }; result: { errorText?: string } };
	"Runtime.enable": { params: undefined; result: unknown };
	"Runtime.evaluate": {
		params: { expression: string; awaitPromise: boolean; returnByValue: boolean };
		result: unknown;
	};
}

interface CdpResponse {
	id?: number;
	result?: unknown;
	error?: { code: number; message: string };
}

/**
 * Minimal Chrome DevTools Protocol client: JSON-RPC over the global `WebSocket`.
 */
class CdpClient {
	private readonly socket: WebSocket;
	private readonly pending = new Map<
		number,
		{ resolve: (result: unknown) => void; reject: (error: Error) => void }
	>();
	private nextId = 1;

	private constructor(socket: WebSocket) {
		this.socket = socket;
		socket.addEventListener("message", (event: MessageEvent<string>) => {
			this.onMessage(event.data);
		});
		socket.addEventListener("close", () => {
			this.rejectAll(new Error("CDP connection closed"));
		});
	}

	public static async connect(url: string): Promise<CdpClient> {
		const socket = new WebSocket(url);
		await new Promise<void>((resolve, reject) => {
			socket.addEventListener("open", () => {
				resolve();
			});
			socket.addEventListener("error", () => {
				reject(new Error(`Failed to connect to CDP endpoint ${url}`));
			});
		});
		return new CdpClient(socket);
	}

	public send<K extends keyof CdpMethods>(
		method: K,
		...args: CdpMethods[K]["params"] extends undefined ? [] : [params: CdpMethods[K]["params"]]
	): Promise<CdpMethods[K]["result"]> {
		const [params] = args;
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			if (this.socket.readyState !== WebSocket.OPEN) {
				reject(new Error(`CDP connection is not open, cannot send ${method}`));
				return;
			}
			this.pending.set(id, { resolve, reject });
			this.socket.send(JSON.stringify({ id, method, params }));
		});
	}

	public close(): Promise<void> {
		if (this.socket.readyState === WebSocket.CLOSED) {
			return Promise.resolve();
		}
		return new Promise((resolve) => {
			this.socket.addEventListener("close", () => {
				resolve();
			});
			this.socket.close();
		});
	}

	private onMessage(data: string): void {
		const message = JSON.parse(data) as CdpResponse;
		/* events have no id and are ignored */
		if (message.id === undefined) {
			return;
		}
		const handler = this.pending.get(message.id);
		if (!handler) {
			return;
		}
		this.pending.delete(message.id);
		if (message.error) {
			handler.reject(new Error(`CDP error ${message.error.code}: ${message.error.message}`));
		} else {
			handler.resolve(message.result);
		}
	}

	private rejectAll(error: Error): void {
		for (const { reject } of this.pending.values()) {
			reject(error);
		}
		this.pending.clear();
	}
}

const CDP_ENABLED = process.env["HTML_VALIDATE_CDP"] === "1";
const cdpState: {
	client?: CdpClient;
	port?: number;
	targetId?: string;
	profileDir?: string;
	operationQueue: Promise<void>;
} = { operationQueue: Promise.resolve() };

function isDynamicMarkup(markup: string): boolean {
	const DYNAMIC_ATTRIBUTE_PATTERN = /\b(?:dynamic-[\w-]+|bind-[\w-]+)\s*=/i;
	const TEMPLATE_ATTRIBUTE_PATTERN = /\s:[\w-]+\s*=|\bv-bind:[\w-]+\s*=/i;
	const TEMPLATE_INTERPOLATION_PATTERN = /\{\{|\$\{/;
	return (
		DYNAMIC_ATTRIBUTE_PATTERN.test(markup) ||
		TEMPLATE_ATTRIBUTE_PATTERN.test(markup) ||
		TEMPLATE_INTERPOLATION_PATTERN.test(markup)
	);
}

async function connectCdpBrowser(): Promise<void> {
	const port = Number(process.env["HTML_VALIDATE_CDP_PORT"]);
	const profileDir = process.env["HTML_VALIDATE_CDP_PROFILE_DIR"];
	if (!Number.isSafeInteger(port) || !profileDir) {
		throw new Error("CDP browser was not initialized by Jest global setup");
	}
	const response = await fetch(`http://127.0.0.1:${String(port)}/json/new?about:blank`, {
		method: "PUT",
	});
	if (!response.ok) {
		throw new Error(`Failed to create CDP target: ${response.status} ${response.statusText}`);
	}
	const { id: targetId, webSocketDebuggerUrl } = (await response.json()) as CdpTarget;
	cdpState.port = port;
	cdpState.profileDir = profileDir;
	cdpState.targetId = targetId;
	const client = await CdpClient.connect(webSocketDebuggerUrl);
	cdpState.client = client;
	await Promise.all([
		client.send("Accessibility.enable"),
		client.send("DOM.enable"),
		client.send("Page.enable"),
		client.send("Runtime.enable"),
	]);
}

function getFixturePath(
	markup: string,
	profileDir: string,
	test: { testPath?: string; currentTestName?: string },
): string {
	const { testPath = "", currentTestName = "" } = test;
	const markupHash = createHash("sha256")
		.update(markup)
		.update(testPath)
		.update(currentTestName)
		.digest("hex");
	return path.join(profileDir, `fixture-${markupHash}.html`);
}

async function getCdpAXNode(
	markup: string,
	selector: string,
	test: {
		testPath?: string;
		currentTestName?: string;
	},
): Promise<CdpAXNode> {
	// eslint-disable-next-line unicorn/prefer-await -- Promise chaining serializes shared CDP target operations.
	const operation = cdpState.operationQueue.then(() => {
		return readCdpAXNode(markup, selector, test);
	});
	// eslint-disable-next-line unicorn/prefer-await -- Keep the queue available after either outcome.
	cdpState.operationQueue = operation.then(() => undefined).catch(() => undefined);
	return operation;
}

function toCdpAXNode(axNode: CdpProtocolAXNode | undefined): CdpAXNode {
	const role = axNode?.role?.value;
	const name = axNode?.name?.value;
	return {
		role: typeof role === "string" ? role : "",
		name: typeof name === "string" ? name : "",
		ignored: axNode?.ignored ?? false,
	};
}

async function readCdpAXNode(
	markup: string,
	selector: string,
	test: {
		testPath?: string;
		currentTestName?: string;
	},
): Promise<CdpAXNode> {
	const { client, profileDir } = cdpState;
	if (!client || !profileDir) {
		throw new Error("CDP browser is not available");
	}

	const fixturePath = getFixturePath(markup, profileDir, test);
	await fs.writeFile(fixturePath, `<!doctype html><meta charset="utf-8">${markup}`);
	try {
		const navigation = await client.send("Page.navigate", { url: pathToFileURL(fixturePath).href });
		if (navigation.errorText) {
			throw new Error(navigation.errorText);
		}
		await client.send("Runtime.evaluate", {
			expression:
				"new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
			awaitPromise: true,
			returnByValue: true,
		});
		const { root } = await client.send("DOM.getDocument", { depth: -1 });
		const { nodeId } = await client.send("DOM.querySelector", { nodeId: root.nodeId, selector });
		if (!nodeId) {
			throw new Error(`CDP selector did not match: ${selector}`);
		}
		const { node } = await client.send("DOM.describeNode", { nodeId });
		const { nodes: partialNodes } = await client.send("Accessibility.getPartialAXTree", {
			nodeId,
			fetchRelatives: true,
		});
		let axNode = partialNodes.find(
			(candidate) => candidate.backendDOMNodeId === node.backendNodeId,
		);
		if (!axNode) {
			const { nodes: fullNodes } = await client.send("Accessibility.getFullAXTree");
			axNode = fullNodes.find((candidate) => candidate.backendDOMNodeId === node.backendNodeId);
		}
		return toCdpAXNode(axNode);
	} finally {
		await fs.unlink(fixturePath);
	}
}

/**
 * Returns a matcher result if the CDP assertion should not run (invalid input,
 * CDP disabled or dynamic markup), otherwise `null`.
 */
function skipCdpAssertion(markup: unknown): SyncExpectationResult | null {
	if (typeof markup !== "string") {
		return {
			pass: false,
			message: () => "CDP assertion expects markup to be a string",
		};
	}
	if (!CDP_ENABLED) {
		return {
			pass: true,
			message: () => "CDP assertion disabled; set HTML_VALIDATE_CDP=1 to enable",
		};
	}
	if (isDynamicMarkup(markup)) {
		return { pass: true, message: () => "CDP assertion skipped for dynamic or template markup" };
	}
	return null;
}

export async function cdpAccessibleName(
	this: MatcherContext,
	markup: unknown,
	selector: string,
	expectedName: string,
): Promise<SyncExpectationResult> {
	const skip = skipCdpAssertion(markup);
	if (skip) {
		return skip;
	}
	const { name: actualName } = await getCdpAXNode(markup as string, selector, this);
	return {
		pass: actualName === expectedName,
		message: () =>
			`Expected Chrome accessible name ${JSON.stringify(expectedName)}, received ${JSON.stringify(actualName)} for ${selector}`,
	};
}

export async function cdpRole(
	this: MatcherContext,
	markup: unknown,
	selector: string,
	expectedRole: string,
): Promise<SyncExpectationResult> {
	const skip = skipCdpAssertion(markup);
	if (skip) {
		return skip;
	}
	const { role: actualRole } = await getCdpAXNode(markup as string, selector, this);
	return {
		pass: actualRole === expectedRole,
		message: () =>
			`Expected Chrome role ${JSON.stringify(expectedRole)}, received ${JSON.stringify(actualRole)} for ${selector}`,
	};
}

beforeAll(async () => {
	if (CDP_ENABLED) {
		await connectCdpBrowser();
	}
}, 30_000);

afterAll(async () => {
	await cdpState.client?.close();
	const { port, targetId } = cdpState;
	if (port === undefined || !targetId) {
		return;
	}
	await fetch(`http://127.0.0.1:${String(port)}/json/close/${targetId}`);
});
