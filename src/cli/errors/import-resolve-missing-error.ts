import { engines } from "../../../package.json";
import { UserError } from "../../error";
import { styleText } from "../../utils/style-text.nodejs";

/**
 * @internal
 */
export class ImportResolveMissingError extends UserError {
	public constructor() {
		const message = `import.meta.resolve(..) is not available on this system`;
		super(message);
		this.name = "ImportResolveMissingError";
	}

	public override prettyFormat(): string {
		const { message } = this;
		const currentVersion = process.version;
		const requiredVersion = engines.node
			.split("||")
			.map((it) => `v${it.replace(/^\D+/, "").trim()}`);
		return [
			styleText("red", `Error: ${message}.`, { stream: process.stderr }),
			"",
			`Either ensure you are running a supported NodeJS version:`,
			`  Current:  ${currentVersion}`,
			`  Required: ${requiredVersion.join(", ")} or later`,
			`Or set NODE_OPTIONS="--experimental-import-meta-resolve"`,
		].join("\n");
	}
}
