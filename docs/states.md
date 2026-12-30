# A grid of states

One small tile for each host, service, session or check, with its state. Back to [README.md](../README.md).

Audience: developers who send such states from a service, or who draw them.

```js
blockNode({
	kind: "states", title: "Hosts",
	items: [
		{ id: "h1", name: "Host one", state: "check-failed", note: "No answer since noon", menu: [{ name: "Open", icon: "open" }] },
		{ id: "h2", name: "Host two", state: "check-well" }
	]
}, "0", {});
```

| Field | What it does |
|---|---|
| `items` | The tiles, see below, in any order |
| `maxShown` | How many of one state have a tile each, 12 where nothing is said. More of them fold into one tile with their number, which opens into them |

| Of a tile | Meaning |
|---|---|
| `id`, `name` | Which one it is, an `id` of its own, and what it is called. With no `name` the `id` is shown |
| `state` | Its state, by the names that states have everywhere, such as `running` or `check-failed`, see [controls.md](controls.md). With none it is `check-unknown` |
| `note` | A short text under it |
| `menu` | Commands, as in the `menu` of a setting. Their path is `<block>/<tile>/<item>`. A press anywhere on the tile runs the first one |

- **The worst stands first**: `failed`, `check-failed`, `suspended`, `check-warning`, `waiting`, `queued`, `check-unknown`, then a state of the application, then `running`, `done` and `check-well`. Within one state the tiles stand as they were given.
- Above them is a count for each state there is.
- A state is said by its word beside its colour. That of a check has a picture too.
- `updateBlock` moves a tile to its new place. The focus stays, and so does what is open.
