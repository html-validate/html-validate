---
name: create-branch
description: "Create a new git branch following the project naming standard. Use when asked to create, start or name a branch, or before starting new work that needs a branch."
argument-hint: "What the branch is for"
---

# Create a branch

## Name

Branch names are `<type>/<description>`, where `<description>` is a short kebab-case summary (e.g. `bugfix/style-hidden-visibility`).

The branch's primary purpose decides the type, even if it also contains other kinds of changes:

- `feature`: new user-visible functionality, such as a new rule, option or public API.
- `bugfix`: fixes an issue with an existing feature.
  Behavior changes are fine, but no new rules, options or APIs.
- `docs`: changes user-visible documentation in `docs/`, including the code generating it and the site styling.
- `refactor`: changes that are not user-visible.

## Base

Unless instructed otherwise, base the branch on the latest `master`:

```bash
git fetch origin
git switch -c <type>/<description> origin/master --no-track
```
