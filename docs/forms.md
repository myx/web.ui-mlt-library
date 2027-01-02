# Forms

A form is built from a declaration, which a service or the application gives. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

Its fields are in [fields.md](fields.md), and a form in a box is a dialog, see [dialogs.md](dialogs.md).

## Use

```js
import { Form } from "./mlt261-forms/index.js";

const form = new Form({
	id: "launch",
	title: "Start a session",
	fields: [
		{ name: "member", kind: "record", collection: "people", label: "Member", required: true },
		{ name: "goal", kind: "text", label: "Goal", required: true, max: 2000 }
	],
	commands: [{ name: "launch", label: "Start" }]
}, {
	templates,
	records: (collectionName) => model.all(collectionName),
	blocks: (fieldData) => fieldData.address ? readBlock(fieldData.address) : drawBlock(fieldData.block),
	send: (commandName, formValues) => transport.ask("execute-action", { action: commandName, ...formValues })
});
document.querySelector("modal-body").append(form.node);
form.focus();
```

The page also loads `mlt-forms.css`, and `mlt-forms-lang-en.css` or the application's own words for the same classes.

## The declaration of a form

| Of a form | Meaning |
|---|---|
| `id` | Names the form, and its template |
| `title` | Shown above the fields |
| `fields` | The fields, in their order |
| `commands` | `{ name, label, icon, isDanger, isExtra, word, plan }` each. `icon` is the picture, as `data-icon`. The first is the one the Enter key runs. `isExtra` leaves its button out of the form, and a dialog menu can still run it. With none declared there is one, `confirm` |

| What `new Form(data, tools)` takes as tools | Meaning |
|---|---|
| `send(commandName, formValues)` | Required. Does the work, and gives a promise |
| `values` | What the fields start with, before their own `value` |
| `templates` | The `TemplateSet` of the page, for a layout of your own |
| `records(collectionName)` | The options of a `record`, a `person` and a `team` |
| `find(fieldData, findText, { from })` | Asks the service for the options of a field with `isRemote`, see "Options found at the service" in [fields.md](fields.md) |
| `findChosen(fieldData, chosenIds)` | Asks the service for the names of chosen options that came by their `id` alone. One that it leaves out is refused |
| `blocks(fieldData)` | What a field of the kind `block` shows |
| `plan(planName, formValues)` | What stands before a command that asks first |
| `controls` | Controls for this form alone, see [fields.md](fields.md) |

| Member | What it is |
|---|---|
| `node` | The `<form>`, for the application to put on screen |
| `values()` | The values now |
| `state` | `open`, `busy` while a command is under way, `sent` once one has succeeded |
| `isTouched` | Whether something is typed that no command has taken |
| `commands` | The commands of the form, including the extras that only a dialog menu shows |
| `focus()` | Goes to the first wrong field, else to the first one |
| `submit(commandName)` | Checks the fields and runs the command. Gives a promise of `{ isSent, result }` |

## What a form does

- A wrong value is marked at its field, every one at once, and the first is focused. The mark goes when the person changes the field.
- `send` may reject with an Error that has `fields`, a text by field name. Each text is shown at its field. For a `group` the value is such a record again, and for `rows` a record by the number of the row, from 0. A text for a field that is not on screen is shown in the message of the form, with its whole path such as `address.city`, and so is the `detail` of the Error. None is lost.
- After a refusal or a broken connection everything typed stays, and the person may send again.
- **A command cannot run twice.** Nothing runs while one is under way, or after one has succeeded. To run it again, make a new form with `values` of the earlier run.
- `isTouched` says whether something is typed that no command has taken. Ask it before a reload.

## A command that asks first

| Of a command | Meaning |
|---|---|
| `word` | A text the person types before the command runs, such as the name of what is destroyed. Capitals and spaces count |
| `plan` | The name of a plan. `plan(planName, formValues)` of the application gives what to show, an element or a list of them. It does nothing else |

- The first press shows the plan and asks for the word, in a `form-review` above the commands. The next press runs the command.
- A plan holds for the values it was made of. A change of a field takes it away, and so does a refusal, and the next press asks for a new one.
- `send` does not get the word. **It protects a person from a slip, and gives no right**: the service checks the right itself.
- A form with nothing to fill in may show both at once: call `submit(commandName)` after it is put on screen.

## A form of your own

A form is known by its ID. `addForms` adds one, and `new Form({ id })` or a dialog with that `formId` draws it:

```js
addForms({ lamp: { icon: "lamp", fields: [{ name: "place", kind: "string", required: true }], commands: ["add"] } });
const form = new Form({ id: "lamp" }, { send: (commandName, formValues) => service.ask("add-lamp", formValues) });
plane.openDialog("ask-value", { formId: "lamp", send: (formValues) => service.ask("add-lamp", formValues) });
```

- The `send` of a form gets the name of the command first, and that of a dialog gets the values first.
- A command that is a text, as `"add"`, is `{ name: "add" }`. Its word and its picture are those of the button with that name.

- An ID that is there takes the new form. So an application replaces one of the library, such as `sign-in-code`, and nothing else changes.
- What the data of a `new Form` gives goes before what was added. An ID that nobody added, with no `fields` in the data, is an error.
- The title of its box comes from the stylesheet of the language, by the class `dialog-<id>`.

## A template of your own

A page that holds `<template id="mlt-form-<id>">` replaces the layout of that form:

```html
<template id="mlt-form-launch">
	<form-title></form-title>
	<form-layout class="two-columns">
		<form-field name="goal"></form-field>
		<form-field name="member"></form-field>
		<form-commands></form-commands>
	</form-layout>
</template>
```

- `form-field`, `form-title`, `form-message` and `form-commands` name the places. Each part stands in the first place that names it.
- **A part the template does not name follows after it.** A new field of the service appears, although the template is older. Only a title needs its `form-title`, and is not shown without it.
- A place for a field that the service does not declare vanishes.
