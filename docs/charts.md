# Charts

One shape of data for every chart, and the arithmetic on it. Back to [README.md](../README.md).

Audience: developers who send figures from a service, or who draw them.

The block that draws this data is not there yet, see [planned.md](planned.md). The blocks `chart`, `line` and `day-bars` of [blocks.md](blocks.md) keep their own data.

```js
import { chartFigures } from "./mlt261-blocks/chart-figures.js";

const { chartType, sourceLines, bucketLines, wholeTotal } = chartFigures({
	measure: { kind: "number", unit: "visits", nature: "amount" },
	step: 3600, moments: ["2026-05-04T10:00:00Z", "2026-05-04T11:00:00Z"],
	sources: [{ id: "hall", name: "Hall", values: [120, null] }, { id: "yard", name: "Yard", values: [0, 40] }],
	rest: { sources: { count: 67, values: [900, 700] } }
});
```

## Two types

The buckets decide the type. A chart has exactly one of the two fields, and both or none is an error.

| Field | Type | What a bucket is |
|---|---|---|
| `moments` | `trend` | The start of a stretch of time. `step` is its length: a number of seconds, or `day`, `week`, `month`. With those three a moment is a date with no time |
| `groups` | `distribution` | A named thing, `{ id, name }`, such as a country or a day of the week |

## Figures

- `sources` is a list of `{ id, name, values }`. `values` has one figure for each bucket, by place. Another number of figures is an error that names the source.
- `null` is not known, and 0 is a counted zero. Where nothing is known, the sum is `null` too.
- `measure.nature` says what may be added. It has to be given.

| `nature` | Example | Over sources | Over groups | Over time |
|---|---|---|---|---|
| `amount` | Visits, bytes | Added | Added | Added |
| `level` | Disk in use | Added | Added | Never. The total is the latest figure |
| `ratio` | Percent of errors, an average | Never | Never | Never |

`whole: { values }` is the figure of all together for each bucket. It is for a ratio, because nobody can compute it from the parts.

## Who is named

- `limit` sources are named, 9 where nothing is said. All others stand as one rest, which is always the last line.
- `rankBy` is `sum` or `latest`, over the whole chart and never bucket by bucket. An amount goes by its sum. A level or a ratio over time goes by its latest figure, and a source that has none stands after those that have one. `latest` needs moments, and `sum` needs a measure that is added over the buckets.
- A ratio over several groups has nothing to rank by, so its sources stay in the order given.
- `groupOrder` is `given`, or `rank` for the greatest first. Only with `rank` does the limit hold for groups too. A group with no figures keeps its place.

## What a service adds up itself

A service that does not send every source or group sends what it left out:

| Field | What it is |
|---|---|
| `rest.sources` | `count`, and `values` with one figure for each bucket |
| `rest.groups` | `count`, and `values` with one figure for each source |
| `rest.both` | The figure of the sources left out in the groups left out |

- A ratio sends `count` alone.
- The service ranks as the chart does. Otherwise a source it left out may be greater than one that is named.

## What comes back

- `sourceLines` and `bucketLines` are the lines in their order, each with `lineId`, `shownName` and `totalFigure`. The figures of a source line stand in the order of `bucketLines`.
- `wholeTotal` is the sum of all. The totals of the sources and the totals of the groups each add up to it. A ratio has none.
- The rest is a line with `isRest`. `lineCount` is the number of things in it, `memberLines` are those that were sent, and `unlistedCount` says how many more there are.
