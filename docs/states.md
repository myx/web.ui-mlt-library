# States: a grid of now, and bands over time

One small tile for each host, service, session or check, with its state. Or one band of time for each, with the states it had. Back to [README.md](../README.md).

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

## States over time

A row for each thing, with its band of time: up and down, busy and idle, passed and failed.

```js
blockNode({
	kind: "state-bands", id: "hosts", title: "Hosts today", label: "Hosts",
	eachLasts: "hour", moments: ["2026-05-04T00:00:00Z", "2026-05-04T01:00:00Z"], countedAt: "2026-05-04T01:40:00Z",
	items: [
		{ id: "h1", name: "Host one", changes: [
			{ at: "2026-05-03T18:00:00Z", state: "check-well" },
			{ at: "2026-05-04T01:10:00Z", state: "check-failed", note: "No answer" }
		] }
	]
}, "0", {});
```

| Field | What it does |
|---|---|
| `moments`, `eachLasts` | The time shown, as in a chart over time, see [charts.md](charts.md) |
| `items` | The rows, in the order given: `id`, `name`, `changes` and `menu`. The first command of `menu` runs at a press anywhere on the row |
| `changes` | What changed, in any order: `at`, `state`, and a `note` that may be left out |
| `countedAt` | Up to when the states are known. With none it is now |
| `label` | What the rows are, for a screen reader |
| `maxShown` | So many rows stand open, 12 where nothing is said. The others fold under their number |

- **A state holds until the next change.** Send the last change before the time shown too, or the start of the band is a gap.
- **What is not known is a gap**: before the first change, after `countedAt`, and from a change whose `state` is `null`.
- The worse a state, the higher it stands, so its colour is not all that tells it. `done` is the lowest.
- A state of a few seconds is still two pixels wide. Past 300 parts in a band the worst state of each place is drawn.
- At the end of a row stands its state at the end of the time shown. While a person points at a bucket, it is **the worst one of that bucket**.
- Pointing works as in a chart, with a mouse, a finger or the keys. Charts and bands on one page with buckets as long show the same moment. A stretch chosen in a chart is drawn in the bands too.
- "All changes" opens a list with the latest first: the thing, the state, when it began and how long it lasted. It holds 100 at most.
- `updateBlock` keeps the rows, the focus, the moment pointed at, and what is open.
