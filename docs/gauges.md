# Gauges

Values of now against their limits: load, memory, disks, a budget. Back to [README.md](../README.md).

Audience: developers who send such values from a service, or who draw them.

```js
blockNode({
	kind: "gauges", title: "Machine", measure: { kind: "bytes" },
	items: [
		{ id: "memory", name: "Memory", value: 21e9, limit: 32e9, warnFrom: 26e9, badFrom: 30e9 },
		{ id: "load", name: "Load", value: 14, limit: 8, limitName: "8 processors", measure: { kind: "number" }, warnFrom: 8, badFrom: 16 }
	]
}, "0", {});
```

## The block

| Field | What it does |
|---|---|
| `items` | The gauges, see below |
| `drawAs` | `arcs` for a few that matter most, or `bars` for a list, all of one length. With nothing said, one gauge is an arc and several are bars |
| `measure` | The kind and the unit of the values, as in [values.md](values.md). A gauge may have its own `measure`, which goes first. With none the values are plain numbers |

## One gauge

| Field | What it does |
|---|---|
| `id`, `name` | Which one it is, and what it is called: a text, or an element or a list of them, whose words may come from a stylesheet. Then the meter is named by what is drawn, and an error names the `id` |
| `value` | The value of now. `null` is not known |
| `limit` | The greatest value there is room for, in the unit of the value. It is above zero |
| `limitName` | The words of the limit, such as "8 processors", as a text or as elements. They stand in place of the figure. A screen reader gets a text with the value, and elements as the description of the meter |
| `warnFrom`, `badFrom` | Where the two levels begin, in the unit of the value. Each may be missing |
| `badEnd` | `high`, where nothing is said, or `low`, for free space or a battery. With `low` a level begins at its value and holds below it |
| `reachedAt` | When the limit is reached at the pace of the last days, as the service works it out: a moment, or a day such as `2026-05-31`. `null` says that it is not reached. With nothing sent nothing is said |
| `isOld`, `countedAt` | The value is too old, which the service decides, and the moment it was counted |
| `problem` | What went wrong when it was to be counted |
| `menu` | Commands, as in the `menu` of a setting. Their path is `<block>/<gauge>/<item>` |

- The value always stands in words, with its limit and its share in percent. A percent of 100 stands once.
- **A value past its limit keeps its true share.** The gauge is then full, and says 175 percent.
- The level is worked out from `warnFrom` and `badFrom`. It has a picture and a word beside its colour. With neither there is no level and no mark.
- A level that begins at the limit or past it has no place on the scale. The next one that is not reached is said in words, on one line.
- Not known is hatched and has no figure. An old value is pale and says when it was counted. One that could not be read says so, with its `problem`. None of them looks like zero.
- **The forecast is a sentence under the value**: "At this pace the limit is reached on May 31, 2026". With `badEnd: "low"` the value runs out instead. It is left out where the value is not known or is at its end already, and where the moment has passed.
- A value with no limit is no gauge. Its place says so, and the other gauges stay. Show it in the block `figures`.
- For a screen reader each is a meter, with its value, limit and share in words.

## Newer values

`updateBlock(drawnBlock, blockData, blockPath, blockTools)` moves the same gauges to their new values, and the focus stays on their commands. Other gauges, other commands, another form or another title are drawn anew.
