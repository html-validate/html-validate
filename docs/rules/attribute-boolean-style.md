---
docType: rule
name: attribute-boolean-style
category: style
summary: Require a specific style for boolean attributes
standards:
  - html5
---

# Boolean attribute style

Boolean attributes are attributes without a value and the presence of the attribute is considered a boolean `true` and absence a boolean `false`.
The [HTML5 standard][whatwg] allows three styles to write boolean attributes:

- `<input required>` (omitting the value)
- `<input required="">` (empty string)
- `<input required="required">` (attribute name)

This rule requires a specific style when writing boolean attributes.
Default is to omit the value.

This rule does not have an effect on regular attributes with empty values, see {@link attribute-empty-style} instead.

[whatwg]: https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#boolean-attributes

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="attribute-boolean-style"
<input required="" />

<input required="required" />
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="attribute-boolean-style"
<input required />
```

## Options

This rule takes an optional object:

```json
{
  "style": "omit",
  "ignoreCase": false
}
```

### Style

- `omit` require boolean attributes to omit value, e.g. `<input required>`
- `empty` require boolean attributes to be empty string, e.g. `<input required="">`
- `name` require boolean attributes to be the attributes name, e.g. `<input required="required">`

### `ignoreCase`

- type: `boolean`
- default: `false`

Only used with the `name` style.
By default the value must match the attribute name exactly as written, including case: `<input required="required">` and `<input REQUIRED="REQUIRED">` are both correct, but `<input required="REQUIRED">` is not.

When enabled the value can be written in a different case than the attribute name (ASCII case-insensitive), e.g. `<input required="REQUIRED">`.

With `ignoreCase` disabled (default):

```html validate name="ignore-case-disabled" rules="attribute-boolean-style" attribute-boolean-style='{ "style": "name" }'
<input required="REQUIRED" />
```

With `ignoreCase` enabled:

```html validate name="ignore-case-enabled" rules="attribute-boolean-style" attribute-boolean-style='{ "style": "name", "ignoreCase": true }'
<input required="REQUIRED" />
```

## Version history

- %version% - `ignoreCase` option added and decode character references before matching the attribute name with the `name` style.
