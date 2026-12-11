import { type Severity as StylishSeverity, stylish as stylishImpl } from "@html-validate/stylish";
import { type Result } from "../reporter";
import { styleText } from "../utils/style-text.nodejs";

function linkSummary(results: Result[]): string {
	const urls = results.reduce<string[]>((result, it): string[] => {
		const urls: string[] = it.messages
			.map((error) => error.ruleUrl)
			.filter((error): error is string => Boolean(error));
		return [...result, ...urls];
	}, []);

	const unique = Array.from(new Set(urls));
	if (unique.length === 0) {
		return "";
	}

	const lines = unique.map((url) => `  ${url}\n`);
	return `\n${styleText("bold", "More information")}:\n${lines.join("")}\n`;
}

function toStylishSeverity(severity: number): StylishSeverity {
	switch (severity) {
		case 1:
			return 1;
		case 2:
			return 2;
		default:
			return 0;
	}
}

export function stylish(results: Result[]): string {
	const errors = stylishImpl(
		results.map((it) => ({
			...it,
			messages: it.messages.map((message) => ({
				...message,
				severity: toStylishSeverity(message.severity),
			})),
		})),
		{ colors: styleText },
	);
	const links = linkSummary(results);
	return `${errors}${links}`;
}
