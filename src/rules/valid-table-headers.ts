import {
	type DOMInternalID,
	type DOMTree,
	type HtmlElement,
	DOMTokenList,
	generateIdSelector,
	isStaticAttribute,
} from "../dom";
import { type DOMReadyEvent } from "../event";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";

export type RuleContext =
	"self-reference" | "cyclic-reference" | "not-header-cell" | "different-table";

const headerRoles = new Set(["columnheader", "rowheader"]);

/**
 * Get the static tokens of the `headers` attribute, or `null` if the attribute
 * is missing, empty or dynamic.
 */
function getHeaders(node: HtmlElement): DOMTokenList | null {
	const attr = node.getAttribute("headers");
	if (!isStaticAttribute(attr) || !attr.value) {
		return null;
	}
	return new DOMTokenList(attr.value, attr.valueLocation);
}

/**
 * Get the element referenced by the given id, ignoring missing ids (handled by
 * `no-missing-references`).
 */
function getTarget(document: DOMTree, id: string): HtmlElement | null {
	return document.querySelector(generateIdSelector(id));
}

/**
 * Test if the element is a header cell: a `<th>` or a `<td>` with a header
 * role (not conforming HTML but behaves the same in assistive technology).
 */
function isHeaderCell(target: HtmlElement): boolean {
	if (target.is("th")) {
		return true;
	}
	if (!target.is("td")) {
		return false;
	}
	/* if the role cannot be determined (e.g. dynamic) we assume it is valid */
	const role = target.nominalRole;
	return role === null || headerRoles.has(role);
}

/**
 * Test if the element belongs to the given `<table>` (nested tables are
 * separate tables).
 */
function isInTable(target: HtmlElement, table: HtmlElement): boolean {
	const targetTable = target.closest("table");
	return targetTable !== null && table.isSameNode(targetTable);
}

/**
 * Test if `needle` is (indirectly) referenced by the `headers` attribute of
 * `start`, i.e. if following the `headers` references from `start` eventually
 * leads back to `needle`. Only references to header cells in the same table are
 * followed, other references are reported separately.
 */
function isReachable(
	document: DOMTree,
	table: HtmlElement,
	start: HtmlElement,
	needle: HtmlElement,
): boolean {
	const visited = new Set<DOMInternalID>();
	const queue = [start];
	let current: HtmlElement | undefined;
	while ((current = queue.shift())) {
		if (current.isSameNode(needle)) {
			return true;
		}
		if (visited.has(current.unique)) {
			continue;
		}
		visited.add(current.unique);
		const tokens = getHeaders(current)?.iterator() ?? [];
		for (const { item } of tokens) {
			const target = getTarget(document, item);
			if (target && isHeaderCell(target) && isInTable(target, table)) {
				queue.push(target);
			}
		}
	}
	return false;
}

export default class ValidTableHeaders extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		const url = ruleDocumentationUrl(__filename);
		switch (context) {
			case "self-reference":
				return {
					description:
						"The `headers` attribute of a table cell must not reference the cell itself.",
					url,
				};
			case "cyclic-reference":
				return {
					description:
						"The `headers` attribute of a table cell must not indirectly reference the cell itself through the `headers` attribute of another cell.",
					url,
				};
			case "not-header-cell":
				return {
					description: "The `headers` attribute of a table cell must reference `<th>` elements.",
					url,
				};
			case "different-table":
				return {
					description:
						"The `headers` attribute of a table cell must reference `<th>` elements in the same `<table>` as the cell.",
					url,
				};
		}
	}

	public setup(): void {
		this.on("dom:ready", (event: DOMReadyEvent) => {
			const { document } = event;
			for (const node of document.querySelectorAll("td[headers], th[headers]")) {
				this.validateCell(document, node);
			}
		});
	}

	private validateCell(document: DOMTree, node: HtmlElement): void {
		const tokens = getHeaders(node);
		const table = node.closest("table");
		if (!tokens || !table) {
			return;
		}
		for (const { item, location } of tokens.iterator()) {
			const target = getTarget(document, item);
			if (!target) {
				continue;
			}
			const context = this.getError(document, node, table, target);
			if (!context) {
				continue;
			}
			this.report({
				node,
				message: this.getMessage(context, item),
				location,
				context,
				related: context === "self-reference" ? [] : [{ kind: "element", node: target }],
			});
		}
	}

	private getError(
		document: DOMTree,
		node: HtmlElement,
		table: HtmlElement,
		target: HtmlElement,
	): RuleContext | null {
		if (target.isSameNode(node)) {
			return "self-reference";
		}
		if (!isHeaderCell(target)) {
			return "not-header-cell";
		}
		if (!isInTable(target, table)) {
			return "different-table";
		}
		/* only header cells can be referenced back, i.e. be part of a cycle */
		if (isHeaderCell(node) && isReachable(document, table, target, node)) {
			return "cyclic-reference";
		}
		return null;
	}

	private getMessage(context: RuleContext, id: string): string {
		switch (context) {
			case "self-reference":
				return `"headers" attribute must not reference the cell itself`;
			case "cyclic-reference":
				return `"headers" attribute must not reference "${id}" as it leads back to this cell (circular reference)`;
			case "not-header-cell":
				return `"headers" attribute must reference a <th> element`;
			case "different-table":
				return `"headers" attribute must reference a <th> element in the same <table>`;
		}
	}
}
