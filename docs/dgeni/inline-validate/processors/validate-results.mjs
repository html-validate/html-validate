import { HtmlValidate, formatterFactory } from "../../../../dist/esm/index.js";

const codeframe = formatterFactory("codeframe");

const formatterOptions = {
	showLink: false,
	showFilePath: false,
};

/**
 * @param {Map<string, unknown>} validateMap
 */
export default function generateValidationResultsProcessor(log, validateMap) {
	return {
		name: "generateValidationResultsProcessor",
		$runAfter: ["adding-extra-docs"],
		$runBefore: ["extra-docs-added"],
		$process,
	};

	function $process() {
		/* disable colors in codeframe output */
		const previousForceColor = process.env.FORCE_COLOR;
		process.env.FORCE_COLOR = "0";
		for (const validation of validateMap.values()) {
			const htmlvalidate = new HtmlValidate(validation.config);
			validation.report = htmlvalidate.validateStringSync(validation.markup);
			validation.codeframe = codeframe(validation.report.results, formatterOptions);

			if (validation.showResults === "auto") {
				validation.showResults = !validation.report.valid;
			}
		}
		if (previousForceColor === undefined) {
			delete process.env.FORCE_COLOR;
		} else {
			process.env.FORCE_COLOR = previousForceColor;
		}
	}
}
