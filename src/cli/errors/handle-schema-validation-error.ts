import fs from "node:fs";
import path from "node:path";
import betterAjvErrors from "@sidvind/better-ajv-errors";
import { type SchemaValidationError } from "../../error";
import { styleText } from "../../utils/style-text.nodejs";

function prettyError(err: SchemaValidationError): string {
	let json: string | undefined;
	if (err.filename && fs.existsSync(err.filename)) {
		json = fs.readFileSync(err.filename, "utf-8");
	}
	return betterAjvErrors(err.schema, err.obj, err.errors, {
		format: "cli",
		indent: 2,
		json,
		colors: {
			error: styleText.bind(undefined, "red"),
			property: styleText.bind(undefined, "magenta"),
			bold: styleText.bind(undefined, "bold"),
		},
	});
}

/**
 * @internal
 */
export function handleSchemaValidationError(console: Console, err: SchemaValidationError): void {
	if (err.filename) {
		const filename = path.relative(process.cwd(), err.filename);
		console.error(
			styleText("red", `A configuration error was found in "${filename}":`, {
				stream: process.stderr,
			}),
		);
	} else {
		console.error(styleText("red", `A configuration error was found:`, { stream: process.stderr }));
	}
	console.group();
	{
		console.error(prettyError(err));
	}
	console.groupEnd();
}
