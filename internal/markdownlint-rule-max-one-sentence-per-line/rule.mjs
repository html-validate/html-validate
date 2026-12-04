// @ts-check

import { indentFor } from "./helper.mjs";

const isAfterIgnoredWord = (ignoredWords, line, i) => {
	for (const ignoredWord of ignoredWords) {
		const lastWordInLine = line.slice(Math.max(0, i - ignoredWord.length), i);
		if (ignoredWord === lastWordInLine.toLowerCase()) {
			return true;
		}
	}

	return false;
};

const getOptions = (config) => ({
	ignoredWords: config.ignored_words || ["ie", "i.e", "eg", "e.g", "etc", "ex"],
	lineEndings: config.line_endings || [".", "?", "!"],
	sentenceStartRegex: config.sentence_start || "^\\s+(\\w|[*_'\"])",
	contextSize: Number(config.context_length || 14),
	indentation: config.indentation || "  ",
});

const getParagraphs = (tokens) => {
	const relevantTokens = [];
	for (let i = 0; i < tokens.length; i++) {
		if (tokens[i].type === "paragraph_open" && tokens[i + 1].type === "inline") {
			relevantTokens.push(tokens[i + 1]);
		}
	}
	return relevantTokens;
};

const reportSentence = (
	onError,
	token,
	{ contentStart, i, sentence, contextSize, indentation },
) => {
	const { lineNumber, content } = token;
	const spaces = /^[ \t]+/.exec(sentence[0])?.[0];
	const pointInLine = contentStart + i;
	// Decoded text may not occur verbatim in the source, so do not guess an edit.
	const location =
		contentStart !== -1
			? {
					range: [pointInLine + 1, 1],
					...(spaces && {
						fixInfo: {
							lineNumber,
							editColumn: pointInLine + 2,
							deleteCount: spaces.length,
							insertText: `\n${indentation}`,
						},
					}),
				}
			: {};
	onError({
		lineNumber,
		// eslint-disable-next-line unicorn/prefer-string-slice -- preserve substr length semantics
		context: content.substr(Math.max(0, i - contextSize / 2), contextSize),
		...location,
	});
};

export default {
	names: ["max-one-sentence-per-line"],
	description: "Max 1 sentence should be on a line",
	information: new URL("https://github.com/aepfli/markdownlint-rule-max-one-sentence-per-line"),
	tags: ["sentences"],
	function: (params, onError) => {
		const { ignoredWords, lineEndings, sentenceStartRegex, contextSize, indentation } = getOptions(
			params.config,
		);

		// eslint-disable-next-line security/detect-non-literal-regexp -- sentence start is a rule option
		const sentenceStart = new RegExp(sentenceStartRegex);

		for (const relevantToken of getParagraphs(params.tokens)) {
			let currentLine = 0;
			let searchFrom = 0;
			for (const token of relevantToken.children) {
				if (token.type !== "text") {
					continue;
				}
				const lineNumber = token.lineNumber;
				const content = token.content;
				if (lineNumber !== currentLine) {
					currentLine = lineNumber;
					searchFrom = 0;
				}
				const contentStart = token.line.indexOf(content, searchFrom);
				searchFrom = contentStart === -1 ? token.line.length : contentStart + content.length;
				for (let i = 0; i < content.length - 2; i += 1) {
					if (!lineEndings.includes(content[i])) {
						continue;
					}

					const sentence = sentenceStart.exec(content.slice(i + 1));
					if (sentence === null || isAfterIgnoredWord(ignoredWords, content, i)) {
						continue;
					}
					reportSentence(onError, token, {
						contentStart,
						i,
						sentence,
						contextSize,
						indentation: indentFor(relevantToken.line, indentation),
					});
				}
			}
		}
	},
};
