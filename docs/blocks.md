# Blocks

A block draws a piece of an answer from data. A service answers with a list of blocks, or an application makes them. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

## Use

```js
import { blockNode } from "./mlt261-blocks/index.js";

const blockTools = {
	itemNode: (menuItem, itemPath) => buttonOf(menuItem.name, itemPath),
	menuNode: (rowPath, tableRow) => menuButtonOf(rowPath, tableRow.menu),
	formNode: (blockData, blockPath) => formOf(blockData).node
};
document.querySelector("screen-body").append(...resultBlocks.map((blockData, blockIndex) => blockNode(blockData, blockIndex, blockTools)).filter(Boolean));
```

The page links `mlt261/mlt.css` and `mlt261-blocks/mlt-blocks.css`. Colours come from the look of the application.

| Call | Gives |
|---|---|
| `blockNode(blockData, blockPath, blockTools)` | One `view-block` element, with the kind in `data-kind` and the `id` in `data-id`. It carries `mltUpdate(blockData)`, which updates the same instance and keeps its listeners |
| `updateBlock(drawnBlock, blockData, blockPath, blockTools)` | Nothing. The block that stands shows newer data. A `chart` with `sources`, `day-bars`, `gauges`, `figures`, `day-strip`, `heat-calendar`, `parts`, `ranked`, `state-bands` and `states` change in place, and any other content is built again. A block whose buttons were drawn in another language than the page has now is built again too |
| `drawnBlock.mltUpdate(blockData)` | The same as `updateBlock` with the path and tools the block was built with |
| `markdownNodes(markdownText)` | The elements a text of Markdown gives, for a place that is no block |
| `BLOCK_KINDS` | The function of each kind, by its name |
| `readAskedChart(addressText)` | `{ chart, askedFor }` of the address of a chart, or `null`, see "A chart in a view of its own" in [charts.md](charts.md) |
| `addChartForms({ <id>: { draw, isTrend, isStacked, fits } })` | Nothing. A chart can be drawn so, see [charts.md](charts.md) |
| `addBlockKinds({ <kind>: draw })` | Nothing. The kind is drawn so in every answer, and takes the place of one with that name |
| `readerDocument(blocks, options)` | A whole reader document from one block or a list: `{ node, html, text }`, see [documents.md](documents.md) |

## Zoom

`blockData.zoom` sets the presentation context of a block and its contents: `window`, `document`, `row`, `column`, `cell`, `compact`, `wide` or `screen`. A root without one is `window`. `zoomOf(node)` reads the nearest set zoom, so a nested block inherits it until it sets its own.

## Containers

A `Container` is a place of a component that accepts another component. `container.setContent(component)` replaces what it holds; `null` clears it. A component names its containers in its own API. A table block's `cell(rowIndex, columnIndex)` gives the `Container` of one content cell, and a table inserted in a cell gives containers for its own cells. A `columns` block's `column(index)` gives the `Container` of one child block. A `tabs` block's `page(index)` gives the `Container` of one rendered tab page. A `select` block's `option(index)` gives the `Container` of one option block. A `card` block's `page(index)` gives the `Container` of one rendered page. A `list` block's `item(index)` gives the `Container` of one rendered item. A `record` block's `field(name)` gives the `Container` of one field value.

## Reader and print

With `blockTools.isReader`, a block draws its content but omits its command bar and help control. A form block becomes a record of its fields and their values, with no form control. A menu block is omitted entirely. A tabs block shows the blocks of all its pages in a columns block, with no tab controls. A select block shows the blocks of all its options in a columns block, with no details controls. ItemsNode controls and table row menus are omitted in reader mode, and a link block with `hasCopy` keeps its link but not its copy button. A fold is open, a calendar, chart and comparison keep only their content, and a table of commands keeps the name of each act as plain text. Every listener and bus binding is gone, because the reader node is a clone. Print also hides buttons and the view and form command bars. `readerDocument` gives this presentation with its HTML source and a plain text log, see [documents.md](documents.md).

## Ae3 layout returns

A return with `layout` instead of `kind` is drawn by its MLT block: `data-view` and `view` by a `record`, `data-table` and `data-list` by a `table`, `data-form` and `form` by a `form`, `select-view` by a `select`, and `message` by a `message`. `attributes.title` is its title, a column's `id` is its field name, and a field's `title` and `variant` or `type` stand as its label and kind. `titleShort` is its short label or, on an option, its short name. `string` is MLT's line-of-text field kind; `text` is its text-area block kind. A data-form option's `value` and `title` stand as its `id` and `name`. A select-view option's `title` is its name, and its layout is its block. A view's `fields.field` is its field list; without `values`, its top-level properties are its values. A form's `fields.field` is its field list and an untyped form field is `string`; its `fields.submit` or a data-form `submit` becomes an MLT command with its title and icon. A `formatted` value uses its variant's MLT value kind where one exists, such as `boolean`, `icon` or `link`; a link value may nest formatted icons and text. A `formatted` `sequence` is a fragment of its element's items, with nested formatted values. A field with `variant: "document-url"` resolves its `field` and `prefix` (or `href`/`url`) to a link. The same works on a `formatted` value. A table column named `.` reads the whole row. A `formatted` value with `xml-source-code` uses the `code` kind. A field value with `variant: "view"` draws its nested `fields.field` as a record. A field value with `variant: "list"` and `columns` draws as a table. A field value with `variant: "rows"` and field declarations draws as a table. A `formatted` `view` value draws its fields as a record. A `formatted` `rows` or `list` value with fields or columns draws as a table. An ae3 layout `prefix` and `suffix` are drawn before and after its main block through a list.

## The declaration

Every block has a `kind`, and may have a `title`, an `id`, a `help` and `commands`. The `id` names the block, so an application can draw that one its own way. `commands` is a bar of buttons below the block, a list of items as in a `menu`. `help` is a text or a block. A button beside the title opens it in a panel, so the view stays short for who knows it. What a person must read to go on stands in the block itself.

| Kind | Fields | Shows |
|---|---|---|
| `text` | `text`, `level` | A text with its line ends. `level` is one of the [levels](controls.md#levels) |
| `message` | `text`, `level`, `icon`, `reason`, `code`, `detail`, `isFolded` | The same, and it has the role `status`, so a screen reader says it by itself. `reason` is the short name of what happened, and `code` the one to look up. `detail` is a text or a block. It is folded with `isFolded`, and a long text by itself unless `isFolded` is `false` |
| `markdown` | `text`, `hasContents`, `findLabel` | A formatted text, see below |
| `record` | `fields`, `values` | Names and values side by side. A field is a pair of name and value, or a declaration, see below |
| `table` | `rows`, `columns`, `hasNumbers` | A column is a name or a declaration, which may have an `icon` and a `group`, the common head of columns side by side. A row is a list of values, or `{ cells, menu }`. `cells` is a list, or a record by the names of the columns. With the kind `command` a cell is an item as in a menu, or nothing. `hasNumbers` counts the rows |
| `menu` | `items`, each with a `name`, and `isMore`, or a subject | A row of buttons. Those with `isMore` stand under "More". For a subject see below |
| `form` | `name`, `isFolded` and what the application reads | A form that folds. With no `name` it does not |
| `select` | `options` of `name`, `icon`, `block`, `isOpen` | Several offers, of which a person opens one. A browser older than 2024 may leave two open |
| `tabs` | `pages` of `name`, `icon`, `isOpen`, and `block`, or `address` with `values` | Pages behind tabs, one shown. A page with an `address` is read when it is first opened, and again after a failure |
| `columns` | `blocks`, `columnCount` | Blocks side by side, two in a row or `columnCount`, and fewer where the place is narrow |
| `link` | `address`, `name`, `icon`, `hint`, `hasCopy` | A link. In a wide layout it has a small copy button; `hasCopy: false` hides it, and `hasCopy: true` also shows the address with its copy button. In `compact`, `cell` or `column` zoom the button is hidden |
| `video` | `address`, `name`, `poster` | A film, played in its place, see below |
| `value` | `value`, `field` | One value alone, written as its `field` declares |
| `list` | `items`, `isNumbered`, `maxShown` | A list, plain or numbered. An item is a value or a block. What is over `maxShown` folds under its number, and with no `maxShown` nothing folds. Newer data leaves an open rest open |
| `changes` | `items` of `name`, `change`, `lines`, and `maxShown` | What changed. `change` is `added`, `changed` or `removed` and gives a sign with its word, any other gives none. The removed stand first and struck through, then the changed, the added and those with no sign. `lines` are texts or elements, small below the name. What is over `maxShown` folds under its number, but never one that is removed |
| `card` | `item`, `menu`, `fields`, `values`, `pages` | One person or thing whole: a head, a row of buttons, facts and tabs, see below |
| `day-bars` | `rows`, `groupings`, `measure`, `label` | Amounts by day as a chart, stacked by what a person chooses, see below |
| `compare` | `before`, `after`, `beforeName`, `afterName`, `around` | Two texts line beside line, see below |
| `line` | `points`, `measure`, `of`, `label` | One measure over time as a small line, see below |
| `settings` | `items` | Settings with their source and the way back, see below |
| `calendar` | `label`, `zone`, `view`, `day`, and `entries`, or `address` with `values` | Things at a time, such as schedules and routines, see below |
| `steps` | `items` of `name`, `state`, `hint`, `moment`, `reason`, `parts` | Steps in their order, as `stepNode` draws them, see "Steps" in [controls.md](controls.md). `state` is `done`, `now`, `failed` or `skipped`, and any other is still to do |
| `figures` | `items` of `name`, `value`, `note`, `state`, `countedAt`, `isOld`, `problem`, `lastValues`, `compareWith`, `moreIs` | Single numbers, large, with their last time and their change, see below. A word, which is a value with letters and no digit, has the size of the line text, and so has a text of more than 12 letters |
| `gauges` | `items` of `name`, `value`, `limit`, `warnFrom`, `badFrom`, and `drawAs`, `measure` | Values of now against their limits, as arcs or bars, see [gauges.md](gauges.md) |
| `ranked` | `items` of `id`, `name`, `value`, `menu`, and `leftOut`, `measure`, `maxNamed` | The greatest few, each with a bar behind it, and the Rest, see [ranked.md](ranked.md) |
| `day-strip` | `items`, `from` and `until` | What was, runs and comes on one line of time, with now marked, see [strip.md](strip.md) |
| `heat-calendar` | `measure`, and `moments` with `values`, or `weekHours` | A cell for each day or hour in one scale of one colour, see [heat.md](heat.md) |
| `state-bands` | `moments`, `eachLasts`, and `items` of `id`, `name`, `changes`, `menu` | A band of time for each thing, with the states it had, see [states.md](states.md) |
| `states` | `items` of `id`, `name`, `state`, `note`, `menu`, and `maxShown` | A small tile for each host, service or check, the worst first, see [states.md](states.md) |
| `parts` | `parts` of `id`, `name`, `value`, `menu`, and `whole`, `leftOut`, `measure`, `maxNamed`, `palette` | What fills a whole, such as a disk, in one bar with its legend, see [parts.md](parts.md) |
| `chart` | `sources`, `measure`, and `moments` or `categories` | Figures of several sources over time or by category, see [charts.md](charts.md) |
| `chart` | `items` of `name`, `value`, `label` | One bar a name, from zero up, with its value beside it. It takes no value below zero |

- **A value is a text, a number, `{ time }`, a block of its own or an element.** An element is one the application made, and stands as it is. Give a new one for each drawing. A block stands as a value in a `record`, in a cell of a `table` and in the `detail` of a `message`, at any depth. `{ time }` is a moment in seconds since 1970. Numbers and moments are written as the language of the page writes them, and a moment in the time zone of the person.
- **A field is declared as a form declares it**: `name`, `label`, `kind`, `options`, `value`, `hidden`. One declaration serves a record, a table and a form. A `group` field draws a nested `record` by its own fields, and a `rows` field a `table`, at any depth. An ae3 layout field may use `title` for `label` and `variant` or `type` for `kind`; its title is kept.
- **A field may say more.** `titleShort` stands in place of the `label`, which is then a hint. `addressFrom` is the name of the field that holds an address, and the value is a link to it. A `record` reads that address from its `values`. It also takes a `hint`, a text or an element, shown below the value. A `span` with `data-i` in it, or in the `note` of a figure, shows its picture before its words. It takes an `icon` beside the name, `isMarked` for a field that matters most, and `isExtra` for one that stands folded under "All fields".
- A figure and a bar take a `kind` too.
- **A block is never markup.** Whatever a service sends is shown as text.
- A kind the library does not know shows its `text`, so an older application can still read a newer service.
- **`commands`, the `items` of a `menu` and the `menu` of a `card` may name a subject in place of a list**: `commands: { kind: "lamp", argument: "hall" }`. The buttons are then the ones of the application's own set that fit it, as `commandButtons` draws them, with their words, a refusal and a question. The data can name no command, so this suits what a service sends. See "The set of commands" in [commands.md](commands.md). `itemNode` is not asked.

```js
blockNode({ kind: "steps", title: "Deploy", items: [{ name: "Build", state: "done" }, { name: "Copy", state: "now", hint: "3 hosts" }, { name: "Check" }] }, "0", {});
```

How each kind of value is written is in [values.md](values.md).

## What the application gives

The library knows no command. The application makes what a person presses:

| Tool | Called for | Gets |
|---|---|---|
| `itemNode` | An item of a `menu`, of `commands`, or of the `menu` of a `card` or a setting | The item, and its path `<block>/<item>`, `<block>/commands/<item>` or `<block>/menu/<item>`. In `settings` it is `<block>/<setting>/<item>`. A cell of a `table` in a column of the kind `command` is such an item too, with the path `<block>/<row>/<cell>`. For buttons that a tool declares see "The buttons of a tool" in [commands.md](commands.md) |
| `menuNode` | A row of a `table`, or an entry of a `calendar`, that has a `menu` | The path `<block>/<row>`, and the row. For an entry it is `<block>/<id>`, and the entry |
| `formNode` | A `form` | The block, and its path |
| `readBlocks` | Optional. A page of `tabs` with an `address`, at its first opening | The address and the `values`. It gives a promise of the elements to show. The message of a failure is shown in their place. With no such tool the page has no tab |
| `pageCommand` | Optional, a name and no function. The command that `tabs` raise with `{ page }`, the path of the page a person opened, and follow from outside | |
| `chartCommand` | Optional, a name and no function. The command that a `chart` with `sources` raises with `{ chart, drawAs, isPartOfWhole }` when a person chooses another way to look, and follows from outside. `chart` is the path of the block | |
| `askCommand` | Optional, a name and no function. The command that a `chart` with `askFields` raises with `{ chart, askedFor }` at each change of its controls, and follows from outside. See "Controls" in [charts.md](charts.md) | |
| `markCommand` | Optional, a name and no function. The command that a `chart` with `sources` raises when a person opens a bar, a slice or a source, and a `heat-calendar` when a person opens a cell. See "Open what stands behind a mark" in [charts.md](charts.md) | |
| `openCommand` | Optional, a name and no function. The command that a `chart` with `isFixed` raises with `{ chart, askedFor }` when a person opens it. See "Controls" in [charts.md](charts.md) | |
| `entryCommand` | Optional, a name and no function. The command that a press on an entry of a `calendar` raises, with the `argument` of the entry, or its `id`. With none the entries are there to be read alone | |
| `readEntries` | Optional. A `calendar` with an `address`, for each span it shows | The address, and the `values` with `from` and `until`. It gives a promise of the entries. With no such tool the block is left out |
| `entriesCommand` | Optional, a name and no function. `plane.command(name, null, {})` with it makes each `calendar` ask again, as when the service says that something changed | |
| `partAddress` | Optional. A heading of a `markdown` with `hasContents` | The key of the heading. It gives the address that opens the text there |
| `filmHosts` | Optional, a list and no function. The hosts whose films a `video` plays, such as `["films.example"]` | |
| `drawings` | Optional. `{ byId, byKind }`: the application's own drawings, by the `id` of a block or by a kind | The block, its path and the tools. An `id` goes before a kind, and both before the library's own |

Each may give `null`, for an answer that is there to be read alone. The entry it stands for is then left out whole: the block, its field in a `record`, its offer in a `select`, its page and tab in `tabs`, the column of menus in a `table`. `blockNode` gives `null` for a `menu`, a `form`, a `select`, `tabs` or `columns` with nothing left in it.

A path names one place in the answer. A block inside another adds its place to the path of the outer one:

| Inside | Path of the inner block |
|---|---|
| A `record` | `<block>/<field>` |
| A `table` | `<block>/<row>/<cell>` |
| A `message` | `<block>/detail` |
| A `value` | `<block>/value` |
| A `list` | `<block>/<item>` |
| A `select` | `<block>/<option>` |
| `tabs` | `<block>/<page>` |
| A `help` | `<block>/help` |
| `columns` | `<block>/<block inside>` |
| A `card` | `<block>/facts/<field>` and `<block>/pages/<page>` |

## A card

```js
blockNode({
	kind: "card",
	item: { icon: "info", name: "Ada", lines: ["Keeper of the hall"], state: "ready" },
	menu: [{ name: "Write" }, { name: "Remove", isMore: true }],
	fields: [["Room", "12"]],
	pages: [{ name: "Lamps", block: { kind: "list", items: ["Hall", "Yard"] } }]
}, "0", blockTools);
```

- `item` takes what `itemNode` takes, see "An item" in [controls.md](controls.md). It is a head to read, and raises no command.
- `menu` is a list of items as in a `menu`, and stands under the head.
- `fields` and `values` are those of a `record`, and `pages` those of `tabs`.
- All but `item` may be left out, and take no place then.

## Settings

```js
blockNode({ kind: "settings", items: [
	{ name: "hours", label: "Hours of light", kind: "number", unit: "h", value: 8, default: 6, source: "This house", menu: [{ name: "Change" }, { name: "Reset", isReset: true }] },
	{ name: "key", label: "Key of the gate", kind: "secret", value: true }
] }, "0", blockTools);
```

- An item is the declaration of a field with its `value`, and may have a `source`, a `default`, a `hint` and a `menu`.
- A value that differs from its `default` is marked, and the default stands beside it. An item of the `menu` with `isReset` is offered only there.
- A `secret` is shown as set or not set, and has no default. Send `true` or `false`, never the secret.

## A calendar

```js
blockNode({
	kind: "calendar", label: "Routines", zone: "Europe/Riga", view: "month",
	entries: [{ id: "n4", kind: "night", moment: "2026-05-04T02:00:00+03:00", until: "2026-05-04T03:30:00+03:00", name: "Nightly copy", state: "failed", menu: [{ name: "Run again" }] }]
}, "0", { ...blockTools, entryCommand: "open-run" });
```

- It is the `ItemCalendar` of [controls.md](controls.md), "A calendar". There the fields of an entry are listed, and how the views, the keys and a phone work.
- `view` is `week` where nothing is said, or `day`, `month` or `list`. `day` is a day of the span to begin with, and today where nothing is said.
- **Give the `entries` where they are few and stand still.** For schedules that go on, give an `address`: the block then asks for each span that a person opens, and never for more.
- **An answer never says which command an entry raises.** The application does, with `entryCommand`.

## A line over time

```js
blockNode({ kind: "line", label: "Hours of light", measure: { kind: "number", unit: "h" }, points: [{ moment: "2026-05-04", value: 2 }, { moment: "2026-05-05", value: 4 }] }, "0", blockTools);
```

- It is small enough for a panel of a board: `panelNode(panelData, blockNode({ kind: "line", … }, "0", blockTools))`.
- A point has a `moment` and a `value`. `of` is the kind of the moments, `day` where nothing is said, or `moment`. The points may come in any order.
- The value and the time of the last point stand above it. While the pointer is on the line, or the arrow keys stand on it, they are those of the nearest point.
- The line goes from the least value to the greatest, and not from zero. It shows how a measure moves. To compare amounts, use `day-bars`.
- A `value` of `null` breaks the line there.
- A line of days points at the same day as the charts of the page do.
- A screen reader gets the same values as a table, which is not seen.

## A figure and its last time

```js
{ kind: "figures", items: [{ id: "failed", name: "Failed", value: 31, lastValues: [12, 19, null, 31], compareWith: { name: "Yesterday", value: 19 }, moreIs: "bad", menu: [{ name: "Open", command: "runs-open" }] }] }
```

| Field | What it does |
|---|---|
| `value` | The figure, written as its `kind` says. `null` is not known, and stands as a dash with its word |
| `countedAt` | The moment it was read. It stands under the figure |
| `isOld` | The figure is too old, which the service decides |
| `problem` | What went wrong when it was to be read. A `value` from before may stand with it |
| `lastValues` | Figures at even steps of time, the latest last, as a small line. `null` is a gap. With less than two known ones there is no line |
| `compareWith` | The same figure of the time before, `{ name, value }`. The change is said in percent, for the kind `percent` in points, and from nothing as it is. With a `name` the figure of that time stands there too |
| `moreIs` | `good` or `bad`: the change is then better or worse, by a word and by its colour. With none it is only more or less |
| `menu` | Commands of this figure |

- Not known, old and not read each have a word and a picture, and the number is paler. None of them looks like zero. The fields are those of a gauge, see [gauges.md](gauges.md).
- The small line goes from its least figure to its greatest, so it shows the course and not the size. The size stands in the number.
- `updateBlock` puts newer figures in the same place, and the focus stays on their commands. Other figures and other commands are drawn anew. Give a figure an `id` where its name may change.

## Bars by day

```js
blockNode({
	kind: "day-bars", label: "Hours of light", measure: { kind: "number", unit: "h" },
	groupings: [{ name: "room", label: "By room", options: [{ id: "hall", name: "Hall" }, { id: "yard", name: "Yard" }] }, { name: "keeper", label: "By keeper" }],
	rows: [{ day: "2026-05-04", room: "hall", keeper: "Ada", value: 3 }, { day: "2026-05-05", room: "yard", keeper: "Bo", value: 4 }]
}, "0", blockTools);
```

- A row is one amount: a `day`, a `value` from zero up, and a field for each grouping. Rows of one day and one thing are added up.
- `groupings` are the fields a person may stack by, each declared as a field. With two or more there is a switch. **Give the `options`**, so that each thing keeps its place and its colour when the numbers change.
- `measure` declares how an amount is written, and `label` names the bars for a screen reader.
- It is drawn as the `chart` of [charts.md](charts.md), over time and with a measure that adds up. So it has the ways to look, the table, the legend with its facts, a stretch of time and the state of an answer. Here the library adds the rows up, and for a `chart` the service sends the sums.
- Nine things have a colour. The first nine `options` take theirs by their place. With more things the rest stand together, and open into a list.
- `updateBlock` puts newer rows in the same place, and the grouping that a person chose stays.
- Of the names an application gives, only `chartCommand` works here.

## Two texts compared

The kind `compare` shows what a change does to a text, such as a plan beside what runs now.

```js
{ kind: "compare", title: "What the plan changes", beforeName: "Running now", afterName: "Planned", before: runningText, after: plannedText }
```

- Lines that are the same stand side by side with their numbers. A line that is gone or new has an empty place on the other side.
- In a line that changed a little the words that differ are marked. Where less than half of a line is the same, it counts as another line and has no marks.
- The head says how many lines go and how many are new, and stays in view. A line that became another counts in both. Its button leads to the next place where lines go, and after the last one to the first again.
- `around` lines that are the same stand about each change, 3 where it is left out. The others fold under a button that says how many they are.
- With no `before` every line is new, and with no `after` every line is gone. Two equal texts give one sentence that says so.
- A carriage return is shown as `␍`, because a line that differs by it alone would look the same.
- With more than 1000 changes between the first and the last one, all that lies between them counts as changed. So two texts with nothing in common do not hold up the page.
- In a plane under 700 pixels wide the two stand one under the other, and a line that is the same stands there once.

## A film

```js
blockNode({ kind: "video", name: "The hall", address: "https://films.example/hall.mp4", poster: "https://films.example/hall.jpg" }, "0", { ...blockTools, filmHosts: ["films.example"] });
```

- It plays an address whose host stands in `filmHosts`, with its port where it has one. An address by `http:` of another site is neither played nor a link. Another host, such as `sub.films.example`, needs an entry of its own.
- Nothing of the film is loaded before a person presses play. The `poster` is loaded at once.
- Any other address is a link with the `name`, and so is a film that the browser cannot play.
- The address is that of the film itself. The page of a site with films is shown by `frameNode`.
- A page with a security policy allows the host too, by `media-src`, and that of the poster by `img-src`.

## Markdown

Headings, paragraphs, lists one inside another, lists of tasks, quotes, code, tables and rules. Inside a line: bold, italic, struck out, code and links.

- With `hasContents` a text of two headings or more has a list of them, each a way to its place. The list stands beside the text where there is room, else above it.
- Each heading then has a key of its words: `The hall!` is `the-hall`, and a second one is `the-hall-1`. A link in the text such as `[the hall](#the-hall)` leads there. `showPart(node, key)` does it for the application, for instance after an address opened the text, and says whether there is such a heading. The text has to stand on the page by then.
- With the tool `partAddress(key)` those ways are links to the address it gives, so a person can copy one or open it in a tab. A plain press stays on the page.
- With `findLabel`, the name of the field for a screen reader, a find stands over the text. It marks each paragraph, item, cell, heading or code that has the words, and Enter and Shift+Enter step through them.
- Code has the button that copies it.
- A heading starts at the third level, because the block has its title at the second.
- **Only a full address becomes a link**: one of `https`, `mailto` or `tel`, or of `http` at the page's own origin. Of any other address the name is shown, with the address beside it as a hint. A picture is shown by its name and never loaded. Its name is a `span.picture-name` with the address in its `title`, so an application that may fetch the picture puts it there itself, with `pictureNode`.
- HTML in the text is shown as it was written.

## On a narrow plane

Under 480 pixels each row of a table stands as a small card, with every value beside the name of its column. A wider table scrolls in its own place. Both need the `plane` container of `mlt261`.

## A block of your own

```js
addBlockKinds({ quote: (blockData, blockPath, blockTools) => [el("blockquote", null, blockData.text)] });
```

The function gives the content of the block. The title and the commands come by themselves.
