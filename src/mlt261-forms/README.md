# mlt261-forms

Forms built from a declaration that a service gives. Plain ES modules and stylesheets, with no build step. It stands beside `mlt261` in one folder and uses its elements and templates.

Audience: developers of a web application whose service declares its forms.

## Use

```js
import { Form } from "./mlt261-forms/index.js";

const form = new Form({
	id: "launch",
	title: "Start a session",
	fields: [
		{ name: "member", kind: "record", collection: "people", label: "Member", required: true },
		{ name: "goal", kind: "long", label: "Goal", required: true, max: 2000 }
	],
	commands: [{ name: "launch", label: "Start" }]
}, {
	templates,
	records: (collectionName) => model.all(collectionName),
	send: (commandName, formValues) => transport.ask("execute-action", { action: commandName, ...formValues })
});
document.querySelector("modal-body").append(form.node);
form.focus();
```

The page also loads `mlt-forms.css`, and `mlt-forms-lang-en.css` or the application's own words for the same classes.

## The declaration

| Of a form | Meaning |
|---|---|
| `id` | Names the form, and its template |
| `title` | Shown above the fields |
| `fields` | The fields, in their order |
| `commands` | `{ name, label, icon, isDanger, word, plan }` each. `icon` is the `data-icon` for the application's stylesheet. The first is the one the Enter key runs. With none declared there is one, `confirm` |

| Of a field | Meaning |
|---|---|
| `name`, `kind` | Required. Two fields of one name are an error, and so is an unknown kind |
| `label`, `hint` | Texts of the service. With no `label`, the label has the class `label-<name>` for the stylesheet of the language |
| `value` | The value it starts with |
| `required` | It cannot stay empty. A `flag` must be on |
| `readOnly` | Shown and sent, and cannot be changed |
| `hidden` | Sent and not shown |
| `when` | `{ field, is: [values] }`: shown and sent only while that field, declared before it, has one of the values |
| `min`, `max` | The limits of a `number`. For a text, `max` is its length |
| `pattern` | An expression the whole text must match |
| `options` | Of `choice` and `several`: texts, or records with `id` and `name` |
| `collection` | Of `record` |
| `fields` | Of `rows`: the fields of one row |

| Kind | Value |
|---|---|
| `text`, `long`, `password` | A text |
| `number` | A number or `null` |
| `flag` | `true` or `false` |
| `choice`, `record` | The `id` as a text, or `null` |
| `several` | A list of `id` |
| `moment` | Date and time in UTC, or `null`. The person sees local time. It may start as seconds since 1970, a number or `{ time }` |
| `colour` | A colour as `#rrggbb`, or `null`. The person picks it or types its code |
| `file` | A `File` or `null` |
| `rows` | A list of records |
| `copy` | None. It shows a text with a button that copies it. An `https:` address is a link too: a click opens a tab, and where the browser blocks it, the address is copied and the control says so |
| `link`, `code`, `bytes`, `period`, `list` | As it came. It is shown as `mlt261-blocks` writes it, and nobody types it |

## A command that asks first

| Of a command | Meaning |
|---|---|
| `word` | A text the person types before the command runs, such as the name of what is destroyed. Capitals and spaces count |
| `plan` | The name of a plan. `plan(planName, formValues)` of the application gives what to show, an element or a list of them. It does nothing else |

- The first press shows the plan and asks for the word, in a `form-review` above the commands. The next press runs the command.
- A plan holds for the values it was made of. A change of a field takes it away, and so does a refusal, and the next press asks for a new one.
- `send` does not get the word. **It protects a person from a slip, and gives no right**: the service checks the right itself.
- A form with nothing to fill in may show both at once: call `submit(commandName)` after it is put on screen.

## What a form does

- A wrong value is marked at its field, every one at once, and the first is focused. The mark goes when the person changes the field.
- `send` may reject with an Error that has `fields`, a text by field name. Each text is shown at its field. A text for a field that is not on screen is shown in the message of the form, and so is the `detail` of the Error. None is lost.
- After a refusal or a broken connection everything typed stays, and the person may send again.
- **A command cannot run twice.** Nothing runs while one is under way, or after one has succeeded. To run it again, make a new form with `values` of the earlier run.
- `isTouched` says whether something is typed that no command has taken. Ask it before a reload.

## A box with an address

`new ScreenLink(templates, address)` is a `ScreenModal` that shows the control `copy` after its `view-text`. The page writes the words and the commands, enters the box, and gives the focus to its `focusNode`, the link. A page whose own command opens a tab shows this box where `openTab` of `mlt261` answers `false`.

## A template of your own

A page that holds `<template id="mlt-form-<id>">` replaces the layout of that form:

```html
<template id="mlt-form-launch">
	<form-layout class="two-columns">
		<form-field name="goal"></form-field>
		<form-field name="member"></form-field>
		<form-commands></form-commands>
	</form-layout>
</template>
```

- `form-field`, `form-title`, `form-message` and `form-commands` name the places. Each part stands in the first place that names it.
- **A part the template does not name follows after it.** A new field of the service appears, although the template is older.
- A place for a field that the service does not declare vanishes.

## A control of your own

`controls: { byName: { host: createHost }, byKind: { choice: createChoice } }` replaces the control of one field, or of a whole kind. A name goes before a kind. The function gets the field and returns a control:

| Part | Does |
|---|---|
| `node` | The element. An `input`, `select` or `textarea`, or an element that holds several |
| `read()` | Gives the value. `undefined` is no value of the form |
| `write(value)` | Shows a value, or nothing for `null` |
| `fault()` | Optional. Gives the word of a fault, a class of `form-error`, or an empty text |

A control that is no native field raises a bubbling `input` event when its value changes.
