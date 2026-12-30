# Parts of a whole

What fills a disk, the memory or a budget: its parts, the rest and what is free, in one bar. Back to [README.md](../README.md).

Audience: developers who send such figures from a service, or who draw them.

```js
blockNode({
	kind: "parts", title: "Disk", measure: { kind: "bytes" }, whole: 460e9,
	parts: [
		{ id: "backups", name: "Backups", value: 120e9, menu: [{ name: "Open", icon: "open" }] },
		{ id: "system", name: "System", value: 41e9 }
	],
	leftOut: { count: 12, value: 6e9 }
}, "0", {});
```

## The block

| Field | What it does |
|---|---|
| `parts` | The parts, see below, in any order |
| `whole` | How much there is room for, above zero. With none the sum of the parts is the whole, and nothing is free |
| `leftOut` | The parts that the service did not send, `{ count, value }`: how many, and their sum |
| `measure` | The kind and the unit of the values, as in [values.md](values.md). With none they are plain numbers |
| `maxNamed` | How many parts have a name and a colour, 9 at most |
| `palette` | As of a chart, see [charts.md](charts.md) |

| Of a part | Meaning |
|---|---|
| `id`, `name` | Which one it is, and what it is called. With no `name` the `id` is shown |
| `value` | How much it takes, from zero up. `null` is not known |
| `state` | For the palette `states` |
| `menu` | Commands, as in the `menu` of a setting. Their path is `<block>/<part>/<item>`. A press on the part in the bar runs the first one |

- The greatest part stands first. Small ones and those past `maxNamed` stand together as the Rest, by the rules of a chart. The Rest opens into its parts.
- What is free stands last, in a pale colour, and is worked out from the whole.
- A part has the colour that its `id` has in the charts of the page.
- **Parts that take more than the whole keep their true figures.** The bar then shows them all, with a mark where the whole ends.
- A part that is not known has a dash and no share. What is left of the whole is hatched then, as nobody can say that it is free.
- For a screen reader the legend is a list with the name, figure and share of each part, and the bar is left out.
- Figures that do not fit show their error in the place of the block, and other blocks stay.

## Newer figures

`updateBlock(drawnBlock, blockData, blockPath, blockTools)` moves the parts to their new sizes, and the focus stays on their commands. Where their order or their commands change, they are drawn anew.
