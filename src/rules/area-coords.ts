import { type Attribute, type HtmlElement, TokenList, isStaticAttribute } from "../dom";
import { validFloatingPoint } from "../elements/html5";
import { type TagReadyEvent } from "../event";
import { type Location } from "../location";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../rule";

/**
 * The shape (state of the `shape` attribute) the coordinates are validated for.
 */
export type AreaShape = "circle" | "poly" | "rect";

/**
 * The number of values in `coords` does not match the shape.
 */
export interface CountContext {
	readonly kind: "count";
	/** Shape (state of the `shape` attribute) */
	readonly shape: AreaShape;
	/** Number of values in the `coords` attribute */
	readonly count: number;
}

/**
 * The radius of a circle is negative.
 */
export interface RadiusContext {
	readonly kind: "radius";
	/** The radius (third value) */
	readonly radius: number;
}

/**
 * The edges of a rectangle are not in order, i.e. left is not less than right
 * (`horizontal`) or top is not less than bottom (`vertical`).
 */
export interface RectangleContext {
	readonly kind: "rectangle";
	readonly axis: "horizontal" | "vertical";
	/** The left or top edge */
	readonly start: number;
	/** The right or bottom edge */
	readonly end: number;
}

export type RuleContext = CountContext | RadiusContext | RectangleContext;

/**
 * Maps `shape` keywords (including non-conforming aliases) to the state.
 * `default` is not included as `coords` is not allowed at all (handled by
 * `attribute-misuse`).
 *
 * https://html.spec.whatwg.org/multipage/image-maps.html#attr-area-shape
 */
const shapeKeywords = new Map<string, AreaShape>([
	["circle", "circle"],
	["circ", "circle"],
	["poly", "poly"],
	["polygon", "poly"],
	["rect", "rect"],
	["rectangle", "rect"],
]);

const shapeName: Record<AreaShape, string> = {
	circle: "a circle",
	poly: "a polygon",
	rect: "a rectangle",
};

const requirement: Record<AreaShape, string> = {
	circle: "exactly 3 values",
	poly: "an even number of values, at least 6",
	rect: "exactly 4 values",
};

const example: Record<AreaShape, string> = {
	circle: '`coords="x,y,radius"`',
	poly: '`coords="x1,y1,x2,y2,x3,y3"`',
	rect: '`coords="left,top,right,bottom"`',
};

const edges = {
	horizontal: { start: "left", end: "right", startIndex: 0, endIndex: 2 },
	vertical: { start: "top", end: "bottom", startIndex: 1, endIndex: 3 },
} as const;

const ordinal = ["first", "second", "third", "fourth"];

function isRelevant(event: TagReadyEvent): boolean {
	return event.target.is("area");
}

/**
 * Returns the shape the `coords` must match or `null` if the shape cannot be
 * determined (dynamic value, `default` or an invalid keyword).
 */
function getShape(node: HtmlElement): AreaShape | null {
	const attr = node.getAttribute("shape");

	/* "The attribute's missing value default [...] is the rectangle state." */
	if (!attr) {
		return "rect";
	}

	/* invalid keywords are reported by `attribute-allowed-values` */
	if (!isStaticAttribute(attr) || attr.value === null) {
		return null;
	}

	return shapeKeywords.get(attr.value.toLowerCase()) ?? null;
}

/**
 * Returns the tokens in `coords` or `null` if the attribute is missing, empty,
 * dynamic or not a valid list of floating-point numbers (reported by
 * `attribute-allowed-values`).
 */
function getTokens(attr: Attribute | null): TokenList | null {
	if (!attr || !isStaticAttribute(attr) || !attr.value) {
		return null;
	}
	const tokens = new TokenList(attr.value, attr.valueLocation, { delimiter: "," });
	if (tokens.some((it) => !validFloatingPoint.pattern.test(it))) {
		return null;
	}
	return tokens;
}

/**
 * "In the circle state, area elements must have a coords attribute present,
 * with three integers [...] In the polygon state, area elements must have a
 * coords attribute with at least six integers, and the number of integers must
 * be even. [...] In the rectangle state, area elements must have a coords
 * attribute with exactly four integers"
 *
 * https://html.spec.whatwg.org/multipage/image-maps.html#attr-area-shape-circle
 */
function isValidCount(shape: AreaShape, count: number): boolean {
	switch (shape) {
		case "circle":
			return count === 3;
		case "poly":
			return count >= 6 && count % 2 === 0;
		case "rect":
			return count === 4;
	}
}

function countDescription(context: CountContext): string[] {
	const { shape, count } = context;
	return [
		`When \`<area>\` is ${shapeName[shape]} the \`coords\` attribute must contain ${requirement[shape]} (found ${String(count)}).`,
		"",
		`The number of values depends on the \`shape\` attribute, e.g. ${example[shape]} for ${shapeName[shape]}.`,
		"When the `shape` attribute is omitted the shape is a rectangle.",
	];
}

function radiusDescription(context: RadiusContext): string[] {
	return [
		`When \`<area>\` is a circle the radius (the third value in \`coords\`) must not be negative (found ${String(context.radius)}).`,
		"",
		`The values for a circle are ${example.circle}.`,
	];
}

function rectangleDescription(context: RectangleContext): string[] {
	const { start, end, startIndex, endIndex } = edges[context.axis];
	return [
		`When \`<area>\` is a rectangle the ${start} edge (the ${ordinal[startIndex]} value in \`coords\`) must be less than the ${end} edge (the ${ordinal[endIndex]} value) (found ${start} ${String(context.start)} and ${end} ${String(context.end)}).`,
		"",
		`The values for a rectangle are ${example.rect}.`,
		"When the `shape` attribute is omitted the shape is a rectangle.",
	];
}

export default class AreaCoords extends Rule<RuleContext> {
	public override documentation(context: RuleContext): RuleDocumentation {
		let description: string[];
		switch (context.kind) {
			case "count":
				description = countDescription(context);
				break;
			case "radius":
				description = radiusDescription(context);
				break;
			case "rectangle":
				description = rectangleDescription(context);
				break;
		}
		return {
			description: description.join("\n"),
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on("tag:ready", isRelevant, (event: TagReadyEvent) => {
			const { target } = event;
			const coords = target.getAttribute("coords");
			const shape = getShape(target);
			const tokens = getTokens(coords);

			if (!coords || shape === null || tokens === null) {
				return;
			}

			const count = tokens.length;
			if (!isValidCount(shape, count)) {
				const context: CountContext = { kind: "count", shape, count };
				this.report({
					node: target,
					message: `"coords" for ${shapeName[shape]} must contain ${requirement[shape]} (found ${String(count)})`,
					location: coords.valueLocation,
					context,
				});
				return;
			}

			const values = tokens.map(Number);
			switch (shape) {
				case "circle": {
					const radiusLocation = coords.valueLocation ? tokens.location(2) : null;
					this.validateCircle(target, values, radiusLocation);
					break;
				}
				case "rect":
					this.validateRectangle(target, values, coords.valueLocation);
					break;
				case "poly":
					/* no constraints besides the number of values */
					break;
			}
		});
	}

	/**
	 * "the third integer must be non-negative"
	 */
	private validateCircle(
		target: HtmlElement,
		values: number[],
		location: Location | null | undefined,
	): void {
		const radius = values[2];
		if (radius >= 0) {
			return;
		}
		const context: RadiusContext = { kind: "radius", radius };
		this.report({
			node: target,
			message: `"coords" for a circle must have a non-negative radius (found ${String(radius)})`,
			location,
			context,
		});
	}

	/**
	 * "the first integer must be less than the third, and the second integer
	 * must be less than the fourth"
	 */
	private validateRectangle(
		target: HtmlElement,
		values: number[],
		location: Location | null,
	): void {
		for (const axis of ["horizontal", "vertical"] as const) {
			const { start, end, startIndex, endIndex } = edges[axis];
			const context: RectangleContext = {
				kind: "rectangle",
				axis,
				start: values[startIndex],
				end: values[endIndex],
			};
			if (context.start < context.end) {
				continue;
			}
			this.report({
				node: target,
				message: `"coords" for a rectangle must have ${start} less than ${end} (found ${start} ${String(context.start)} and ${end} ${String(context.end)})`,
				location,
				context,
			});
		}
	}
}
