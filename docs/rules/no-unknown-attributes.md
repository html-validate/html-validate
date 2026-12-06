---
docType: rule
name: no-unknown-attributes
summary: Disallow usage of unknown attributes
---

# Disallow usage of unknown attributes

> **Experimental**: This rule is still in an early stage.
> If you encounter false positives or missing attributes, please [file a bug report](https://gitlab.com/html-validate/html-validate/-/issues).

This rule requires all attributes used on an element to be valid for that element.
Global HTML attributes (e.g. `id`, `class`, `style`, `hidden`) are included automatically.

Elements without metadata (e.g. custom elements) are ignored.

`aria-*` attributes must be a state or property defined by the configured WAI-ARIA version, e.g. `aria-hiden` (misspelled `aria-hidden`) is not allowed.
By default WAI-ARIA version 1.2 is used but can be configured with the {@link getting-started#aria aria property}.
Use {@link rule:aria-allowed-attr `aria-allowed-attr`} to validate that the attribute is also supported by the role of the element.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="no-unknown-attributes"
<div unknown="value"></div>
<div aria-hiden="true"></div>
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="no-unknown-attributes"
<div id="foo" class="bar" hidden></div>
<input type="text" name="username" />
```

## Exceptions

Currently this rule ignores:

- `:attr`
- `#slot`
- `@event`
- `ng-*`
- `v-*`
- `x-*`
- `[attr]`

## Version history

- %version% - Validates `aria-*` attributes against the configured WAI-ARIA version.
- 10.17.0 - Rule added.
