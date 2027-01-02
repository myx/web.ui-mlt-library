# Values

How a value is written for a person, by the kind of its field. Back to [README.md](../README.md).

Audience: developers who build an application with MLT.

```js
import { valueNode } from "./mlt261/index.js";

valueNode(1250, { kind: "number", unit: "kg" });
valueNode("2026-05-04T09:30:00.000Z", { kind: "elapsed" });
```

`valueNode(value, fieldData)` gives a text or an element. Views, tables, single values and fields that nobody types are written by it. `fieldData` is the declaration of a field, see [fields.md](fields.md).

| Kind of the field | Value | Written as |
|---|---|---|
| `number` | A number | As the language of the page writes it, in short units to three significant digits and the `unit` of the field. A shorter text keeps its whole value in its hint. With `digits`, exactly that many decimal places |
| `day`, `clock` | `YYYY-MM-DD`, `HH:MM` | A date or a time alone, as the language of the page writes it. No time zone shifts it |
| `week` | A list of `{ day, from, to }` | Seven days, each with a bar from midnight to midnight and its hours |
| `flag` as `{ until }` | A moment | The box and the moment. Once it is over the box is empty |
| `secret` | Anything | "Set" or "Not set", by the stylesheet of the language. The value itself is never written |
| `month` | `YYYY-MM` | The name of the month and the year |
| `span` | `{ from, to }` | Both ends by the kind `of`, with a dash between. An end that is not there is left out |
| `money` | `{ amount, currency }` | The amount with its currency, as the language of the page writes it |
| `percent` | A number, 12.5 for 12.5% | With its sign, as the language of the page writes it |
| `string` with a `format` | A text | In its groups, see "A text in groups" in [fields.md](fields.md) |
| `moment` | `{ time }` or a number, in seconds since 1970, or a text in UTC | Date and time where the person is |
| `flag` | `true` or `false` | A box, checked or not, that cannot be changed. With `isOpen`, `null` is the words "Not answered" |
| `mail`, `phone` | A text | A link that writes to it or calls it. A `phone` with `isGrouped` stands in the groups of its country |
| `map` | A record of texts | The names with their values |
| `choice`, `record` | The `id` of an option | Its name, or the `id` where no option has it |
| `several`, `list` | A list. One value alone is a list of one. A text with `separator` is split by it | The names or values, with commas |
| `tags` | A list of short texts, or one | Each as a mark of its own, in a `value-tags` |
| `link` | An address, or `{ address, name, icon }` | A link, for `https`, `mailto`, `tel`, and `http` at the page's own origin |
| `code` | A text | Code, with the `language` of the field as `data-language` |
| `person`, `team` | An `id`, or `{ id, name }` | The name, in a `value-name` with `data-icon` `person` or `group`. The name is that of the option of the field, else the `name` of the value, else the text of the value |
| `icon` | The name of an icon | A `value-icon` with `data-icon`, and the name as its `title` and its accessible name. An option of the field gives its own `icon` and `name` |
| `image` | `{ address, text }`, or an address | An `img` with the `text` as `alt`, loaded late, with no referrer, never wider than its place. It stands in a button that [opens it large](controls.md#a-picture-that-opens-large). Only an `https:`, a `blob:` or a `data:image/` address that is not SVG is loaded. Any other is written as the `text`, or else as the address, and nothing is loaded |
| `bytes` | A number of bytes | In the unit that fits, a thousand to each step |
| `geo` | A country code of two letters | Its flag, with the code as its title. `??` where there is none |
| `geo-row` | A country code of two letters | The code, then its flag |
| `period` | A number of seconds | In the greatest unit that fits and the one after it |
| `elapsed` | A moment, as of `moment` | How long ago it was, or "in" how long it comes, as a `period` that counts on by itself. The moment stands in its hint |
| `state` | The name of a state | The mark of an item's state, with its words from the stylesheet of the language. That of a check has a picture too, see "An item" in [controls.md](controls.md) |
| `password` | A text | Six dots, whatever it is |
| `progress` | `{ done, total }`, or `{ done }` where the end is not known | A bar with its numbers |
| `line` | A list of `{ moment, value }` | A small line over time with its last known amount, see [A small line](#a-small-line) |
| `rows` | A list of records | In a block, a table by the `fields` of the field. `valueNode` draws none |

Any other kind is a plain text, and so is a value that is not what its kind takes. `flag`, `icon`, `state`, `code`, `person` and `team` draw their element for any value. `null` is written as nothing, but for a `secret` and an open `flag`: those say in words that there is none.

**Times and numbers follow the language of the page while they stand there**: a moment, a day, a month, a clock, an `elapsed`, a number, an amount, a share, a size, a period and the names of the days in a `week`. A name, a hint and any text made from the `textContent` of a value do not, so draw them again after a change of the language.

A number is given as a text node. A number written shorter than its whole value is a `span` whose `title` holds that whole value. A list with a number in it is a fragment. Put the answer in the page, or read its `textContent`. A copy made by `cloneNode` follows nothing.

| Call | Gives |
|---|---|
| `momentNode(moment)` | A moment in the time of the browser, with the original on hover |
| `momentDate(moment)` | The `Date` of a moment |
| `textNodes(text)` | The text, with each full timestamp in it as such a moment |
| `linkNode(address, ...content)` | See [controls.md](controls.md) |
| `optionId(option)`, `optionName(option)` | The ID and the name of an option, which is a text or a record. Of a name that is an element, the text inside it, and with none the ID |

## A small line

The kind `line` shows how an amount went, in a cell of a table or beside a name.

```js
new RecordTable(hostNode, { label: "Members", columns: [
	{ name: "who", label: "Who" },
	{ name: "used", kind: "line", label: "Tokens by day", measure: { kind: "number" }, canSort: true }
] }).show([{ id: "ada", cells: { who: "Ada", used: [{ moment: "2026-05-04", value: 1200 }, { moment: "2026-05-05", value: 900 }] } }]);
```

| Field | Meaning |
|---|---|
| `of` | The kind of each `moment`: `day`, or `moment` for a date with a time. `day` where it is left out |
| `measure` | The declaration by which the amounts are written, such as `{ kind: "number", unit: "h" }` |

- The points may come in any order. One whose `moment` is no date is left out.
- A `value` of `null` is not known, and leaves a gap. With no known value nothing is written.
- **Each line has its own height**, from its least amount to its greatest. So two rows are compared by their numbers, and not by the height of their lines.
- The hint and the name for a screen reader give the first and the last day, the least and the greatest amount.
- A `RecordTable` puts its rows in order by the last known amount.
- The [block `line`](blocks.md) takes the same points. It is larger, and gives the amount of each day.
