---
docType: rule
name: dialog-name
category: a11y
summary: Require dialogs to have an accessible name
standards:
  - wai-aria
  - wcag-2.2-a
  - wcag-2.1-a
  - wcag-2.0-a
---

# Require dialogs to have an accessible name

Dialogs must have an accessible name so assistive technology can announce what the dialog is about when it opens.
Unlike buttons and links the name of a dialog is not computed from its content, a heading inside the dialog is not enough.

The following elements and roles are considered dialogs:

- `<dialog>`
- `[role="dialog"]`
- `[role="alertdialog"]`

The name can be provided using either:

- `aria-labelledby` referencing an element with text (recommended, as it keeps the name visible to all users).
- `aria-label`.

By default `title` is not accepted as a name source, see the `allowTitle` option below.

Dialogs hidden from the accessibility tree are ignored.

## Rule details

Examples of **incorrect** code for this rule:

```html validate name="incorrect" rules="dialog-name"
<div role="dialog">
  <h1>Dialog title</h1>
</div>

<dialog open>
  <h1>Dialog title</h1>
</dialog>
```

Examples of **correct** code for this rule:

```html validate name="correct" rules="dialog-name"
<div role="dialog" aria-labelledby="dialog-title">
  <h1 id="dialog-title">Dialog title</h1>
</div>

<dialog open aria-label="Dialog title">
  <p>Dialog content</p>
</dialog>
```

## Options

This rule takes an optional object:

```json
{
  "allowTitle": false
}
```

### `allowTitle`

When enabled a non-empty `title` attribute is accepted as the accessible name of the dialog.

While `title` is used as a fallback when computing the accessible name it is not recommended as the primary method: the tooltip is not available to touch and keyboard users and is not consistently announced by all assistive technology.

With this option disabled (default) the following is **incorrect**:

```html validate name="allow-title-disabled" rules="dialog-name" dialog-name='{ "allowTitle": false }'
<dialog open title="Dialog title">
  <p>Dialog content</p>
</dialog>
```

With this option enabled the following is **correct**:

```html validate name="allow-title-enabled" rules="dialog-name" dialog-name='{ "allowTitle": true }'
<dialog open title="Dialog title">
  <p>Dialog content</p>
</dialog>
```

## Version history

- %version% - Rule added.
