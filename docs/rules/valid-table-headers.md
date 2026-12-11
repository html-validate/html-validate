---
docType: rule
name: valid-table-headers
category: document
summary: Require table cell `headers` to reference header cells in the same table
standards:
  - html5
---

# Require table cell `headers` attribute to reference header cells in the same table

The `headers` attribute on `<td>` and `<th>` associates a cell with its header cells by listing their ids.
Assistive technology uses this association to announce the headers when navigating the table.

According to the HTML specification each id must reference a `<th>` element in the same `<table>` as the cell, and a cell must not reference itself, directly or through the `headers` attribute of other cells.

This rule reports when the `headers` attribute references:

- an element which is not a `<th>` element.
- a `<th>` element in another `<table>` (including an outer table when tables are nested).
- the cell itself.
- a cell which, through its own `headers` attribute, eventually references this cell back.

A `<td>` element with the `columnheader` or `rowheader` role is accepted as a header cell: while it is not conforming HTML it is announced as a header by assistive technology.
Prefer using a `<th>` element instead.

References to ids which do not exist are reported by {@link rule:no-missing-references `no-missing-references`}.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="valid-table-headers"
<table>
  <tr>
    <th id="other-table">Projects</th>
  </tr>
</table>
<table>
  <tr>
    <td><span id="not-header">Objective</span></td>
  </tr>
  <tr>
    <td id="self" headers="other-table not-header self">15%</td>
  </tr>
</table>
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="valid-table-headers"
<table>
  <tr>
    <th id="projects">Projects</th>
    <th id="objective">Objective</th>
  </tr>
  <tr>
    <td headers="projects">15%</td>
    <td headers="objective">10%</td>
  </tr>
</table>
```

## See also

- [HTML Standard: Attributes common to `td` and `th` elements](https://html.spec.whatwg.org/multipage/tables.html#attributes-common-to-td-and-th-elements)
- [ACT rule a25f45: Headers attribute specified on a cell refers to cells in the same table element](https://www.w3.org/WAI/standards-guidelines/act/rules/a25f45/proposed/)
- [WCAG technique H43: Using id and headers attributes to associate data cells with header cells in data tables](https://www.w3.org/WAI/WCAG22/Techniques/html/H43)
- {@link rule:no-missing-references `no-missing-references`}

## Version history

- %version% - Rule added.
