# Charts

One shape of data for every chart, how it is drawn, and the arithmetic on it. Back to [README.md](../README.md).

Audience: developers who send figures from a service, or who draw them.

The block `chart` draws this data where it has `sources`. A `chart` with `items` is the plain one of [blocks.md](blocks.md), and `line` and `day-bars` keep their own data too.

```js
blockNode({
	kind: "chart", title: "Visits", label: "Visits by place",
	measure: { kind: "number", unit: "visits", addsUp: "always" },
	eachLasts: "hour", moments: ["2026-05-04T10:00:00Z", "2026-05-04T11:00:00Z"],
	sources: [{ id: "hall", name: "Hall", values: [120, null] }, { id: "yard", name: "Yard", values: [0, 40] }],
	leftOut: { sources: { count: 67, values: [900, 700] } }
}, "0", {});
```

## How a trend is drawn

| Field | What it does |
|---|---|
| `drawAs` | `bars`, `lines` or `areas`. With nothing said, a measure that always adds up is drawn as bars, and any other as lines |
| `isPartOfWhole` | The bars or areas of each bucket fill the height, and the scale is in percent |
| `isLastUnfinished` | The last stretch of time is not over: its bar and its area are pale, and its line is dotted |

- Bars and areas are stacked from zero. What is below zero goes down from the line of zero.
- A measure that never adds up is always drawn as lines, whatever `drawAs` says. Areas with a figure below zero are drawn as bars, and `isPartOfWhole` is then left out.
- A bucket where nothing is known is hatched among bars, and breaks a line or an area.
- The scale has round steps, those of a clock for a `period`. A scale of lines need not begin at zero.
- The span of time and the total stand on top. Below the plot stand up to five marks, at round places of the calendar where the time has them.
- A date with no time is the same day everywhere. Any other moment is shown in the time of the browser.
- Two sources or more have a legend, with the total of each, or its latest figure where the measure does not always add up.
- The same figures stand in a table, folded under "As a table".
- A distribution is shown as that table alone for now, see [planned.md](planned.md).
- Data that does not fit shows its error in the place of the chart, and the blocks around it stay.

## Two types

A bucket is one place on the axis, and the buckets decide the type. A chart has exactly one of the two fields, and both or none is an error.

| Field | Type | What a bucket is |
|---|---|---|
| `moments` | `trend` | A stretch of time, named by its start. `eachLasts` is its length: `minute`, `hour`, `day`, `week`, `month`, or a number of seconds. With `day`, `week` and `month` a moment is a date with no time |
| `categories` | `distribution` | A named thing, `{ id, name }`, such as a country or a day of the week |

## Figures

- `sources` is a list of `{ id, name, values }`. `values` has one figure for each bucket, by place. Another number of figures is an error that names the source.
- `null` is not known, and 0 is a counted zero. Where nothing is known, the sum is `null` too.
- `measure.addsUp` says what may be added. It has to be given.

| `addsUp` | Example | Over sources | Over categories | Over time |
|---|---|---|---|---|
| `always` | Visits, bytes sent | Added | Added | Added |
| `notOverTime` | Disk in use, sessions open | Added | Added | Never. The total is the latest figure |
| `never` | Percent of errors, an average | Never | Never | Never |

`overallValues` has the figure of all together for each bucket. It is for a measure that never adds up, because nobody can compute it from the parts.

## Who is named

- `maxNamed` sources are named, 9 where nothing is said. The block names 9 at most, as there are nine colours. All others stand as one rest, which is always the last row.
- `rankBy` is `sum` or `latest`, over the whole chart and never bucket by bucket. A measure that always adds up goes by its sum. Any other goes by its latest figure over time, and a source that has none stands after those that have one. `latest` needs moments, and `sum` needs a measure that is added over the buckets.
- A measure that never adds up has nothing to rank by over several categories, so its sources stay in the order given.
- `categoryOrder` is `asGiven`, or `greatestFirst`. Only with `greatestFirst` does `maxNamed` hold for categories too. A category with no figures keeps its place.

## What a service leaves out

A service that does not send every source or category says in `leftOut` what it left out:

| Field | What it is |
|---|---|
| `leftOut.sources` | `count`, and `values` with one figure for each bucket: the sum of the sources left out |
| `leftOut.categories` | `count`, and `values` with one figure for each source: the sum of the categories left out |
| `leftOut.sources.inLeftOutCategories` | Where both are left out: the figure of those sources in those categories |

- A measure that never adds up has `count` alone.
- The service ranks as the chart does. Otherwise a source it left out may be greater than one that is named.

## What comes back

For a drawing of your own, `chartFigures` of `mlt261-blocks/chart-figures.js` takes the same data and gives `{ chartType, sourceRows, bucketRows, grandTotal }`.

- `sourceRows` and `bucketRows` are the rows in their order, each with `rowId`, `shownName` and `rowTotal`. The `figures` of a source stand in the order of `bucketRows`.
- `grandTotal` is the sum of all. The totals of the sources and the totals of the categories each add up to it. A measure that never adds up has none.
- The rest is a row with `isRest`. `rowCount` is the number of things in it, `memberRows` are those that were sent, and `leftOutCount` says how many more there are.
