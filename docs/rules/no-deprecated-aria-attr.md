---
docType: rule
name: no-deprecated-aria-attr
category: deprecated
summary: Disallow ARIA attributes deprecated on the element role
standards:
  - wai-aria
---

# Disallow ARIA attributes deprecated on the element role

WAI-ARIA deprecates some states and properties on roles where they are not relevant.
For instance, [WAI-ARIA 1.2](https://www.w3.org/TR/wai-aria-1.2/#radio) deprecates `aria-invalid` on the `radio` role, it should instead be set on the `radiogroup` role.
[Deprecated](https://www.w3.org/TR/wai-aria-1.2/#deprecated) features are still supported by user agents but should not be used by authors.

The role is either set explicitly with the `role` attribute or is the implicit role of the element, e.g. `<input type="radio">` has the implicit role `radio`.
When the `role` attribute contains multiple roles the first non-abstract role defined by the specification is used, e.g. `role="widget button"` uses `button` as `widget` is an abstract role.

By default WAI-ARIA version 1.2 is used but can be configured with the {@link getting-started#aria aria property}.

The following are not validated by this rule:

- States and properties not supported by the role at all, use {@link rule:aria-allowed-attr `aria-allowed-attr`} to validate them.
- Elements with a dynamic, unknown or abstract role.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="no-deprecated-aria-attr"
<input type="radio" name="color" value="red" aria-invalid="true" />
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="no-deprecated-aria-attr"
<div role="radiogroup" aria-invalid="true">
  <input type="radio" name="color" value="red" />
</div>
```

## See also

- [WAI-ARIA 1.2 deprecated requirements](https://www.w3.org/TR/wai-aria-1.2/#deprecated)
- {@link rule:aria-allowed-attr `aria-allowed-attr`}
- {@link rule:no-deprecated-attr `no-deprecated-attr`}

## Version history

- %version% - Rule added.
