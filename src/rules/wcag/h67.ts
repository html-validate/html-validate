import { type TagEndEvent } from "../../event";
import { type RuleDocumentation, Rule, ruleDocumentationUrl } from "../../rule";

export default class H67 extends Rule {
	public override documentation(): RuleDocumentation {
		return {
			description:
				"A decorative image cannot have a title attribute. Either remove `title` or add a descriptive `alt` text.",
			url: ruleDocumentationUrl(__filename),
		};
	}

	public setup(): void {
		this.on("tag:end", (event: TagEndEvent) => {
			const node = event.target;

			/* only validate images */
			if (node?.tagName !== "img") {
				return;
			}

			/* ignore images without title */
			const title = node.getAttribute("title");
			if (!title || title.value === "") {
				return;
			}

			/* ignore images without alt: only images with null alt text (`alt=""`
			 * or a bare `alt`) are marked to be ignored by assistive technology, a
			 * missing alt attribute is reported by wcag/h37 */
			const alt = node.getAttribute("alt");
			if (!alt) {
				return;
			}

			/* ignore elements with non-empty alt-text */
			if (alt.value?.toString()) {
				return;
			}

			this.report({
				node,
				message: "<img> with empty alt text cannot have title attribute",
				location: title.keyLocation,
			});
		});
	}
}
