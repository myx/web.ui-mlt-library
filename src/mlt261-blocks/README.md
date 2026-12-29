# mlt261-blocks

Draws the result of an operation from a declaration that a service gives: a list of blocks, each of one kind. Plain ES modules and one stylesheet, with no build step. It stands beside `mlt261` in one folder and uses its elements.

Audience: developers of a web application whose service answers with blocks.

## Use

```js
import { blockNode } from "./mlt261-blocks/index.js";

const blockTools = {
	itemNode: (menuItem, itemPath) => buttonOf(menuItem.name, itemPath),
	menuNode: (rowPath, tableRow) => menuButtonOf(rowPath, tableRow.menu),
	formNode: (blockData, blockPath) => formOf(blockData).node
};
document.querySelector("screen-body").append(...resultBlocks.map((blockData, blockIndex) => blockNode(blockData, blockIndex, blockTools)));
```

The page links `mlt261/mlt.css` and `mlt261-blocks/mlt-blocks.css`. Colours come from the look of the application.

| Call | Gives |
|---|---|
| `blockNode(blockData, blockPath, blockTools)` | One `view-block` element, with the kind in `data-kind` and the `id` in `data-id` |
| `markdownNodes(markdownText)` | The elements a text of Markdown gives, for a place that is no block |
| `BLOCK_KINDS` | The function of each kind, by its name |
| `addBlockKinds({ <kind>: draw })` | Nothing. The kind is drawn so in every answer, and takes the place of one with that name |

## The declaration

Every block has a `kind`, and may have a `title`, an `id` and `commands`. The `id` names the block, so an application can draw that one its own way. `commands` is a bar of buttons below the block, a list of items as in a `menu`.

| Kind | Fields | Shows |
|---|---|---|
| `text` | `text`, `level` | A text with its line ends. `level` is `error` or `warn` |
| `message` | `text`, `level`, `icon`, `reason`, `code`, `detail`, `isFolded` | The same, and a screen reader says it at once. `reason` is the short name of what happened, and `code` the one to look up. `detail` is a text or a block. It is folded with `isFolded`, and a long text by itself unless `isFolded` is `false` |
| `markdown` | `text` | A formatted text, see below |
| `record` | `fields`, `values` | Names and values side by side. A field is a pair of name and value, or a declaration, see below |
| `table` | `rows`, `columns` | A column is a name or a declaration. A row is a list of values, or `{ cells, menu }`. `cells` is a list, or a record by the names of the columns |
| `menu` | `items`, each with a `name`, and `isMore` | A row of buttons. Those with `isMore` stand under "More" |
| `form` | `name`, `isFolded` and what the application reads | A form that folds. With no `name` it does not |
| `select` | `options` of `name`, `block`, `isOpen` | Several offers, of which a person opens one. A browser older than 2024 may leave two open |
| `tabs` | `pages` of `name`, `icon`, `isOpen`, and `block`, or `address` with `values` | Pages behind tabs, one shown. A page with an `address` is read when it is first opened, and again after a failure |
| `columns` | `blocks`, `columnCount` | Blocks side by side, two in a row or `columnCount`, and fewer where the place is narrow |
| `link` | `address`, `name`, `icon`, `hint`, `hasCopy` | A link. With `hasCopy` the address is shown, with the button that copies it |
| `value` | `value`, `field` | One value alone, written as its `field` declares |
| `list` | `items`, `isNumbered` | A list, plain or numbered. An item is a value or a block |
| `steps` | `items` of `name`, `state`, `hint`, `moment` | Steps in their order. `state` is `done`, `now` or `failed`, and any other is still to do |
| `figures` | `items` of `name`, `value`, `note`, `state` | Single numbers, large |
| `chart` | `items` of `name`, `value`, `label` | One bar a name, from zero up, with its value beside it. It takes no value below zero |

- **A value is a text, a number, `{ time }` or a block of its own.** A block stands as a value in a `record`, in a cell of a `table` and in the `detail` of a `message`, at any depth. `{ time }` is a moment in seconds since 1970. Numbers and moments are written as the language of the page writes them, and a moment in the time zone of the person.
- **A field is declared as a form declares it**: `name`, `label`, `kind`, `options`, `value`, `hidden`. One declaration serves a record, a table and a form.
- **A field may say more.** `shortLabel` stands in place of the `label`, which is then a hint. `addressFrom` is the name of the field that holds an address, and the value is a link to it. A `record` also takes a `hint`, shown below the value, an `icon` beside the name, `isMarked` for a field that matters most, and `isExtra` for one that stands folded under "All fields".
- A figure and a bar take a `kind` too.
- **A block is never markup.** Whatever a service sends is shown as text.
- A kind the library does not know shows its `text`, so an older application can still read a newer service.

## How a value is written

| Kind of the field | Value | Written as |
|---|---|---|
| `number` | A number | As the language of the page writes it, with the `digits` and the `unit` of the field |
| `day`, `clock` | `YYYY-MM-DD`, `HH:MM` | A date or a time alone, as the language of the page writes it. No time zone shifts it |
| `moment` | `{ time }` or a number, in seconds since 1970, or a text in UTC | Date and time where the person is |
| `flag` | `true` or `false` | A box, checked or not, that cannot be changed. With `isOpen`, `null` is the words "Not answered" |
| `mail`, `phone` | A text | A link that writes to it or calls it |
| `map` | A record of texts | The names with their values |
| `choice`, `record` | The `id` of an option | Its name, or the `id` where no option has it |
| `several`, `list` | A list | The names or values, with commas |
| `link` | An address, or `{ address, name, icon }` | A link, for `https`, `mailto` and `tel` alone |
| `code` | A text | Code, with the `language` of the field as `data-language` |
| `person`, `team` | An `id`, or `{ id, name }` | The name, in a `value-name` with `data-icon` `person` or `group`. The name is that of the option of the field, else the `name` of the value, else the text of the value |
| `icon` | The name of an icon | A `value-icon` with `data-icon`, and the name as its `title` and its accessible name. An option of the field gives its own `icon` and `name` |
| `image` | `{ address, text }`, or an address | An `img` with the `text` as `alt`, loaded late, with no referrer, never wider than its place. Only an `https:`, a `blob:` or a `data:image/` address that is not SVG is loaded. Any other is written as the `text`, or else as the address, and nothing is loaded |
| `bytes` | A number of bytes | In the unit that fits, a thousand to each step |
| `period` | A number of seconds | In the greatest unit that fits and the one after it |
| `elapsed` | A moment, as of `moment` | How long ago it was, or "in" how long it comes, as a `period` that counts on by itself. The moment stands in its hint |
| `state` | The name of a state | The mark of an item's state, with its words from the stylesheet of the language |
| `password` | A text | Six dots, whatever it is |
| `rows` | A list of records | A table, by the `fields` of the field |

Any other kind is a plain text, and so is a value that is not what its kind takes. `null` is written as nothing, but for an open `flag`.

## What the application gives

The library knows no command. The application makes what a person presses:

| Tool | Called for | Gets |
|---|---|---|
| `itemNode` | An item of a `menu` or of `commands` | The item, and its path `<block>/<item>` or `<block>/commands/<item>` |
| `menuNode` | A row of a `table` that has a `menu` | The path `<block>/<row>`, and the row |
| `formNode` | A `form` | The block, and its path |
| `readBlocks` | Optional. A page of `tabs` with an `address`, at its first opening | The address and the `values`. It gives a promise of the elements to show. The message of a failure is shown in their place. With no such tool the page has no tab |
| `drawings` | Optional. `{ byId, byKind }`: the application's own drawings, by the `id` of a block or by a kind | The block, its path and the tools. An `id` goes before a kind, and both before the library's own |

Each may give `null`, for an answer that is there to be read alone. The entry it stands for is then left out whole: the block, its field in a `record`, its offer in a `select`, its page and tab in `tabs`, the column of menus in a `table`. `blockNode` gives `null` for a block with nothing left in it.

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
| `columns` | `<block>/<block inside>` |

## Markdown

Headings, paragraphs, lists one inside another, lists of tasks, quotes, code, tables and rules. Inside a line: bold, italic, struck out, code and links.

- A heading starts at the third level, because the block has its title at the second.
- **Only a full address of `https`, `mailto` or `tel` becomes a link.** Of any other address the name is shown, with the address beside it as a hint. A picture is shown by its name and never loaded. Its name is a `span.picture-name` with the address in its `title`, so an application that may fetch the picture puts it there itself.
- HTML in the text is shown as it was written.

## On a narrow plane

Under 480 pixels each row of a table stands as a small card, with every value beside the name of its column. A wider table scrolls in its own place. Both need the `plane` container of `mlt261`.
