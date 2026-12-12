import { beforeAll, describe, expect, it } from "@jest/globals";
import { HtmlValidate } from "../htmlvalidate";
import { processAttribute } from "../transform/mocks/attribute";
import "html-validate/jest";

describe("rule dialog-name", () => {
	let htmlvalidate: HtmlValidate;

	beforeAll(() => {
		htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "dialog-name": "error" },
		});
	});

	it("should not report error for element without dialog role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <div role="region"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it.each(["dialog", "alertdialog"])(
		"should not report error for [role=%s] with aria-label",
		async (role) => {
			expect.assertions(1);
			const markup = /* HTML */ ` <div role="${role}" aria-label="Title"></div> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		},
	);

	it("should not report error for <dialog> with aria-label", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog aria-label="Title"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dialog with aria-labelledby", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div role="dialog" aria-labelledby="title">
				<h1 id="title">Title</h1>
			</div>
			<dialog aria-labelledby="title"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dialog with aria-labelledby referencing multiple elements", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<span id="a"></span>
			<span id="b">Title</span>
			<dialog aria-labelledby="a b"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dialog with aria-labelledby referencing hidden element", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<span id="title" hidden>Title</span>
			<dialog aria-labelledby="title"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dynamic aria-label", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog dynamic-aria-label="title"></dialog> `;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error for dynamic aria-labelledby", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog dynamic-aria-labelledby="title"></dialog> `;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should report error for dialog with title by default", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <dialog title="Title"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog title="Title"></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should not report error for dialog with title when allowTitle is enabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "dialog-name": ["error", { allowTitle: true }] },
		});
		const markup = /* HTML */ `
			<dialog title="Title"></dialog>
			<div role="dialog" title="Title"></div>
			<div role="alertdialog" title="Title"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for dynamic title when allowTitle is enabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "dialog-name": ["error", { allowTitle: true }] },
		});
		const markup = /* HTML */ ` <dialog dynamic-title="title"></dialog> `;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should report error for dialog with empty title when allowTitle is enabled", async () => {
		expect.assertions(2);
		const htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "dialog-name": ["error", { allowTitle: true }] },
		});
		const markup = /* HTML */ ` <dialog title=" "></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog title=" "></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should not report error for dialog hidden from accessibility tree", async () => {
		expect.assertions(1);
		const markup = /* HTML */ `
			<div role="dialog" aria-hidden="true"></div>
			<dialog hidden></dialog>
			<dialog inert></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error for [role=dialog] without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <div role="dialog"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <div role="dialog"></div>
			    |   ^^^
			Selector: div"
		`);
	});

	it("should report error for [role=alertdialog] without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <div role="alertdialog"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <div role="alertdialog"></div>
			    |   ^^^
			Selector: div"
		`);
	});

	it("should report error for <dialog> without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <dialog></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should report error for <dialog role=alertdialog> without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <dialog role="alertdialog"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog role="alertdialog"></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should not report error for <dialog> with other role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog role="region"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error for <dialog> with unknown or abstract role without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<dialog role="unknown"></dialog>
			<dialog role="roletype"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			> 2 | 			<dialog role="unknown"></dialog>
			    | 			 ^^^^^^
			  3 | 			<dialog role="roletype"></dialog>
			  4 |
			Selector: dialog:nth-child(1)
			error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			  2 | 			<dialog role="unknown"></dialog>
			> 3 | 			<dialog role="roletype"></dialog>
			    | 			 ^^^^^^
			  4 |
			Selector: dialog:nth-child(2)"
		`);
	});

	it.each(["presentation", "none"])(
		"should not report error for <dialog role=%s>",
		async (role) => {
			expect.assertions(1);
			const markup = /* HTML */ ` <dialog role="${role}"></dialog> `;
			const report = await htmlvalidate.validateString(markup);
			expect(report).toBeValid();
		},
	);

	it("should report error for focusable <dialog> with presentational role without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<dialog role="presentation" tabindex="0"></dialog>
			<dialog role="none" tabindex="0"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			> 2 | 			<dialog role="presentation" tabindex="0"></dialog>
			    | 			 ^^^^^^
			  3 | 			<dialog role="none" tabindex="0"></dialog>
			  4 |
			Selector: dialog:nth-child(1)
			error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			  2 | 			<dialog role="presentation" tabindex="0"></dialog>
			> 3 | 			<dialog role="none" tabindex="0"></dialog>
			    | 			 ^^^^^^
			  4 |
			Selector: dialog:nth-child(2)"
		`);
	});

	it("should not report error for focusable [role=none]", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <div role="none" tabindex="0"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for <dialog> with unknown and other role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog role="unknown region"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for <dialog> with dynamic role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <dialog dynamic-role="role"></dialog> `;
		const report = await htmlvalidate.validateString(markup, {
			processAttribute,
		});
		expect(report).toBeValid();
	});

	it("should not report error for [role] with unknown role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <div role="unknown"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should not report error for [role] where dialog is only a fallback role", async () => {
		expect.assertions(1);
		const markup = /* HTML */ ` <div role="region dialog"></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeValid();
	});

	it("should report error for [role] with surrounding whitespace without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <div role=" dialog "></div> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <div role=" dialog "></div>
			    |   ^^^
			Selector: div"
		`);
	});

	it("should report error for [role] with multiple tokens without name", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<div role="dialog region"></div>
			<div role="unknown alertdialog"></div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			> 2 | 			<div role="dialog region"></div>
			    | 			 ^^^
			  3 | 			<div role="unknown alertdialog"></div>
			  4 |
			Selector: div:nth-child(1)
			error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			  2 | 			<div role="dialog region"></div>
			> 3 | 			<div role="unknown alertdialog"></div>
			    | 			 ^^^
			  4 |
			Selector: div:nth-child(2)"
		`);
	});

	it("should report error when name is only provided by content", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<div role="dialog">
				<h1>Title</h1>
			</div>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			> 2 | 			<div role="dialog">
			    | 			 ^^^
			  3 | 				<h1>Title</h1>
			  4 | 			</div>
			  5 |
			Selector: div"
		`);
	});

	it("should report error for empty aria-label", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <dialog aria-label=" "></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog aria-label=" "></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should report error when aria-labelledby references element without text", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<h1 id="title"></h1>
			<dialog aria-labelledby="title"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  1 |
			  2 | 			<h1 id="title"></h1>
			> 3 | 			<dialog aria-labelledby="title"></dialog>
			    | 			 ^^^^^^
			  4 |
			Selector: dialog"
		`);
	});

	it("should report error when aria-labelledby references element only named by nested aria-labelledby", async () => {
		expect.assertions(2);
		const markup = /* HTML */ `
			<span id="nested">Title</span>
			<span id="title" aria-labelledby="nested"></span>
			<dialog aria-labelledby="title"></dialog>
		`;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			  2 | 			<span id="nested">Title</span>
			  3 | 			<span id="title" aria-labelledby="nested"></span>
			> 4 | 			<dialog aria-labelledby="title"></dialog>
			    | 			 ^^^^^^
			  5 |
			Selector: dialog"
		`);
	});

	it("should report error when aria-labelledby references missing element", async () => {
		expect.assertions(2);
		const markup = /* HTML */ ` <dialog aria-labelledby="missing"></dialog> `;
		const report = await htmlvalidate.validateString(markup);
		expect(report).toBeInvalid();
		expect(report).toMatchInlineCodeframe(`
			"error: Dialogs must have an accessible name (aria-label or aria-labelledby) (dialog-name)
			> 1 |  <dialog aria-labelledby="missing"></dialog>
			    |   ^^^^^^
			Selector: dialog"
		`);
	});

	it("should contain documentation", async () => {
		expect.assertions(1);
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "dialog-name",
		});
		expect(docs).toMatchSnapshot();
	});

	it("should contain documentation with allowTitle enabled", async () => {
		expect.assertions(1);
		const htmlvalidate = new HtmlValidate({
			root: true,
			rules: { "dialog-name": ["error", { allowTitle: true }] },
		});
		const docs = await htmlvalidate.getContextualDocumentation({
			ruleId: "dialog-name",
		});
		expect(docs).toMatchSnapshot();
	});
});
