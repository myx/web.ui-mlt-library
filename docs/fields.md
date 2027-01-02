# Fields

The kinds of field, what each takes and what value it gives. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

```js
fields: [
	{ name: "place", kind: "string", label: "Place", required: true, max: 40 },
	{ name: "way", kind: "choice", label: "Way", value: "mail", options: [{ id: "mail", name: "By mail" }, { id: "post", name: "By post", fields: [{ name: "street", kind: "string", label: "Street", required: true }] }] },
	{ name: "since", kind: "day", label: "Since" },
	{ name: "note", kind: "text", label: "Note", when: { field: "way", is: ["mail"] } }
]
```

A form takes them, see [forms.md](forms.md). A view, a table and a single value take the same declaration, see [values.md](values.md).

## The kinds

| Kind | Value |
|---|---|
| `string` | A line of text |
| `text` | A text block, typed in a text area |
| `password` | A text without its letters shown |
| `number` | A number or `null` |
| `percent` | As `number`, with the sign after it: 12.5 is 12.5% |
| `money` | `{ amount, currency }`, or `null` with no amount. It takes no part less than the least coin of the currency |
| `period` | With `isTyped`, seconds or `null`, typed in its `units`. Without it, see `link` |
| `passcode` | A code for one use, as a text of figures, or `null` |
| `network` | An address of the net with its mask, such as `192.0.2.0/24` or `2001:db8::/32`, or `null` |
| `week` | A list of `{ day, from, to }`, the days from 1 for Monday, and `[]` where empty. Hours that end at or before their beginning go on in the next day, and `00:00` to `00:00` is a whole day. They are typed as rows, or drawn along the bar of a day by quarters of an hour. Drawn hours that meet others become one with them. The button of a day that has hours takes them for other days, in place of theirs |
| `month` | A month alone as `YYYY-MM`, or `null` |
| `span` | `{ from, to }`, or `null` with neither. Both ends are values of the kind `of`, and the second is never before the first |
| `day` | A date alone as `YYYY-MM-DD`, or `null`. No time zone shifts it |
| `clock` | A time of day alone as `HH:MM`, or `null` |
| `mail` | An address with one `@`, a text on both sides of it and no space, or `null` |
| `phone` | Digits, spaces, `+`, `-`, `.`, `(`, `)`, with three digits at least, or `null`. With `isGrouped` the number stands in groups while it is typed, and is sent as its digits, after a `+` where one was typed. The groups are those of the mobile numbers of its country, known by the code after the `+`. A number with no `+` or of another code has groups of three |
| `flag` | `true` or `false`. With `isOpen`, `true`, `false` or `null`, picked by radios with the classes `option-yes` and `option-no`. With `hasEnd` it may end by itself: then it is `{ until }`, a moment in UTC, in place of `true` |
| `map` | A record of texts by name, `{}` where empty. It is typed as rows of a name and a value, whose labels have the classes `label-mapName` and `label-mapValue`. A row with neither is left out. The second of two equal names, and a value with no name, are wrong |
| `choice`, `record` | The `id` as a text, or `null`. `radio`, `tabs` and `search` that are not `required` have a first option "None", the class `option-none` |
| `several` | A list of `id` |
| `person`, `team` | As `record`: the `id` as a text, or `null` |
| `icon` | The name of an icon, or `null`. It is picked among radios over the `options` |
| `image` | `{ address, text }`, an address alone, or `null`. Nobody types it: it is shown as [values.md](values.md) says |
| `code` | With `isTyped`, a text or `null`. `max` and `pattern` hold as for a `string`. Without it, see `link` |
| `moment` | Date and time in UTC, or `null`. The person sees local time. It may start as seconds since 1970, a number or `{ time }` |
| `colour` | A colour as `#rrggbb`, or `null`. The person picks it or types its code |
| `file` | A `File` or `null` |
| `rows` | A list of records |
| `group` | A record by the names of its fields |
| `copy` | None. It shows a text, or the link of an address, with the button that copies it: see "A link, and a text to copy" in [controls.md](controls.md) |
| `link` | With `isTyped`, a whole address of `https`, `http`, `mailto` or `tel` as a text, or `null`. `max` and `pattern` hold as for a `string`. An address of `http` is taken, and only one of the page's own origin gets a link |
| `link`, `code` and `period` with no `isTyped`, `bytes`, `elapsed`, `list`, `geo`, `geo-row` | As it came. It is shown as [values.md](values.md) says, and nobody types it |
| `block` | None, and no control: see "A block among the fields" |

## The declaration of a field

| Of a field | Meaning |
|---|---|
| `name`, `kind` | Required. Two fields of one name are an error, and so is an unknown kind of a field that is shown |
| `label`, `hint` | Texts of the service. With no `label`, the label has the class `label-<name>` for the stylesheet of the language |
| `value` | The value it starts with |
| `required` | It cannot stay empty. A `flag` must be on. An open `flag` must be answered, and No is an answer. A `map` needs one name |
| `readOnly` | Shown and sent, and cannot be changed |
| `hidden` | Sent and not shown |
| `when` | `{ field, is: [values] }`: shown and sent only while that field, declared before it, has one of the values |
| `min`, `max` | The limits of a `number`, a `percent`, an amount of `money`, and of a `period` in seconds. For a text, a `mail` and a `phone`, `max` is its length |
| `step` | Of `number`: a value off the step, counted from `min` or from 0, is wrong |
| `digits` | Of `number`: the digits after the point where the value is written for a person, no more and no fewer |
| `unit` | Of `number`: a text after the input, in an element `form-unit`, and after the number in a view |
| `isOpen` | Of `flag`: it is a choice of Yes and No with no answer at the start. Of `span`: one end may stay empty |
| `hasEnd` | Of `flag`: the moment it ends may be given, and is never over already |
| `format` | Of `string`: it stands in groups while it is typed, see "A text in groups" |
| `hasGo` | Of `string`, `mail` and `password`: a button inside the field, there once something is typed, runs the first command of the form |
| `menu` | Entries that a dialog menu shows for this field while it is selected. They are menu entries as in [commands.md](commands.md), and their command is not a command of the form |
| `length`, `isSending` | Of `passcode`: how many figures, 6 where nothing is said, and whether the form sends itself once they are all there |
| `of` | Of `span`: the kind of its ends, `day` where nothing is said, `moment`, `month` or `clock` |
| `units` | Of a typed `period`: any of `day`, `hour`, `minute` and `second`. Hours and minutes where nothing is said |
| `currencies` | Of `money`: the codes offered, such as `["NZD", "EUR"]`. A value in another currency has to be chosen anew |
| `pattern` | An expression the whole text must match |
| `autocomplete` | Of `string`, `password` and `mail`: what the browser may fill in, such as `one-time-code`. With none it fills in nothing |
| `isTyped` | Of `period`: it is typed. Of `code`: it is typed in a field of fixed width, which scrolls inside itself. The key Tab leaves it as any other. Of `link`: the address is typed, and a link beside it opens it |
| `language` | Of `code`: the `data-language` of the field and of the written `code`, for the application's own stylesheet or drawing |
| `options` | Of `choice`, `several` and `icon`: texts, or records with `id` and `name`, see the next table. A name may be an element, see "A name that is an element" |
| `shows` | Of `choice`, `record`, `person` and `team`: `menu`, `tabs`, `radio` or `search`. With none it is `search` where there are more than 20 options, else `radio` where an option has a `hint` or `fields` and there are at most seven options, else `menu`. Of `several`: `search`, which it also is with none and more than 20 options, see "Options found by typing", or `grid`: short options, such as the days of a week, side by side in as many columns as there is room for |
| `columns` | Of `choice` and `several`: the options are the rows of a table, see "Options in a table". `shows` then holds nothing, and no number of options makes it a search |
| `isRemote` | Of `choice`, `several`, `record`, `person` and `team`: the options are found at the service, see "Options found at the service" |
| `collection` | Of `record`. Of `person` and `team` it is `people` and `groups` where the field names none |
| `fields` | Of `rows`: the fields of one row. Of `group`: its fields |
| `block`, `address` | Of `block`: what to show, or in its place what is read later, see "A block among the fields" |

| Of an option | Meaning |
|---|---|
| `id`, `name` | The value, and the text shown |
| `hint` | Shown under the name. In a `menu` it is the `title` |
| `refusal` | Why it cannot be chosen now. The option is disabled, and the text stands in place of the hint. In a `menu` it follows the name in brackets. A value that is chosen already stays chosen |
| `icon` | A picture before the name, by its name as in [commands.md](commands.md), "The set of buttons". Not in a `menu`, and not in a table. In a field of the kind `icon`, an option with none has its `id` as the icon |
| `titleShort` | What `tabs` show, with the name as `title` |
| `fields` | Of `choice` alone: see "Fields inside fields" |
| `cells` | With `columns`: the values of its row, a list in the order of the columns or a record by their names |

For an option, the value is `id`, else `value`; the shown name is `title`, else `titleShort`, else `name`, else the value. A title may be an element like a name. An option with no icon uses the icon of its field. On a plane narrower than 30em, or in `column`, `cell` or `compact` zoom, an option shows `titleShort` in place of its full label when there is one.

## A text in groups

```js
{ name: "licence", kind: "string", label: "Licence", max: 16, format: { groups: [4], separator: "-", isUpper: true } }
{ name: "card", kind: "string", label: "Address of the card", max: 12, format: { groups: [2], separator: ":", characters: "0-9A-F", isUpper: true } }
```

- `groups` are the sizes in their order, and the last one goes on to the end. `separator` is a space where nothing is said.
- `characters` are those it takes, as inside the brackets of an expression. Letters and figures where nothing is said. Anything else is left out, so a text may be pasted as it was written.
- The value is the text with no separators, and `max` and `pattern` are asked of that. A view shows the groups too.

## Fields inside fields

A `group` and each row of `rows` hold fields of their own, to any depth, and `readOnly` on the outer field holds for all inside. The `fields` of an option are fields beside their `choice`, not inside it: they stand right after it, in the order of the options, and are shown, checked and sent only while that option is chosen, under their own names. Each gets that rule as its `when`; a `when` of its own names another field of the same option. An option of such a field may bring fields again, and two fields of one name are still an error.

## Options found by typing

`shows: "search"` of a `choice` or `several`, and so of `record`, `person` and `team`, is a text input with a list under it, in a `form-search`. With no `shows` and no `columns`, a field of more than 20 options is one too.

- Typed words, split at blanks, must all stand in the `name`, `titleShort`, `hint` or `id` of an option, in any order. Case and accents do not count. Where nothing fits, a `search-none` says so.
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

## A name that is an element

The `name` of an option may be an element, or a list of elements and texts. So its words can stand in the stylesheet of the language, and change with it:

```js
{ name: "measure", kind: "choice", label: "Measure", options: [{ id: "runs", name: el("span", { "data-t": "runs" }) }, { id: "cost", name: "Cost" }] }
```

- It works in every form of `choice` and `several`, in the `timeSpan` of a chart, in a view, and in the filter of a table.
- Each drawing gets a copy, so the same options may be drawn many times. A listener on the element is not copied.
- A menu, the input of a search and the accessible name of a row take text alone. They get the words as the page shows them, with what `::before` and `::after` write. They get them anew after each stylesheet that a `<link>` loads. A search finds an option by those words.
- While there are no words yet, the `id` stands there.
- Give such an option a `titleShort` only where the short text tells enough: it has no full name on hover. The same holds for an `icon`, whose name on hover is the `id`.
- A table orders by the text inside the element, and with none by the `id`.

## Options found at the service

For one or several of many people, teams or projects, too many to bring with the form:

```js
new Form({ id: "task", fields: [
	{ name: "lead", kind: "person", label: "Lead", isRemote: true, value: "ada", options: [{ id: "ada", name: "Ada Hall" }] },
	{ name: "teams", kind: "several", label: "Teams", isRemote: true, collection: "groups" }
] }, {
	send,
	find: ({ collection }, findText, { from }) => transport.ask("find", { collection, text: findText, from }).then(({ arguments: found }) => found),
	findChosen: ({ collection }, chosenIds) => transport.ask("find", { collection, ids: chosenIds }).then(({ arguments: found }) => found.rows)
});
```

- `find(fieldData, findText)` gives a promise of the options, or of `{ rows, hasMore }`. The service decides what fits, and all it gives is shown in its order.
- It is asked from three letters on, once the typing rests. With `isPaged` it is asked from the start, see below. An answer to words that have changed since, or to a field that was left, is dropped.
- `options` names what is chosen already, so the person reads a name. A chosen `id` with no name among them is shown as the `id`, and is kept. With `findChosen` it gets its name, see below.
- The value of `several` is in the order the options were taken.
- A failure stands under the input by its message, with a button that asks again.
- An option found here brings no `fields` of its own.
- The words are those of `search-none` with the classes `few`, `busy` and `more`.

### One of a list that the service gives in pages

For contacts, products or projects, where a person may look through the list and not only search it:

```js
{ name: "project", kind: "record", collection: "projects", label: "Project", isRemote: true, isPaged: true, value: "p7", required: true }
```

- The list opens with the first page, and typing narrows it from the first letter on.
- `find` answers `{ rows, hasMore }`. With `hasMore` a button "More" stands under the list. A press asks again with the same words, and `from` is how many rows were read. The next page comes below, and the arrow keys go on at its first row.
- A row that comes twice is shown once. A failure keeps the rows that were read, and its button asks for that page again.
- `several` takes from the pages too, and the list stays where it is.

### The name of a chosen one

- A form often starts with an `id` alone. `findChosen(fieldData, chosenIds)` gives a promise of the options of those, and each gets its name. It is asked once for a field, and never for an `id` that `options` names.
- **An `id` that the answer leaves out is refused.** The field says at once that it is not there any more, and the form is not sent with it. The `id` stays in sight until the person chooses another one or clears the field. The word is that of `form-error.gone`.
- A failure is no refusal. Its message stands under the input with a button that asks again, and the `id` stays the value.
- Where many rows of a list each hold such a field, send the names as `options`: each field asks for itself.

## Options in a table

```js
{ name: "rigs", kind: "several", label: "Rigs",
	columns: [{ name: "rig", label: "Rig" }, { name: "since", label: "Since", kind: "day" }, { name: "load", label: "Load", kind: "number", unit: "kg" }],
	options: [
		{ id: "a", cells: ["Ada", "2026-03-01", 12] },
		{ id: "b", name: "Old rig", cells: { rig: "Old rig", since: "2025-01-09", load: 7 }, refusal: "In repair" }
	] }
```

- A column is as that of a `table` block: a text, or `{ name, label, kind, hidden }` with what its kind takes. A record of `cells` finds a column by its `name`.
- A cell is written by the kind of its column, as a view writes a value. A block and a table of `rows` are not drawn in a cell.
- An option is `{ id, name, cells, refusal, hint, fields }`. The `name` is no cell: it is the accessible name of the input of the row, and with none that is the text of the first cell shown. An option with no `cells` is a row with its name in the first column.
- `choice` has a radio first in each row, and one that is not `required` has a first row "None". `several` has a box first in each row, and one in the head for all, the class `option-all`. It takes no row that cannot be chosen.
- A press anywhere on a row takes it. A press on a link or a button in a cell does that alone.
- The `hint`, or the `refusal` in its place, stands below the first cell.
- A long table scrolls inside its own place, under its head. Under 480 pixels each row is a card with the input at its start, as in a table block. This needs the `plane` container of `mlt261`.

## A block among the fields

A field of the kind `block` shows what is no field, such as a table to look at, a warning or a text. It has a `name`, and may have `label` and `when`.

- `blocks(fieldData)` of the application gives what it shows: an element or a list of elements, or a promise of it. The forms draw no block of their own: give `blockNode`, see [blocks.md](blocks.md). A form with a `block` field and no `blocks` is an error.
- With `block`, it is asked for as the form is built. With `address` in its place, `blocks` is called once, when the field first comes into view. A field that `when` hides is not in view.
- It stands in a `form-row` with `data-kind="block"`: its label, then a `form-block`. It has no hint, unit or error. While a promise is open the `form-row` has `aria-busy="true"`.
- A promise that fails, or a `blocks` that throws, leaves the `detail` or the `message` of the error and a button `button-retry` that asks again. The rest of the form works and can be sent.
- It is no value. It is not sent, checked or marked, and no `when` can name it. A refusal that names it is shown in the message of the form.
- Its buttons and inputs are its own: typing there does not touch the form, the Enter key in an input does not send it, and the focus of the form never lands there. A button of it needs `type="button"`, else it sends the form.

## A control of your own

`FIELD_KINDS` holds the kinds of the library by their names, so a kind of your own can call one of them.

A kind of field is known by its name. `addFieldKinds({ host: createHost })` adds one for every form, and takes the place of one with that name. `addFieldKinds({ stars: { create: createStars, icon: "info" } })` also gives the kind a picture before the label of each of its fields. A later declaration without a picture takes it away. For one form alone, `controls: { byName: { host: createHost }, byKind: { choice: createChoice } }` replaces the control of one field, or of a whole kind. A name goes before a kind, and both before what was added. The function gets the field, and as its second argument the tools of the form: `controls`, `records`, `find`, `findChosen` and `blocks`, as they were given to it. It returns a control:

| Part | Does |
|---|---|
| `node` | The element. An `input`, `select` or `textarea`, or an element that holds several |
| `read()` | Gives the value. `undefined` is no value of the form |
| `write(value)` | Shows a value, or nothing for `null` |
| `fault()` | Optional. Gives the word of a fault, a class of `form-error`, or an empty text |
| The event `control-fault` | Optional. A control that learns of a fault later raises it on its `node`, with `bubbles: true`. The form then reads `fault()` again |
| `refuse(record)` | Optional. Shows the texts of the fields inside, and gives back those it cannot show, each as `name: text` |

A control that is no native field raises a bubbling `input` event when its value changes.

```js
addFieldKinds({
	stars(fieldData) {
		const starNode = el("input", { type: "range", min: 1, max: 5 });
		return { node: starNode, read: () => starNode.valueAsNumber, write(newValue) { starNode.value = newValue ?? 1; } };
	}
});
```
