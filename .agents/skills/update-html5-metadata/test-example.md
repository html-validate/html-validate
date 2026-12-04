# Metadata property test example

```ts
expect.assertions(1);
const markup = /* HTML */ ` <element></element> `;
const { meta } = getElement(markup, "element");
expect(meta?.property).toBe(result);
```
