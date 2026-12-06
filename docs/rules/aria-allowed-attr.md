---
docType: rule
name: aria-allowed-attr
category: a11y
summary: Require ARIA attributes to be supported by the element role
standards:
  - wai-aria
  - wcag-2.2-a
  - wcag-2.1-a
  - wcag-2.0-a
tags:
  - sc-4.1.2
---

# Require ARIA attributes to be supported by the element role

Each [WAI-ARIA role](https://www.w3.org/TR/wai-aria-1.2/#role_definitions) defines which states and properties (`aria-*` attributes) it supports.
Using an ARIA attribute not supported by the role of the element has no defined meaning, assistive technology may ignore it or present it in an unexpected way.

The role is either set explicitly with the `role` attribute or is the implicit role of the element, e.g. `<div>` has the implicit role `generic` and `<input type="radio">` has the implicit role `radio`.
When the `role` attribute contains multiple roles the first non-abstract role defined by the specification is used, e.g. `role="widget button"` uses `button` as `widget` is an abstract role.

By default WAI-ARIA version 1.2 is used but can be configured with the {@link getting-started#aria aria property}.

The following are not validated by this rule:

- `aria-label` and `aria-labelledby`, use {@link rule:aria-label-misuse `aria-label-misuse`} to validate them.
- Elements with a dynamic, unknown or abstract role.
- Unknown `aria-*` attributes not defined by the configured WAI-ARIA version, use {@link rule:no-unknown-attributes `no-unknown-attributes`} to validate them.
- States and properties deprecated on the role, use {@link rule:no-deprecated-aria-attr `no-deprecated-aria-attr`} to validate them.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="aria-allowed-attr"
<div aria-checked="true">Lorem ipsum</div>
<div role="button" aria-checked="true">Lorem ipsum</div>
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="aria-allowed-attr"
<div role="checkbox" aria-checked="true">Lorem ipsum</div>
<div role="button" aria-pressed="true">Lorem ipsum</div>
<div aria-hidden="true">Lorem ipsum</div>
```

## See also

- [WAI-ARIA 1.2 role definitions](https://www.w3.org/TR/wai-aria-1.2/#role_definitions)
- [WAI-ARIA 1.2 states and properties](https://www.w3.org/TR/wai-aria-1.2/#state_prop_def)
- {@link rule:no-deprecated-aria-attr `no-deprecated-aria-attr`}
- {@link rule:aria-label-misuse `aria-label-misuse`}

## Version history

- %version% - Rule added.
