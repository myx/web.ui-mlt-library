# The calendar of heat

When the work is done and when the machine is loaded: one cell for each day or each hour, in one scale of one colour. Back to [README.md](../README.md).

Audience: developers who send such figures from a service, or who draw them.

Days, in columns of weeks from Monday to Sunday:

```js
blockNode({
	kind: "heat-calendar", id: "runs", title: "Runs a day", label: "Runs",
	measure: { kind: "number" },
	moments: ["2026-05-01", "2026-05-02", "2026-05-03"], values: [12, 0, null]
}, "0", { markCommand: "open-runs" });
```

Hours, in a row for each day of the week:

```js
blockNode({ kind: "heat-calendar", id: "load", title: "Load", label: "Load", measure: { kind: "period" }, weekHours: sevenListsOf24 }, "1", {});
```

| Field | What it does |
|---|---|
| `moments`, `values` | The days, as dates with no time, and a figure for each. 54 weeks at most |
| `weekHours` | In place of them: seven lists from Monday to Sunday, each with 24 figures from midnight on. The service adds them up in the time zone of the person |
| `measure` | The kind of the figures, as in a chart, see [charts.md](charts.md) |
| `isLastUnfinished` | `true` where the last day is not over yet |
| `label` | What the cells are, for a screen reader |

- The scale begins at zero and has seven steps up to the greatest figure. It stands under the cells with both ends. A figure below zero is an error, said in the place of the calendar.
- **Nothing and not known differ.** Zero is a pale cell. `null` is an empty frame. A day that was not sent has no cell. A day that is not over fills half of its cell.
- A person points at a cell with a mouse, a finger or the arrows, and the top says the day or the hour and its figure. Home and End go to the ends, and Escape stops.
- Charts over time and bands by day on the same page show the same day, see "Point at a moment" in [charts.md](charts.md).
- With `markCommand` in the tools a press or Enter raises that command with `{ chart, askedFor, moment }`, or `{ chart, askedFor, weekday, hour }`. `chart` is the `id` of the block, `askedFor` is empty, and `weekday` is 1 for Monday. The first touch of a finger points, and the second one opens.
- A screen reader reads the cells as a table. Each says its day or hour and its figure.
- `updateBlock` keeps the focus and the cell pointed at.
