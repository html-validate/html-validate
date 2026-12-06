import path from "node:path";
import { getAriaData } from "@html-validate/w3c-data/aria";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { type AriaVersion, type ConfigData, type ResolvedConfig, Config, Severity } from "./config";
import { HtmlElement } from "./dom";
import { bundledElements } from "./elements";
import { createBlocker } from "./engine";
import { type Event } from "./event";
import { type Location } from "./location";
import { MetaTable } from "./meta";
import { Parser } from "./parser";
import { PerformanceTracker } from "./performance";
import { Reporter } from "./reporter";
import { type SchemaObject, Rule, ruleDocumentationUrl } from "./rule";

const aria = getAriaData("1.2");

interface RuleContext {
	foo: string;
}

class MockRule extends Rule<RuleContext> {
	public setup(): void {
		/* do nothing */
	}
}

class MockFixableRule extends MockRule {
	public static override readonly fixable = true;
}

const location: Location = {
	filename: "inline",
	line: 1,
	column: 1,
	offset: 0,
	size: 1,
};

describe("rule base class", () => {
	let config: ResolvedConfig;
	let parser: Parser;
	let parserOn: jest.SpiedFunction<Parser["on"]>;
	let reporter: Reporter;
	let meta: MetaTable;
	let rule: MockRule;
	let mockLocation: Location;
	let mockEvent: Event;

	beforeEach(async () => {
		config = await Config.empty().resolve();
		parser = new Parser(config);
		parserOn = jest.spyOn(parser, "on");
		reporter = new Reporter();
		jest.spyOn(reporter, "add").mockReturnValue(undefined);
		meta = new MetaTable();
		meta.loadFromObject(bundledElements.html5);
		jest.spyOn(config, "getMetaTable").mockReturnValue(meta);

		rule = new MockRule();
		rule.name = "mock-rule";
		rule.init(parser, reporter, Severity.ERROR, config);
		mockLocation = {
			filename: "mock-file",
			offset: 1,
			line: 1,
			column: 2,
			size: 1,
		};
		mockEvent = {
			location: mockLocation,
		};
	});

	describe("getAriaVersion()", () => {
		it("should return the default ARIA version", () => {
			expect.assertions(1);
			expect(rule.getAriaVersion()).toBe("1.2");
		});

		it.each<AriaVersion>(["1.2", "1.3", "latest"])(
			"should return the configured ARIA version %s",
			async (aria) => {
				expect.assertions(1);
				const sourceConfig = await Config.fromObject([], { aria });
				const versionConfig = await sourceConfig.resolve();
				rule.init(parser, reporter, Severity.ERROR, versionConfig);
				expect(rule.getAriaVersion()).toBe(aria);
			},
		);
	});

	describe("isValidAriaRole()", () => {
		it("should return whether a role is defined", () => {
			expect.assertions(2);
			expect(rule.isValidAriaRole("alert")).toBe(true);
			expect(rule.isValidAriaRole("not-a-role")).toBe(false);
		});
	});

	describe("getAriaRoleData()", () => {
		it("should return role metadata or null if the role is not defined", () => {
			expect.assertions(2);
			expect(rule.getAriaRoleData("alert")).toEqual(expect.objectContaining({ role: "alert" }));
			expect(rule.getAriaRoleData("not-a-role")).toBeNull();
		});
	});

	describe("getAriaRoles()", () => {
		it("should yield all role metadata exactly once", () => {
			expect.assertions(1);
			const roles = Array.from(rule.getAriaRoles());
			expect(roles).toEqual(Object.values(config.getAriaData().default));
		});

		it("should skip missing role metadata", () => {
			expect.assertions(1);
			const ariaData = config.getAriaData();
			jest.spyOn(config, "getAriaData").mockReturnValue({
				...ariaData,
				default: {
					...ariaData.default,
					missing: undefined,
				},
			});
			rule.init(parser, reporter, Severity.ERROR, config);
			expect(Array.from(rule.getAriaRoles())).not.toContain(undefined);
		});

		it("should yield only roles matching the filter", () => {
			expect.assertions(1);
			const roles = Array.from(rule.getAriaRoles((it) => it.category === "abstract"));
			const sorted = roles.map((it) => it.role).toSorted((a, b) => a.localeCompare(b));
			expect(sorted).toEqual([
				"command",
				"composite",
				"input",
				"landmark",
				"range",
				"roletype",
				"section",
				"sectionhead",
				"select",
				"structure",
				"widget",
				"window",
			]);
		});

		it("should yield no roles when the filter rejects all roles", () => {
			expect.assertions(1);
			expect(Array.from(rule.getAriaRoles(() => false))).toEqual([]);
		});
	});

	describe("report()", () => {
		it('should not add message with severity "disabled"', () => {
			expect.assertions(1);
			rule.setServerity(Severity.DISABLED);
			rule.report({
				node: null,
				message: "foo",
			});
			expect(reporter.add).not.toHaveBeenCalled();
		});

		it('should add message with severity "warn"', () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.setServerity(Severity.WARN);
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.WARN,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: undefined,
			});
		});

		it('should add message with severity "error"', () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: undefined,
			});
		});

		it("should not add message when disabled", () => {
			expect.assertions(1);
			rule.setEnabled(false);
			rule.report({
				node: null,
				message: "foo",
			});
			expect(reporter.add).not.toHaveBeenCalled();
		});

		it("should not add message when blocked", () => {
			expect.assertions(1);
			const blocker = createBlocker();
			rule.block(blocker);
			rule.report({
				node: null,
				message: "foo",
			});
			expect(reporter.add).not.toHaveBeenCalled();
		});

		it("should add message after unblocking previously blocked rule", () => {
			expect.assertions(1);
			const blocker = createBlocker();
			rule.block(blocker);
			rule.unblock(blocker);
			rule.report({
				node: null,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalled();
		});

		it("should use explicit location if provided", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.report({
				node,
				message: "foo",
				location: mockLocation,
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: mockLocation,
				context: undefined,
			});
		});

		it("should use event location if no explicit location", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.on("*", () => null);
			const callback = parserOn.mock.calls[0][1];
			callback("event", mockEvent);
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: mockEvent.location!,
				context: undefined,
			});
		});

		it("should use node location if no node location", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", mockLocation, { aria });
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: mockLocation,
				context: undefined,
			});
		});

		it("should set context if provided", () => {
			expect.assertions(1);
			const context = { foo: "bar" };
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.report({
				node,
				message: "foo",
				location: null,
				context,
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: { foo: "bar" },
			});
		});

		it("should support positional arguments", () => {
			expect.assertions(1);
			const context: RuleContext = { foo: "bar" };
			const node = HtmlElement.createElement("foo", location, { aria });
			/* eslint-disable-next-line @typescript-eslint/no-deprecated -- deprecated but should continue to work until next major */
			rule.report(node, "foo {{ foo }}", mockLocation, context);
			expect(reporter.add).toHaveBeenCalledWith(
				expect.objectContaining({
					message: "foo bar",
					location: mockLocation,
					context,
				}),
			);
		});

		it("should not add message if node has disabled rule", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			node.disableRule("mock-rule");
			rule.setServerity(Severity.ERROR);
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).not.toHaveBeenCalled();
		});

		it("should interpolate string", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const context: RuleContext = { foo: "bar" };
			rule.report({
				node,
				message: "foo {{ foo }}",
				location: mockLocation,
				context,
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo bar",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: mockLocation,
				context,
			});
		});

		it("should trigger rule:error event", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const trigger = jest.spyOn(parser, "trigger");
			rule.report({
				node,
				message: "foo",
			});
			expect(trigger).toHaveBeenCalledWith("rule:error", {
				ruleId: "mock-rule",
				enabled: true,
				blockers: [],
				location,
			});
		});

		it("should add error from descriptor object", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.report({
				node,
				message: "foo",
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: undefined,
			});
		});

		it("should forward fix callback from descriptor object", () => {
			expect.assertions(1);
			const rule = new MockFixableRule();
			rule.name = "mock-rule";
			rule.init(parser, reporter, Severity.ERROR, config);
			const node = HtmlElement.createElement("foo", location, { aria });
			const fix = (): void => {
				/* do nothing */
			};
			rule.report({
				node,
				message: "foo",
				fix,
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: undefined,
				fix,
				suggestions: undefined,
			});
		});

		it("should forward suggestions from descriptor object", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const suggestions = [
				{
					message: "use bar instead",
					fix: (): void => {
						/* do nothing */
					},
				},
			];
			rule.report({
				node,
				message: "foo",
				suggestions,
			});
			expect(reporter.add).toHaveBeenCalledWith({
				rule,
				message: "foo",
				severity: Severity.ERROR,
				node: expect.objectContaining({
					unique: node.unique,
				}),
				location: expect.anything(),
				context: undefined,
				fix: undefined,
				suggestions,
			});
		});

		it("should forward related elements from descriptor object", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const other = HtmlElement.createElement("bar", location, { aria });
			const related = [{ kind: "element" as const, node: other }];
			rule.report({
				node,
				message: "foo",
				related,
			});
			expect(reporter.add).toHaveBeenCalledWith(expect.objectContaining({ related }));
		});

		it("should not set related if omitted", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			rule.report({ node, message: "foo" });
			expect(jest.mocked(reporter.add).mock.calls[0][0].related).toBeUndefined();
		});

		it("should throw when reporting a fix but rule is not fixable", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const fix = (): void => {
				/* do nothing */
			};
			expect(() => {
				rule.report({ node, message: "foo", fix });
			}).toThrow(
				"Rule \"mock-rule\" reported a fix but is not marked as fixable. Set 'static fixable = true' on the rule class.",
			);
		});

		it("should not throw when reporting suggestions and rule is not fixable", () => {
			expect.assertions(1);
			const node = HtmlElement.createElement("foo", location, { aria });
			const suggestions = [
				{
					message: "use bar instead",
					fix: (): void => {
						/* do nothing */
					},
				},
			];
			expect(() => {
				rule.report({ node, message: "foo", suggestions });
			}).not.toThrow();
		});

		it("should not throw when reporting a fix and rule is fixable", () => {
			expect.assertions(1);
			const fixableRule = new MockFixableRule();
			fixableRule.name = "mock-rule";
			fixableRule.init(parser, reporter, Severity.ERROR, config);
			const node = HtmlElement.createElement("foo", location, { aria });
			const fix = (): void => {
				/* do nothing */
			};
			expect(() => {
				fixableRule.report({ node, message: "foo", fix });
			}).not.toThrow();
		});
	});

	describe("on()", () => {
		let delivered: boolean;
		let callback: (event: string, data: Event) => void;

		describe("severity", () => {
			beforeEach(() => {
				delivered = false;
				rule.on("*", () => {
					delivered = true;
				});
				callback = parserOn.mock.calls[0][1];
			});

			it('should not deliver events with severity "disabled"', () => {
				expect.assertions(1);
				rule.setServerity(Severity.DISABLED);
				callback("event", mockEvent);
				expect(delivered).toBeFalsy();
			});

			it('should deliver events with severity "warn"', () => {
				expect.assertions(1);
				rule.setServerity(Severity.WARN);
				callback("event", mockEvent);
				expect(delivered).toBeTruthy();
			});

			it('should deliver events with severity "error"', () => {
				expect.assertions(1);
				rule.setServerity(Severity.ERROR);
				callback("event", mockEvent);
				expect(delivered).toBeTruthy();
			});

			it("should not deliver events when disabled", () => {
				expect.assertions(1);
				rule.setEnabled(false);
				callback("event", mockEvent);
				expect(delivered).toBeFalsy();
			});
		});

		describe("filter", () => {
			let filterResult: boolean;

			beforeEach(() => {
				delivered = false;
				rule.on(
					"*",
					() => filterResult,
					() => {
						delivered = true;
					},
				);
				callback = parserOn.mock.calls[0][1];
			});

			it("should deliver event when filter return true", () => {
				expect.assertions(1);
				filterResult = true;
				callback("event", mockEvent);
				expect(delivered).toBeTruthy();
			});

			it("should not deliver event when filter return false", () => {
				expect.assertions(1);
				filterResult = false;
				callback("event", mockEvent);
				expect(delivered).toBeFalsy();
			});
		});

		describe("tracker", () => {
			it("should record rule timing when tracker is set", () => {
				expect.assertions(1);
				const tracker = new PerformanceTracker();
				rule.setTracker(tracker);
				rule.on("*", jest.fn());
				callback = parserOn.mock.calls[0][1];
				callback("event", mockEvent);
				const { rules } = tracker.getResult();
				expect(rules).toHaveLength(1);
			});

			it("should not record timing when rule is disabled", () => {
				expect.assertions(1);
				const tracker = new PerformanceTracker();
				rule.setTracker(tracker);
				rule.setEnabled(false);
				rule.on("*", jest.fn());
				callback = parserOn.mock.calls[0][1];
				callback("event", mockEvent);
				const { rules } = tracker.getResult();
				expect(rules).toHaveLength(0);
			});

			it("should accumulate timings across multiple invocations", () => {
				expect.assertions(1);
				const tracker = new PerformanceTracker();
				rule.setTracker(tracker);
				rule.on("*", jest.fn());
				callback = parserOn.mock.calls[0][1];
				callback("event", mockEvent);
				callback("event", mockEvent);
				const { rules } = tracker.getResult();
				expect(rules[0].count).toBe(2);
			});
		});
	});

	it("documentation() should return null", () => {
		expect.assertions(1);
		const context: RuleContext = {
			foo: "bar",
		};
		expect(rule.documentation(context)).toBeNull();
	});

	it("getMetaFor() should get MetaElement from table", () => {
		expect.assertions(2);
		const spy = jest.spyOn(meta, "getMetaFor");
		expect(rule.getMetaFor("form")).toEqual(
			expect.objectContaining({
				tagName: "form",
			}),
		);
		expect(spy).toHaveBeenCalledWith("form");
	});

	it("getTagsWithProperty() should lookup properties from metadata", () => {
		expect.assertions(2);
		const spy = jest.spyOn(meta, "getTagsWithProperty");
		expect(rule.getTagsWithProperty("form")).toEqual(["form"]);
		expect(spy).toHaveBeenCalledWith("form");
	});

	it("getTagsDerivedFrom() should lookup properties from metadata", () => {
		expect.assertions(2);
		const spy = jest.spyOn(meta, "getTagsDerivedFrom");
		expect(rule.getTagsDerivedFrom("form")).toEqual(["form"]);
		expect(spy).toHaveBeenCalledWith("form");
	});
});

describe("isEnabled()", () => {
	it.each`
		enabled | severity | result
		${1}    | ${0}     | ${false}
		${1}    | ${1}     | ${true}
		${1}    | ${2}     | ${true}
		${0}    | ${0}     | ${false}
		${0}    | ${1}     | ${false}
		${0}    | ${2}     | ${false}
	`("enabled=$enabled, severity=$severity should be $result", ({ enabled, severity, result }) => {
		expect.assertions(1);
		const rule = new MockRule();
		rule.setEnabled(Boolean(enabled));
		/* eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- technical debt */
		rule.setServerity(severity as number);
		expect(rule.isEnabled()).toEqual(result);
	});
});

describe("isBlocked()", () => {
	it("should return false if rule or node isn't blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		expect(rule.isBlocked(node)).toBeFalsy();
	});

	it("should return false if rule or node no node is passed", () => {
		expect.assertions(1);
		const rule = new MockRule();
		expect(rule.isBlocked()).toBeFalsy();
	});

	it("should return true if rule is blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		const blocker = createBlocker();
		rule.block(blocker);
		expect(rule.isBlocked(node)).toBeTruthy();
	});

	it("should return true if rule is blocked and no node is passed", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const blocker = createBlocker();
		rule.block(blocker);
		expect(rule.isBlocked()).toBeTruthy();
	});

	it("should return true if node is blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		const blocker = createBlocker();
		node.blockRule(rule.name, blocker);
		expect(rule.isBlocked(node)).toBeTruthy();
	});
});

describe("getBlockers()", () => {
	it("should return empty list if rule isn't blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		expect(rule.getBlockers()).toEqual([]);
	});

	it("should return empty list if rule and node isn't blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		expect(rule.getBlockers(node)).toEqual([]);
	});

	it("should return rule blocker if present", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		const blocker = createBlocker();
		rule.block(blocker);
		expect(rule.getBlockers(node)).toEqual([blocker]);
	});

	it("should return node blocker if present", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		const blocker = createBlocker();
		node.blockRule(rule.name, blocker);
		expect(rule.getBlockers(node)).toEqual([blocker]);
	});

	it("should return merged list if both rule and node is blocked", () => {
		expect.assertions(1);
		const rule = new MockRule();
		const node = HtmlElement.createElement("foo", location, { aria });
		const blocker1 = createBlocker();
		const blocker2 = createBlocker();
		const blocker3 = createBlocker();
		const blocker4 = createBlocker();
		rule.block(blocker1);
		rule.block(blocker2);
		node.blockRule(rule.name, blocker3);
		node.blockRules([rule.name], blocker4);
		expect(rule.getBlockers(node)).toEqual([blocker1, blocker2, blocker3, blocker4]);
	});
});

it("should not be deprecated by default", () => {
	expect.assertions(1);
	const rule = new MockRule();
	expect(rule.deprecated).toBeFalsy();
});

it("should be off by default", () => {
	expect.assertions(1);
	const rule = new MockRule();
	expect(rule.getSeverity()).toEqual(Severity.DISABLED);
});

describe("validateOptions()", () => {
	class MockRuleSchema extends Rule {
		public static override schema(): SchemaObject {
			return {
				foo: {
					type: "number",
				},
			};
		}

		public setup(): void {
			/* do nothing */
		}
	}

	it("should throw validation error if options does not match schema", () => {
		expect.assertions(1);
		const options = { foo: "bar" };
		const config: ConfigData = {
			rules: {
				"mock-rule-invalid": ["error", options],
			},
		};
		const jsonPath = "/rules/mock-rule-invalid/1";
		expect(() => {
			Rule.validateOptions(
				MockRuleSchema,
				"mock-rule-invalid",
				jsonPath,
				options,
				"inline",
				config,
			);
		}).toThrowErrorMatchingInlineSnapshot(
			`"Rule configuration error: /rules/mock-rule-invalid/1/foo: type must be number"`,
		);
	});

	it("should not throw validation error if options matches schema", () => {
		expect.assertions(1);
		const options = { foo: 12 };
		const config: ConfigData = {
			rules: {
				"mock-rule-valid": ["error", options],
			},
		};
		const jsonPath = "/rules/mock-rule-valid/1";
		expect(() => {
			Rule.validateOptions(MockRuleSchema, "mock-rule-valid", jsonPath, options, "inline", config);
		}).not.toThrow();
	});

	it("should handle rules without schema", () => {
		expect.assertions(1);
		const options = { foo: "spam" };
		const config: ConfigData = {
			rules: {
				"mock-rule-no-schema": ["error", options],
			},
		};
		const jsonPath = "/rules/mock-rule-no-schema/1";
		expect(() => {
			Rule.validateOptions(MockRule, "mock-rule-no-schema", jsonPath, options, "inline", config);
		}).not.toThrow();
	});

	it("should handle missing class", () => {
		expect.assertions(1);
		const options = { foo: "spam" };
		const config: ConfigData = {
			rules: {
				"mock-rule-undefined": ["error", options],
			},
		};
		const jsonPath = "/rules/mock-rule-undefined/1";
		expect(() => {
			Rule.validateOptions(undefined, "mock-rule-undefined", jsonPath, options, "inline", config);
		}).not.toThrow();
	});
});

describe("ruleDocumentationUrl()", () => {
	it("should return URL to rule documentation", () => {
		expect.assertions(1);
		const filename = path.join(__dirname, "rules/foo.ts");
		const url = ruleDocumentationUrl(filename);
		expect(url).toBe("https://html-validate.org/rules/foo.html");
	});

	it("should handle rules in subdirectories", () => {
		expect.assertions(1);
		const filename = path.join(__dirname, "rules/foo/bar.ts");
		const url = ruleDocumentationUrl(filename);
		expect(url).toBe("https://html-validate.org/rules/foo/bar.html");
	});
});
