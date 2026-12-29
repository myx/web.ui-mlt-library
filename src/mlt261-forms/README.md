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
	blocks: (fieldData) => fieldData.address ? readBlock(fieldData.address) : drawBlock(fieldData.block),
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
| `commands` | `{ name, label, icon, isDanger, word, plan }` each. `icon` is the picture, as `data-icon`. The first is the one the Enter key runs. With none declared there is one, `confirm` |

| Of a field | Meaning |
|---|---|
| `name`, `kind` | Required. Two fields of one name are an error, and so is an unknown kind |
| `label`, `hint` | Texts of the service. With no `label`, the label has the class `label-<name>` for the stylesheet of the language |
| `value` | The value it starts with |
| `required` | It cannot stay empty. A `flag` must be on. An open `flag` must be answered, and No is an answer. A `map` needs one name |
| `readOnly` | Shown and sent, and cannot be changed |
| `hidden` | Sent and not shown |
| `when` | `{ field, is: [values] }`: shown and sent only while that field, declared before it, has one of the values |
| `min`, `max` | The limits of a `number`. For a text, a `mail` and a `phone`, `max` is its length |
| `step` | Of `number`: a value off the step, counted from `min` or from 0, is wrong |
| `digits` | Of `number`: the digits after the point where the value is written for a person, no more and no fewer |
| `unit` | Of `number`: a text after the input, in an element `form-unit`, and after the number in a view |
| `isOpen` | Of `flag`: it is a choice of Yes and No with no answer at the start |
| `pattern` | An expression the whole text must match |
| `autocomplete` | Of `text`, `password` and `mail`: what the browser may fill in, such as `one-time-code`. With none it fills in nothing |
| `isTyped` | Of `code`: it is typed in a field of fixed width, which scrolls inside itself. The key Tab leaves it as any other. Of `link`: the address is typed, and a link beside it opens it |
| `language` | Of `code`: the `data-language` of the field and of the written `code`, for the application's own stylesheet or drawing |
| `options` | Of `choice`, `several` and `icon`: texts, or records with `id` and `name`, see the next table |
| `shows` | Of `choice`, `record`, `person` and `team`: `menu`, `tabs`, `radio` or `search`. With none it is `search` where there are more than 20 options, else `radio` where an option has a `hint` or `fields` and there are at most seven options, else `menu`. Of `several`: `search`, which it also is with none and more than 20 options, see "Options found by typing" |
| `columns` | Of `choice` and `several`: the options are the rows of a table, see "Options in a table". `shows` then holds nothing, and no number of options makes it a search |
| `collection` | Of `record`. Of `person` and `team` it is `people` and `groups` where the field names none |
| `fields` | Of `rows`: the fields of one row. Of `group`: its fields |
| `block`, `address` | Of `block`: what to show, or in its place what is read later, see "A block among the fields" |

| Of an option | Meaning |
|---|---|
| `id`, `name` | The value, and the text shown |
| `hint` | Shown under the name. In a `menu` it is the `title` |
| `refusal` | Why it cannot be chosen now. The option is disabled, and the text stands in place of the hint. In a `menu` it follows the name in brackets. A value that is chosen already stays chosen |
| `icon` | The `data-icon` of `option-name`, for the application's stylesheet. Not in a `menu`. In a field of the kind `icon`, an option with none has its `id` as the icon |
| `shortName` | What `tabs` show, with the name as `title` |
| `fields` | Of `choice` alone: see "Fields inside fields" |
| `cells` | With `columns`: the values of its row, a list in the order of the columns or a record by their names |

| Kind | Value |
|---|---|
| `text`, `long`, `password` | A text |
| `number` | A number or `null` |
| `day` | A date alone as `YYYY-MM-DD`, or `null`. No time zone shifts it |
| `clock` | A time of day alone as `HH:MM`, or `null` |
| `mail` | An address with one `@`, a text on both sides of it and no space, or `null` |
| `phone` | Digits, spaces, `+`, `-`, `.`, `(`, `)`, with three digits at least, or `null` |
| `flag` | `true` or `false`. With `isOpen`, `true`, `false` or `null`, picked by radios with the classes `option-yes` and `option-no` |
| `map` | A record of texts by name, `{}` where empty. It is typed as rows of a name and a value, whose labels have the classes `label-mapName` and `label-mapValue`. A row with neither is left out. The second of two equal names, and a value with no name, are wrong |
| `choice`, `record` | The `id` as a text, or `null`. `radio`, `tabs` and `search` that are not `required` have a first option "None", the class `option-none` |
| `several` | A list of `id` |
| `person`, `team` | As `record`: the `id` as a text, or `null` |
| `icon` | The name of an icon, or `null`. It is picked among radios over the `options` |
| `image` | `{ address, text }`, an address alone, or `null`. Nobody types it: it is shown as `mlt261-blocks` writes it |
| `code` | With `isTyped`, a text or `null`. `max` and `pattern` hold as for a `text`. Without it, see `link` |
| `moment` | Date and time in UTC, or `null`. The person sees local time. It may start as seconds since 1970, a number or `{ time }` |
| `colour` | A colour as `#rrggbb`, or `null`. The person picks it or types its code |
| `file` | A `File` or `null` |
| `rows` | A list of records |
| `group` | A record by the names of its fields |
| `copy` | None. It shows a text, or the link of an address, with the button that copies it: the `copyNode` of `mlt261`, see "One link" there |
| `link` | With `isTyped`, a whole address of `https`, `http`, `mailto` or `tel` as a text, or `null`. `max` and `pattern` hold as for a `text`. An address of `http` is taken, and only one of the page's own host gets a link |
| `link` and `code` with no `isTyped`, `bytes`, `period`, `elapsed`, `list` | As it came. It is shown as `mlt261-blocks` writes it, and nobody types it |
| `block` | None, and no control: see "A block among the fields" |

## Fields inside fields

A `group` and each row of `rows` hold fields of their own, to any depth, and `readOnly` on the outer field holds for all inside. The `fields` of an option are fields beside their `choice`, not inside it: they stand right after it, in the order of the options, and are shown, checked and sent only while that option is chosen, under their own names. Each gets that rule as its `when`; a `when` of its own names another field of the same option. An option of such a field may bring fields again, and two fields of one name are still an error.

## Options found by typing

`shows: "search"` of a `choice` or `several`, and so of `record`, `person` and `team`, is a text input with a list under it, in a `form-search`. With no `shows` and no `columns`, a field of more than 20 options is one too.

- Typed words, split at blanks, must all stand in the `name`, `shortName`, `hint` or `id` of an option, in any order. Case and accents do not count. Where nothing fits, a `search-none` says so.
- A press on the input, typing, or an arrow key opens the list. The focus alone does not. The list of a `choice` opens where the chosen option is in sight. Leaving the field closes it and puts the text back.
- A `choice` shows the name of the chosen option in the input. `several` shows each chosen one as a button before the input, in the order they were taken, and a press takes it out.
- The value of `several` is in the order of the options. Text that is typed and not taken is no value.
- A refused option is not taken, and one chosen already stays chosen.

| Key | While the list is open |
|---|---|
| Down, Up | The next or the one before among the shown, round at the ends, past the refused |
| Enter | Takes the active one, or the only one shown. It never sends the form |
| Escape | Closes the list and puts the text back. A dialog around stays open |
| Backspace | Of `several`, in an empty input: takes out the last chosen one |

While the list is closed, Down and Up open it, and Enter and Escape do what they do in any text field.

The page's own stylesheet of the language gives the words of `list-option.option-none > option-name` and of `search-none`.

`foldText(plainText)` gives a text as this search compares it, with case and accents left out, for a search of the page’s own.

## Options in a table

```js
{ name: "rigs", kind: "several", label: "Rigs",
	columns: ["Rig", { name: "since", label: "Since", kind: "day" }, { name: "load", label: "Load", kind: "number", unit: "kg" }],
	options: [
		{ id: "a", cells: ["Ada", "2026-03-01", 12] },
		{ id: "b", name: "Old rig", cells: { since: "2025-01-09", load: 7 }, refusal: "In repair" }
	] }
```

- A column is as that of a `table` block of `mlt261-blocks`: a text, or `{ name, label, kind, hidden }` with what its kind takes. A record of `cells` finds a column by its `name`.
- A cell is written by the kind of its column, as a view writes a value. A block and a table of `rows` are not drawn in a cell.
- An option is `{ id, name, cells, refusal, hint, fields }`. The `name` is no cell: it is the accessible name of the input of the row, and with none that is the text of the first cell shown. An option with no `cells` is a row with its name in the first column.
- `choice` has a radio first in each row, and one that is not `required` has a first row "None". `several` has a box first in each row, and one in the head for all, the class `option-all`. It takes no row that cannot be chosen.
- A press anywhere on a row takes it. A press on a link or a button in a cell does that alone.
- The `hint`, or the `refusal` in its place, stands below the first cell.
- A long table scrolls inside its own place, under its head. Under 480 pixels each row is a card with the input at its start, as in a table block. This needs the `plane` container of `mlt261`.

## A block among the fields

A field of the kind `block` shows what is no field, such as a table to look at, a warning or a text. It has a `name`, and may have `label` and `when`.

- `blocks(fieldData)` of the application gives what it shows: an element or a list of elements, or a promise of it. This module draws no block of its own. A form with a `block` field and no `blocks` is an error.
- With `block`, it is asked for as the form is built. With `address` in its place, `blocks` is called once, when the field first comes into view. A field that `when` hides is not in view.
- It stands in a `form-row` with `data-kind="block"`: its label, then a `form-block`. It has no hint, unit or error. While a promise is open the `form-row` has `aria-busy="true"`.
- A promise that fails, or a `blocks` that throws, leaves the `detail` or the `message` of the error and a button `button-retry` that asks again. The rest of the form works and can be sent.
- It is no value. It is not sent, checked or marked, and no `when` can name it. A refusal that names it is shown in the message of the form.
- Its buttons and inputs are its own: typing there does not touch the form, the Enter key in an input does not send it, and the focus of the form never lands there. A button of it needs `type="button"`, else it sends the form.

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
- `send` may reject with an Error that has `fields`, a text by field name. Each text is shown at its field. For a `group` the value is such a record again, and for `rows` a record by the number of the row, from 0. A text for a field that is not on screen is shown in the message of the form, with its whole path such as `address.city`, and so is the `detail` of the Error. None is lost.
- After a refusal or a broken connection everything typed stays, and the person may send again.
- **A command cannot run twice.** Nothing runs while one is under way, or after one has succeeded. To run it again, make a new form with `values` of the earlier run.
- `isTouched` says whether something is typed that no command has taken. Ask it before a reload.

## Dialogs

A dialog is a box known by its ID. `plane.openDialog(id, data)` opens it, and gives a promise.

```js
plane.addDialogs(basicDialogs({ controls }));
const answer = await plane.openDialog("confirm", { kind: "danger", text: "Stop the lamp?", commands: ["stop"], send: () => service.ask("stop") });
```

- The answer is `{ command, values, result }`: the command pressed, the values of the fields and what `send` gave. It is nothing where the box was closed.
- With `send(formValues, commandName)` the box stays open while the work is done, and a refusal stands in it. Where the box was closed meanwhile, the promise is refused with that error.

| ID | What it has by itself |
|---|---|
| `message` | The button OK. With nothing but words in it, any press closes it |
| `error`, `refused` | The button OK, or the commands of the data, such as `retry` |
| `confirm` | One command to agree |
| `confirm-word` | The same, and `word`, which a person types first. It is an error without one |
| `ask-value` | The fields of the data, and OK |
| `link` | `link`, an address with its copy button |
| `link-blocked` | The same, where the browser opened no tab for it |
| `leave` | The command `leave`, where typed text would be lost |
| `sign-in-ways` | The ways are the `commands` of the data |
| `sign-in-address`, `sign-in-code`, `sign-in-password` | Their fields, marked for the password store of the browser |
| `new-version`, `install` | The command `new-version`. The steps of an install are the `text` of the data |
| `offline`, `connecting`, `expired`, `obsolete` | The state, and the command that leads out of it |

What the data may hold, for each of them:

- `title` and `text`: a text, or an element of the application. Without a title the words come from the stylesheet of the language.
- `about`: an element or a list of them, shown after the text. `detail`: a text that is folded.
- `kind`: `alert`, `error`, `danger`, `info` or `success`. It gives the ground, the text colour, the head and the picture. `icon` is another picture. An `icon` with no `kind` gives the box the tone of that picture, as `data-tone`.
- `commands`: the names of its buttons. An empty list leaves OK alone. With the kind `danger` they are harmful ones, and the box starts on Cancel.
- `fields`, `values`, `word`, `plan` and `blocks`, as those of a form. `askPlan(planName, formValues)` gives the plan. `formId` names the form: one added with `addForms` brings its fields, its commands and its picture, and a template may lay it out. The `fields` follow those of that form.

An application makes one its own in two ways:

- **By a template** with the ID `mlt-dialog-<id>`. It holds a `modal-body`. `header-body`, `view-image`, `view-text`, `view-detail` and `view-commands` name the places. A text, a detail and commands with no place follow at the end.
- **By a function**: `plane.addDialogs({ "<id>": (plane, data) => <a promise> })`. A dialog of its own is added the same way, and may open a basic one. An ID that nobody added is an error.

Escape, a press beside the box and the button in its head close it. With something typed in it they ask first, in the box itself, with `Back` and `Leave`. The same again, or typing on, goes back to the text. `Cancel` closes at once, and while a command is under way nothing is asked. `plane.closeModal()` closes the box on top with no question, and `plane.view.isTouched` says whether something is typed there. One box is open at a time.

## A form of your own

A form is known by its ID. `addForms` adds one, and `new Form({ id })` or a dialog with that `formId` draws it:

```js
addForms({ lamp: { icon: "lamp", fields: [{ name: "place", kind: "text", required: true }], commands: ["add"] } });
const form = new Form({ id: "lamp" }, { send });
plane.openDialog("ask-value", { formId: "lamp", send });
```

- An ID that is there takes the new form. So an application replaces one of the library, such as `sign-in-code`, and nothing else changes.
- What the data of a `new Form` gives goes before what was added. An ID that nobody added, with no `fields` in the data, is an error.
- The title of its box comes from the stylesheet of the language, by the class `dialog-<id>`.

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

A kind of field is known by its name. `addFieldKinds({ host: createHost })` adds one for every form, and takes the place of one with that name. For one form alone, `controls: { byName: { host: createHost }, byKind: { choice: createChoice } }` replaces the control of one field, or of a whole kind. A name goes before a kind, and both before what was added. The function gets the field and returns a control:

| Part | Does |
|---|---|
| `node` | The element. An `input`, `select` or `textarea`, or an element that holds several |
| `read()` | Gives the value. `undefined` is no value of the form |
| `write(value)` | Shows a value, or nothing for `null` |
| `fault()` | Optional. Gives the word of a fault, a class of `form-error`, or an empty text |
| `refuse(record)` | Optional. Shows the texts of the fields inside, and gives back those it cannot show, each as `name: text` |

A control that is no native field raises a bubbling `input` event when its value changes.
