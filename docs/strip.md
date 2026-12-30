# The strip of what comes

The routines and tasks of a day on one line of time, with now marked, and a list of the next ones under it. Back to [README.md](../README.md).

Audience: developers who send such a plan from a service, or who draw it.

```js
blockNode({
	kind: "day-strip", id: "today", title: "Today", label: "Today",
	items: [
		{ id: "sync", name: "Night sync", at: "2026-05-04T01:00:00Z", state: "done" },
		{ id: "build", name: "Build", at: "2026-05-04T09:00:00Z", until: "2026-05-04T11:00:00Z", state: "running" },
		{ id: "report", name: "Evening report", at: "2026-05-04T16:00:00Z", state: "queued", menu: [{ name: "Open", command: "open-report" }] }
	]
}, "0", { itemNode });
```

| Field | What it does |
|---|---|
| `from`, `until` | The ends of the line, as moments. Without them it is today, where the person is. Eight days at most |
| `items` | What was, what runs and what comes, in any order. Something outside of the line is left out |
| `id`, `name` | Of one item. The `id` stands in the place of a name that is not given |
| `at` | The moment it begins |
| `until` | The moment it ends, for something that lasts |
| `state` | One of the common states, see [states.md](states.md) |
| `note` | A short text behind the name |
| `menu` | The commands of the item, as in a list of items |
| `label` | What the list is, for a screen reader |

- **Now moves by itself.** The strip draws itself again with each minute, and an item that is over goes to its fold.
- The list has what runs and what comes, six at most. The rest folds under "Later", and what is over folds under "Earlier", the last one first.
- An item that should have begun and still has the state `waiting` or `queued` is late. It stays in the list and says so.
- What waits is a ring. What failed or is late stands higher, so it is seen without its colour.
- Moments closer than 4% of the line share one mark with their number, and so do things that last. The worse state gives the colour. A moment never shares a mark with something that lasts.
- A person points at a mark, or goes to it with Tab, and the top says its time, its name and its state.
- A press on a mark runs the first command of its item. A mark without a command, or with several items, leads to the row in the list.
- `updateBlock` keeps the marks, the focus and the open folds.
- A moment that is none, or an end before the start, is an error, said in the place of the strip.
