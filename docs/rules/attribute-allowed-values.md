---
docType: rule
name: attribute-allowed-values
category: content-model
summary: Validate permitted attribute values
standards:
  - html5
---

# Allowed attribute values

Validates attributes for allowed values.
Enumerated string values are matched ASCII case-insensitive while regular expressions are matched case sensitive unless `/i` is used.

Use [element-required-attributes](/rules/element-required-attributes.html) to validate presence of attributes.

The requirements comes from the [element metadata](/usage/elements.html):

```json
{
  "input": {
    "attributes": {
      "type": {
        "enum": ["text", "email", "..."]
      }
    }
  }
}
```

For list attributes (when `list` is set in the metadata) the value is split into tokens, either by whitespace or by the given delimiter, and each token must match one of the allowed values.
Each invalid token is reported separately.

Character references are decoded before the value (or each token) is matched, e.g. `type="&#116;ext"` is matched as `text`.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="attribute-allowed-values"
<a href>...</a>

<input type="foobar" />

<link rel="stylesheet" href="style.css" blocking="render foobar" />
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="attribute-allowed-values"
<a href="page.html">...</a>

<input type="text" />

<link rel="stylesheet" href="style.css" blocking="render" />

<a href="#" accesskey="&amp;">...</a>
```

## Version history

- %version% - Decode character references before matching attribute values and match boolean and enumerated values ASCII case-insensitive.
- 11.29.0 - Treat form feed as separator in space-separated list attributes.
- 11.28.0 - Each invalid token in list attributes is reported separately.
