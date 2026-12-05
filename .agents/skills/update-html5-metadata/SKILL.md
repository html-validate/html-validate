---
name: update-html5-metadata
description: "Updates or fixes HTML5 element metadata, including attributes, allowed values, content models and conditional behavior. Use when asked to update metadata for an element or fix a metadata-related validation issue."
argument-hint: "Element and metadata to update"
---

# Update HTML5 element metadata

## Research

Compare the requested element with the relevant standards, such as the [WHATWG HTML standard](https://html.spec.whatwg.org/multipage/).
Check [html5.ts](../../../src/elements/html5.ts), existing helpers and the [metadata documentation](../../../docs/usage/elements.md) for patterns to reuse.

Identify each attribute or metadata property that needs changing.
If a requirement needs changes outside metadata and directly related tests or fixtures, ask the user how to handle it; do not modify other code without explicit permission.

## For each change

Complete the following steps before starting the next change.
Do not group separate attributes or properties even if they share a requirement or helper.
If they cannot be separated without an inconsistent commit, ask the user how to proceed.

### Update metadata

For attributes, check values, empty values, boolean attributes, token lists and conditional requirements; use `enum` for constrained keywords where appropriate.
For each change, add a code comment beside the metadata with a short, relevant quotation from the standard and a link to its specific section.
An existing comment suffices only if it already contains the relevant quotation and link.
If the requirement or its source cannot be verified, ask the user before proceeding.

### Add tests

Add positive and negative fixture cases, including relevant boundaries and conditions.
Test rule behavior in `test-files/elements/` fixtures, not unit tests, and ensure the relevant rules are enabled.
Unit tests may assert metadata properties: prefer individually named tests and follow the [test example](./test-example.md).

When a new requirement would add errors to existing invalid cases, try to update those cases so each still reports only its intended error.
Then add a separate case for the new requirement; for example, add required text to existing cases and a new case without text.

### Verify

Run the relevant tests.
Replace `<tag>` with the element name:

```bash
npx jest --no-coverage --ci src/elements/html5.spec.ts -t "<tag>"
```

If fixtures require snapshot updates, replace `--ci` with `--ci=false` and add `-u`, review the snapshot diff, then rerun the original command.
Confirm the valid fixture has no errors and the invalid fixture has exactly the expected new errors at the intended locations.
For example, one new invalid case should add exactly one error when existing errors are unchanged.
Account for intentional changes to existing cases and investigate unexpected errors or count changes.
Run any additional focused tests; fix failures and repeat before committing.

### Commit

Confirm the metadata comment includes the relevant quotation and specification link.
Stage the specific files for this change and inspect the staged diff; do not include unrelated changes.
Run `git commit` for this change and its tests, fixtures and snapshots before starting the next change.
Use `feat(html5)` or `fix(html5)` according to its impact, for example ``feat(html5): support `<attribute>` on `<element>` `` or ``fix(html5): fix typo in `<element>` `<attribute>` attribute``.
Verify the commit contains only the intended changes.
If unrelated changes are already staged, ask the user how to proceed.
If the commit fails, resolve the cause and retry; if blocked, stop and report the failure rather than skipping the commit.
