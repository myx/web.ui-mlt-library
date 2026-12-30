# A ranked list

The greatest few of a kind, each with its figure and a bar behind it, and the Rest. Back to [README.md](../README.md).

Audience: developers who send such figures from a service, or who draw them.

```js
blockNode({
	kind: "ranked", title: "Largest folders", measure: { kind: "bytes" }, maxNamed: 5,
	items: [
		{ id: "f1", name: "Backups", value: 120e9, menu: [{ name: "Open", icon: "open" }] },
		{ id: "f2", name: "Projects", value: 86e9 }
	],
	leftOut: { count: 40, value: 12e9 }
}, "0", {});
```

| Field | What it does |
|---|---|
| `items` | The rows, in any order: `id`, `name`, `value` from zero up or `null` where it is not known, and `menu` with commands. With no `name` the `id` is shown |
| `maxNamed` | How many have a row of their own, 9 where nothing is said |
| `leftOut` | Those that the service did not send, `{ count, value }` |
| `measure` | The kind and the unit of the values, as in [values.md](values.md). With `addsUp: "never"`, as for an average, the Rest has no figure of its own unless the service sends all of it in `leftOut` |

- The greatest stands first. The Rest stands last, by the rules of a chart: those past `maxNamed`, and those too small to be seen beside the greatest. It opens into its members.
- A bar is measured against the greatest figure there, that of the Rest included.
- One that is not known stands below, with a dash and no bar.
- The path of a command is `<block>/<row>/<item>`. A press anywhere on the row runs the first one.
- `updateBlock` moves a row to its new place. The focus stays, and so does what is open.
