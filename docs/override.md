# Replace a thing by its ID

Everything that an application may replace is known by an ID. It is defined once and used by that ID alone. Back to [README.md](../README.md).

Audience: developers who change or extend what MLT brings.

| Thing | Define or replace it | Its words in the language file | Its layout |
|---|---|---|---|
| Button | `addButtons({ <picture>: ["<id>"] })` | `button.button-<id>::after` | |
| Command | `addCommands({ <id>: { kinds, fits, … } })` | `.menu-<id>::after`, `button.button-<id>::after` | |
| Kind of field | `addFieldKinds({ <kind>: (fieldData, formTools) => control })` | `label.label-<name>::before`, by the name of the field | |
| Form | `addForms({ <id>: { icon, fields, commands } })` | `b.dialog-<id>::before`, the title of its box | `<template id="mlt-form-<id>">` |
| Dialog | `plane.addDialogs({ <id>: (plane, data) => promise })` | `b.dialog-<id>::before`, `view-text.<id>::after` | `<template id="mlt-dialog-<id>">` |
| Kind of block | `addBlockKinds({ <kind>: (blockData, blockPath, blockTools) => nodes })` | | |
| State | `plane.addStates({ <name>: (plane) => … })` | `view-text.<name>::after` | `<template id="mlt-screen-plain">` |
| Picture | `[data-i="<name>"]::before { mask-image: url(…); }` in a later layer | | |

- **A later definition takes the place of the earlier one**, and nothing else changes. The order is MLT, MPA, the application, then a part of a project.
- One place alone may differ too. The data of one form, dialog or block goes before what is defined under the ID. `controls` changes a field in one form, and `drawings` a block in one answer.
- An unknown kind of field, form, dialog or state is an error. A block of an unknown kind shows its `text`, so that a newer service stays readable.

```js
addForms({ "sign-in-code": { icon: "key", fields: [{ name: "code", kind: "string", required: true, max: 8, autocomplete: "one-time-code" }], commands: ["sign-in"] } });
plane.addDialogs({ message: (messagePlane, { text }) => showInMyOwnBox(text) });
```
