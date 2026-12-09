---
docType: rule
name: area-coords
category: content-model
summary: Require `<area>` coordinates to match the shape
standards:
  - html5
---

# Require `<area>` coordinates to match the shape

The number of values in the `coords` attribute of an `<area>` element must match the shape given by the `shape` attribute:

- `circle`: exactly 3 values (center x, center y and radius).
- `poly`: an even number of values, at least 6 (a pair of x and y for each point).
- `rect`: exactly 4 values (left, top, right and bottom).

When the `shape` attribute is omitted the shape is a rectangle.

Additionally the values must be valid for the shape:

- `circle`: the radius must not be negative.
- `rect`: left must be less than right and top must be less than bottom.

The following are not validated by this rule:

- `shape="default"`, the `coords` attribute must not be used at all which is validated by {@link rule:attribute-misuse `attribute-misuse`}.
- Invalid `shape` keywords or `coords` values that are not a valid list of floating-point numbers, these are validated by {@link rule:attribute-allowed-values `attribute-allowed-values`}.
- Dynamic values.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="area-coords"
<map name="imagemap">
  <area shape="circle" coords="50,50" href="circle.html" alt="Circle" />
  <area shape="poly" coords="0,0,100,0,50" href="poly.html" alt="Polygon" />
  <area coords="0,0,100" href="rect.html" alt="Rectangle" />
  <area shape="circle" coords="50,50,-25" href="circle.html" alt="Circle" />
  <area coords="100,0,0,100" href="rect.html" alt="Rectangle" />
</map>
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="area-coords"
<map name="imagemap">
  <area shape="circle" coords="50,50,25" href="circle.html" alt="Circle" />
  <area shape="poly" coords="0,0,100,0,50,100" href="poly.html" alt="Polygon" />
  <area coords="0,0,100,100" href="rect.html" alt="Rectangle" />
</map>
```

## See also

- [HTML Living Standard: `shape` attribute](https://html.spec.whatwg.org/multipage/image-maps.html#attr-area-shape)
- {@link rule:area-alt `area-alt`}

## Version history

- %version% - Rule added.
