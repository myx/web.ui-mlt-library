# Charts

One shape of data for every chart, how it is drawn, and the arithmetic on it. Back to [README.md](../README.md).

Audience: developers who send figures from a service, or who draw them.

The block `chart` draws this data where it has `sources`. A `chart` with `items`, `line` and `day-bars` take the simpler data of [blocks.md](blocks.md), and are drawn from the same parts.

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
| `drawAs` | `bars`, `lines`, `areas` or `pie`. With nothing said, a measure that always adds up is drawn as bars, and any other as lines |
| `isPartOfWhole` | The bars or areas of each bucket fill the height, and the scale is in percent |
| `scaleBy` | `tens`: lines stand on a scale by powers of ten, for figures of very different size |
| `isLastUnfinished` | The last stretch of time is not over: its bar and its area are pale, and its line is dotted |

- Bars and areas are stacked from zero. What is below zero goes down from the line of zero.
- A measure that never adds up is always drawn as lines, whatever `drawAs` says. Areas with a figure below zero are drawn as bars, and `isPartOfWhole` is then left out.
- A bucket where nothing is known is hatched among bars, and breaks a line or an area.
- The scale has round steps, those of a clock for a `period`. A scale of lines need not begin at zero.
- With `scaleBy: "tens"` each step of the scale is ten times the one before, or a hundred or a thousand times where that would be too many steps. The axis says which. That scale cannot show zero, so lines with a figure of zero or below keep the ordinary one. Bars and areas always do, because their length is read.
- The span of time and the total stand on top. Below the plot stand up to five marks, at round places of the calendar where the time has them. Where the line is too narrow for all, every second one stays.
- A date with no time is the same day everywhere. Any other moment is shown in the time of the browser.

## How a distribution is drawn

| `drawAs` | What it is |
|---|---|
| `bars` | One lying bar a category, beside its name, with its figure at the end. This is the usual one, and has room for long names and many categories |
| `columns` | Standing bars with a scale and up to five names below. It suits categories with an order of their own, such as days of the week or the steps of a histogram |
| `pie` | The parts of the whole, see below |

- The sources of a category are stacked, and `isPartOfWhole` makes every bar full.
- A measure that never adds up has a bar for each source, side by side, and always lies where there are several sources.
- What is below zero lies on the other side of zero.

## A pie

- `drawAs: "pie"` folds one of the two dimensions. `pieBy` is `category` or `source`. Over time it is always by source.
- Each part has its figure and its percent in the legend beside it.
- A pie by category has nine parts and the rest, the greatest first where there are more than nine.
- A measure that never adds up, a figure below zero and a total of zero make no pie. The chart is then drawn as with no `drawAs`.

## What all of them share

- Two sources or more have a legend, with the total of each. The legend of lines and bars over time stands in the order of their last figures. Over time a measure that does not always add up has its latest figure there.
- Where a page has room, the legend is a small table. Over time it has the latest, the least, the average and the greatest figure of each source, and by category its share. They count the time that is shown. A last bucket that is not over is no least and in no average, and a ratio has no average, as nobody can compute it from the parts.
- Up to four lines have their names at their ends.
- Over time the sources of lines and bars stand by their latest figure, as the lines end. Any other form has the greatest first.
- **A source keeps its colour.** It gets its colour when a chart of the page first names it, and keeps it when the ranking changes and in every other chart. Where two sources of one colour meet in one chart, the later one in the ranking takes a free colour there.
- **`palette` is for sources that have an order of their own**, such as ages or steps of importance. `scale` is one colour from least to most. `split` goes from blue over a grey middle to red, such as from "much colder" to "much warmer". Red reads as bad, so the good end comes first where one end is good. The sources then stand as they were sent. None is ranked, folded or left out, and the colour follows the place. There are seven at most.
- **`palette: "states"` is for sources that are states**, such as how many runs were done and how many failed. The `state` of a source, or its `id` where it has none, gives the colour, by the names that states have everywhere. In a pie of categories the `state` of a category does the same. Each state has its own colour, whatever stands beside it. `done` and `check-well` share one, as do `waiting` and `check-warning`, and `failed` and `check-failed`, so only one of each pair may stand in a chart. Two states that the library does not know may stand there too, in grey. A state with no `name` is shown by its word, in the language of the page. None is ranked, folded or left out.
- The same figures stand in a table, which is one of the ways to look.
- For a person who hears the page, a chart has a sentence that nobody sees: the greatest source, the highest bucket and the lowest, each with its figure. It follows what is hidden and chosen. Lying bars have none, as they are a table.
- A ratio has the latest of `overallValues` on top, as long as no source is hidden.
- Data that does not fit shows its error in the place of the chart, and the blocks around it stay.

## Choose a way to look

A row of buttons above the chart has the ways that fit its data. `drawAs` and `isPartOfWhole` say how it begins.

| Way | Offered where |
|---|---|
| Bars | Everywhere, but for a ratio over time |
| Columns | By category, where the service sent `drawAs: "columns"` |
| Areas | Over time, for a measure that is added over the sources, with no figure below zero |
| Lines | Over time |
| Pie | Where a pie can be made, and it has more than one part to show |
| Table | Everywhere, but for lying bars that are not stacked, as these say all their figures |
| Share | A switch of its own beside the ways: each bucket is filled. For several sources that are added, with no figure below zero. A pie and a table have none |

- With `isFixed: true` the chart has no such buttons, as in a panel whose look the application sets.
- An application adds a way of its own, see "Add a form".
- What a person hid and the stretch of time stay when the way changes.
- A chart whose block has an `id` stands as the person left it when it is drawn anew with newer figures. This holds until the page is loaded again. What does not fit the new figures is left out.
- To keep the way for longer, give `chartCommand` among the tools of `blockNode`. The chart raises it with `{ chart, drawAs, isPartOfWhole }`, where `chart` is the path of the block, and follows the same from outside. `drawAs` is then `table` too.

## Controls

A chart with `askFields` has controls above it. The service says what may be chosen, and the application asks it for the new figures.

```js
{ kind: "chart", id: "runs", ..., askFields: [
	{ name: "measure", kind: "choice", value: "tokens", options: [{ id: "tokens", name: "Tokens" }, { id: "runs", name: "Runs" }] },
	{ name: "timeSpan", kind: "timeSpan", value: "P7D", options: ["PT24H", "P7D", "P30D"], takesDates: true },
	{ name: "eachLasts", kind: "choice", value: "day", options: ["hour", "day", "week"] },
	{ name: "member", kind: "several", label: "Member", isDimension: true, options: [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }] },
	{ name: "leastRuns", kind: "number", label: "At least", min: 0 }
], askedFor: { measure: "runs", member: ["a"], joined: ["member"], drawAs: "lines" } }
```

- The block tool `askCommand` names the command that each change raises, with `{ chart, askedFor }`. `chart` is the `id` of the block, or its path where it has none. With no such tool, and in a chart with `isFixed`, there are no controls.
- **`askedFor` is the whole record of settings, plain and flat.** It holds only what differs from the start, so it fits in an address. The service sends it back with its answer.
- `drawAs`, `isPartOfWhole` and `pinnedSources` stand in it too, once a person changed them. They need no new figures: the chart shows them at once. A fixed chart with an `askedFor` is looked at as it says.
- A part of the record that no field names stays in it.
- A change of the record from elsewhere, such as an address that a person goes back to, comes in by the bus as `plane.command(<askCommand>, null, { chart, askedFor })`, or with newer figures.
- An answer to a question that was overtaken draws its figures and changes no control.
- What is typed is asked for once it is done. A wrong value says so at its field and is not asked for.
- A choice or a time in `askedFor` that is not offered leaves its control at the start, and the next change drops it from the record.

**A chart with `isFixed` can open in a view of its own.** The block tool `openCommand` names the command, raised with `{ chart, askedFor }` as above. Its title is then a button. A mouse click on the plot opens it too, while a finger there points at a bucket and a pull chooses a stretch. Give such a chart a `title`, as keys and screen readers have no other way in.

A chart may come back under another `title`, as with another measure: it is written where the old one stood, and the focus stays.

The fields are declared as in [fields.md](fields.md), and `value` is the start. These names have a label in every language of the library, and any other field is a filter with a `label` of its own:

| Name | Kind | Meaning |
|---|---|---|
| `measure` | `choice` | What is counted |
| `timeSpan` | `timeSpan` | A stretch that moves, as an ISO length: `PT24H`, `P7D`, `P30D`. With `takesDates` also two dates, `2026-05-01/2026-05-31`, and both days count |
| `eachLasts` | `choice` | How long a bucket lasts: `minute`, `hour`, `day`, `week`, `month`, `year`, or seconds. Only lengths that give 2 to 400 buckets of the time are offered, and one that does not fit any more gives way to the nearest |
| `groupBy` | `choice` | What a distribution is distributed by |
| `timeZone` | `choice` | Whose days are counted |

- **`isDimension` on a field of the kind `several` adds a switch that joins its values.** The names of the joined fields stand in `joined`. With `isJoined` the field starts joined, and `joined` is then the whole list wherever it differs.
- An option of a time needs no `name`: "7 days" comes in the language of the page.
- The controls are fields of a form, so the page has the stylesheets of `mlt261-forms`. Their script is loaded with the first chart that has some.

## A chart in a view of its own

A panel shows a chart with `isFixed`. A press on it opens a view that has the chart with its controls above it and its table below it.

```js
{ kind: "chart", id: "runs", title: "Runs", ..., hasTable: true, askFields: [...], askedFor: { measure: "tokens" } }
```

- **With `hasTable: true` the table stands below the chart**, and is no way to look any more. A chosen stretch of time is the stretch of its sums too. Lying bars that say all their figures themselves have none.
- **The address of the view is the data of the command as text**: `JSON.stringify({ chart, askedFor })`. The same comes with `openCommand` and with `askCommand`, so the first opens the view and the second writes the address anew.
- `readAskedChart(addressText)` of `mlt261-blocks/index.js` gives `{ chart, askedFor }` back, or `null` where the text is none. Anybody can write an address, so the service still decides whether it knows the chart and what the person may see.
- What is hidden and the chosen stretch are no part of the record, and so of no address. In the page that stands they stay with the `id` of the chart, from the panel to the view and back.

With the `AddressBook` of the MPA library:

```js
const chartAddress = (askedData) => addressBook.addressOf("chart", JSON.stringify(askedData));

addressBook.registerAddress("chart", (addressText, isWanted) => {
	const askedChart = readAskedChart(addressText);
	return askedChart ? showChart(askedChart, isWanted) : plane.openState("unknown");
});
// in the action of openCommand: a step that Back undoes
location.href = chartAddress(askedData);
// in the action of askCommand: the same step, with other settings
history.replaceState(history.state, "", chartAddress(askedData));
```

## Open what stands behind a mark

The block tool `markCommand` names a command, and each mark of the chart then opens what it counts. The application answers with a view, such as the list of those runs.

| What is pressed | What comes beside `{ chart, askedFor }` |
|---|---|
| A bar or a dot of one source | `source`, and `moment` or `category` |
| The plot beside the marks | `moment`. With one source alone also `source` |
| A slice | `source`, or `category` in a pie by category |
| "Open" beside a source in the legend or in the rest | `source` |

- `source` and `category` are IDs, and `moment` is the start of the bucket, all as the service sent them.
- With a stretch of time chosen, a press that names no `moment` brings `stretchEnds`, the starts of its first and its last bucket.
- A mouse opens with a click, and a pull still chooses a stretch. A finger points first and opens with a second press on the same bucket. In a pie it opens at once.
- For the keys, Enter opens the bucket that is pointed at. In lying bars with nothing to point at, the name of each row is a button.
- The rest has no ID, so a press on it opens its members in the chart. Each of them has its own "Open".
- A chart with `isFixed` opens as a whole, by `openCommand`. The table opens nothing.

## Limits, events and the time before

```js
{
	limitLines: [{ name: "Paid for", value: 500, state: "failed" }],
	events: [{ moment: "2026-05-04T11:30:00Z", name: "Deploy", state: "done" }],
	compareWith: { name: "April", moments: ["2026-04-01", "2026-04-02"], sources: [{ id: "web", values: [90, 120] }] }
}
```

- A limit is a dashed line at its `value`, with its `name` and figure. The scale always reaches it. Lying bars, a pie and a share have none.
- An event stands at its `moment` in a chart over time. Its name comes on top when its bucket is pointed at. An event outside the time is left out.
- In buckets of a day or longer an event stands on the day it has where the person is.
- The `state` of both gives the colour, by the names that states have everywhere, such as `done`, `waiting` and `failed`. With none they have the colour of the text.
- `compareWith` is the same time before, with `moments`, `sources` and `overallValues` of its own. Its buckets are compared by place, so the first with the first. A place it lacks is a gap.
- Over bars and areas the time before is one dashed line of all sources together. Among lines each source has its own, dashed and pale in its colour.
- It has a line in the legend with its figure, and a column in the table. A pie and a share leave it out.
- The top of the chart says by how many percent the figure changed. It says nothing for a ratio, for a time before with a gap, and for a last bucket that is not over.

## Many buckets

- Up to 400 buckets have a bar each. A longer time is drawn as areas, or as lines where a figure is below zero, and the bars are not offered.
- A line or an area of more than 1500 buckets is drawn from fewer points. The greatest, the least and every gap of each short stretch stay, so no peak is lost. Pointing, the figures and the table have every bucket.

## Newer figures

`updateBlock(drawnBlock, blockData, blockPath, blockTools)` draws newer data into the block that stands. Give it the whole data, as for `blockNode`.

- The ways, what is hidden, the chosen stretch, the scroll of the table and the focus stay. The moment that is pointed at stays too, though it may stand at another place.
- With another title the block is built again.

## How an answer stands

An answer that is not whole, not current or not there says so. All these fields may be left out.

| Field | Meaning |
|---|---|
| `state` | One of the states below. With none the figures are read and current. A state that is not here is shown as none |
| `reason` | Why, in the words of the service or the application |
| `countedAt` | The moment when the figures were counted |
| `isLimitedByRole` | `true` where the role of the person sees less than the whole |

| `state` | With figures | With no figures |
|---|---|---|
| `loading` | Said above them | The shape of a chart |
| `old`, `cut`, `failed` | Said above them, with `countedAt` beside it | Said in the place of the chart |
| `refused`, `empty` | None is drawn, even where one was sent | Said in the place of the chart |

- `cut` is for an answer that did not count all there is, such as one that stopped at a limit.
- What stands in the place of the chart has the size of its plot, so nothing moves when the figures come.
- With no state, `countedAt` and the limit of the role stand in a line below the chart.
- A chart may be drawn before its first answer: `{ kind: "chart", id: "visits", label: "Visits", state: "loading" }`.
- **An answer to a chart that stands may have a `state` and no `sources`.** `updateBlock` then keeps the figures from before, with the time they were counted. Under `refused` and `empty` they go, and a later state alone does not bring them back. The controls stay under all of them, so a person can ask for something else.

## On paper

The marks keep their colours. The ways to look, the controls and all buttons are left out, and a table stands with all its rows.

## The table

- It has a row for each bucket, and a column for each of six sources and the rest, whatever is hidden.
- The last column is all sources together: "Total" where they are added, and "All together" for the `overallValues` of a ratio.
- The last row is the sum of each column, for an amount over time and for whatever is added over categories.
- The heads and the sums stay in sight while the rows scroll.
- With a stretch of time chosen, the sums count that stretch, and the other rows step back.
- "Copy as CSV" copies the same rows, with a column for every source that was sent, as plain figures: a point before the decimals, no unit, and nothing where the figure is not known. A moment stands as the service sent it, with its time zone. A name that a spreadsheet would run as a formula gets an apostrophe before it.

## The sizes

A chart takes its size from the width it has. The widths count in the size of its text.

| Width | What stands there |
|---|---|
| Over 48em | A higher plot |
| 26em to 48em | All parts |
| 16em to 26em, as on a phone | All parts, with a lower plot |
| 10em to 16em | The figure, the plot and the legend. No switches, no scale and no marks of time |
| Under 10em, as in a cell | The figure and the plot. A chart with no figure on top keeps its legend |

## Add a form

```js
addChartForms({ dots: {
	isTrend: true,
	isStacked: false,
	fits: ({ isAdded, hasNegative, sourceCount, bucketCount }) => sourceCount < 4,
	draw: ({ shownBuckets, extentRows, seriesKeys, scalePlace }) => [/* one node for each bucket */]
} });
```

- The ID is the value of `drawAs`, and the name of its button. Give the button its word in the stylesheet of the language: `[data-way=dots]::after { content: "Dots"; }`.
- `isTrend` says where it is offered: `true` for charts over time, `false` for categories. `fits` may refuse a chart, and then the usual form is drawn.
- With `isStacked` the extents of the sources stand on each other. Without it each begins at zero.
- `draw` gets for each source a list of `[start, end]` by bucket in `extentRows`, or `null` for a gap. `scalePlace(figure)` is its place on the scale in percent. A node with `data-series` set to its key from `seriesKeys` gets the colour of the source.
- The scale, the marks of time, the legend, pointing and the choice of a stretch come with it. The bucket that is pointed at gets the class `pointed`.
- An ID of the library takes the place of its form: `standing`, `lines`, `areas`, `lying` or `pie`. Such a form needs `draw` alone.

## Point at a moment

A person points at one bucket, and the top of the chart and the legend say its figures instead of the totals.

| With | How |
|---|---|
| A mouse | Over the plot, anywhere above or below the marks |
| A finger | A touch or a move along the plot. The figures stay when the finger goes, until it touches something else. A scroll of the page ends it |
| Keys | The plot takes the focus. The left and right arrows go along it, or up and down for lying bars. Home and End go to the ends, and Escape stops |

- Every other chart over time on the page whose buckets are as long shows the same moment, and so do the bands of [states over time](states.md). By day, so does the [calendar of heat](heat.md). A chart that does not have that moment shows its totals.
- Bars that are not pointed at step back. On lines and areas a cursor stands at the moment, with a dot for each known figure.
- Lying bars that are not stacked say all their figures already, so they have no pointing.
- A person who points at a part of a pie sees its line in the legend, and the other way round.

## Choose a stretch of time

A chart over time draws a part of its time alone, when a person chooses it.

| With | How |
|---|---|
| A mouse | Press on the first bucket and pull to the last, in either direction. It may be let go outside the plot |
| Two fingers | One on each end. The stretch is drawn when the first of them goes |
| Keys | Shift with an arrow, Home or End, from the bucket that is pointed at. Enter draws the stretch, and Escape leaves it |

- While it is chosen, the top of the chart and the legend say the figures of the stretch: the sum of an amount, the latest of a level or a ratio.
- Then the stretch has a scale and marks of time of its own. The sources that are named, the rest and the colours stay. A pie folds that stretch alone. The table keeps the whole time.
- "Whole time" brings the rest of the time back.
- Every other chart over time on the page whose buckets are as long draws what it has of the same stretch. A chart that has nothing of it stays as it is.
- The buckets stay as long as they were. Shorter ones are another question to the service.

**The hours of a day, the days of a week and ranges have a stretch too**, chosen the same way while they stand as columns:

- The columns, the pie, the sums and the legend then count that stretch alone, and the top of the chart names it. The table keeps all groups in their order, with the others weaker, and its sum is of the stretch.
- "The others" beside it draws what was left out. For hours and week days it goes round the end, such as from 22 to 6.
- "All" brings all of them back. Each such chart has a stretch of its own.
- Different things, such as visitors, have no sum for a stretch, as only the service knows it.

## Hide a source

- Each line of the legend is a button that hides its source, or its category in a pie by category, and shows it again.
- The chart is then drawn from the others alone, with its own scale, sums and percents. The table keeps all of them.
- The colours and the members of the rest stay as they are.
- Hiding the last one brings all of them back.
- "Only" beside a line shows that one alone, and "All" brings the others back. The word comes under the mouse and with the focus, and always stands there on a screen with no mouse.

## Open the rest

- The rest opens below the legend into its members, each with its figure. The rest of the categories opens below the bars.
- It lists the first hundred members that the service sent. A last line counts the others.
- A rest of which no member was sent has nothing to open.
- With more than ten members a search finds one by a part of its name.
- "Pin" beside a source names it with the others, in the place of the least of them. "Unpin" in the legend lets it go. A service begins with `pinnedSources`, a list of IDs. With `isFixed` there are no such buttons.

## Two types

A bucket is one place on the axis, and the buckets decide the type. A chart has exactly one of the two fields, and both or none is an error.

| Field | Type | What a bucket is |
|---|---|---|
| `moments` | `trend` | A stretch of time, named by its start. `eachLasts` is its length: `minute`, `hour`, `day`, `week`, `month`, or a number of seconds. With `day`, `week` and `month` a moment is a date with no time |
| `categories` | `distribution` | A named thing, `{ id, name }`, such as a country |

### Groups in an order of their own

In place of a list, `categories` may be one of these. The names are then written in the language of the person. The bars begin standing as columns, and the groups keep their order, an empty one too.

| `categories` | The groups |
|---|---|
| `"hours"` | The 24 hours of a day, from 0 |
| `"weekdays"` | The 7 days of a week, from Monday |
| `{ startsAt, eachSpans }` | Ranges of equal width, for a histogram: the first edge, and the width of each. There are as many as the first source has values. The last one is open and is named "≥ 40". The other fields say how an edge is written, such as `kind` and `unit` |

### Figures taken at uneven moments

With `isUneven: true` the `moments` are the times at which the figures were taken, such as the free disk each time somebody looked. The chart makes equal buckets of them.

- `eachLasts` is the length of a bucket: `minute`, `hour` or a number of seconds. Days, weeks and months are cut by the service, as only it knows the time zone they are counted in.
- A figure holds until the next one was taken, and the last one until `takenUntil`, which has to be given. A bucket has the average by that time, and never by how many were taken.
- Send `null` where nothing was known from then on. A bucket in which no figure held is a gap.
- It is for a level or a ratio, with no `counts`. An amount that adds up over time is counted by the service.
- `compareWith` may be uneven too, with `isUneven` and `takenUntil` of its own.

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

A measure that never adds up may say more. Then the chart has a figure for the whole time, for the rest and for all together. A chart has one of the two, never both, and a measure that adds up has neither.

| What it is | Fields | What the chart does with them |
|---|---|---|
| An average, such as a waiting time | `counts` in each source, one for each value: how many it is the average of | Joins averages by their counts. An average of averages is never shown |
| Different things, such as visitors | `total` in each source, and `overallTotal` for all together: how many different ones in the whole time | Shows them as they are, for the whole time alone. For one bucket it shows the value, and for a shorter stretch "–" |

- With `counts` every source has them, and so have `leftOut.sources` and `leftOut.categories`. A known value with no count is an error. The count of a value that is `null` is not read.
- `overallValues` goes before the average that the chart works out.
- `leftOut.sources.total` is the number of different things in all that was left out. Where the chart puts one more source into the rest, that number is not known.
- `compareWith` takes the same fields for the time before.
- `digits` of the measure says how far an average is shown.

## Who is named

- `maxNamed` sources are named, 9 where nothing is said. The block names 9 at most, as there are nine colours, and 6 where bars stand side by side. All others stand as one rest, which is always the last row.
- A source too small to be seen joins the rest, though there is room: below a twenty-fifth of the greatest one, and of the whole in a pie or in areas. One small source alone keeps its name. `smallAgainst` is `greatest` or `whole`, for `chartFigures` alone.
- Where nobody is left to name, the grey one is called "All".
- A source with nothing in the whole time is left out before anybody is named, and the rest does not count it. Nothing is `null` or 0 everywhere, and for a measure that never adds up `null` alone. The CSV has it. Where every source has nothing, all stay.
- The sources of `pinnedSources` are named first. With `maxNamed: Infinity` everyone is named, and nobody is too small.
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

- A measure that never adds up may have `count` alone. Its `leftOut.sources.values` are the figures of all that was left out, counted by the service, and are shown as they are and never added. Where the chart itself puts one more source into the rest, the figure of the rest is not known, so send no more sources than are named. With `counts` it is known, as the chart joins them.
- The service ranks as the chart does. Otherwise a source it left out may be greater than one that is named.

## What comes back

For a drawing of your own, `chartFigures` of `mlt261-blocks/chart-figures.js` takes the same data and gives `{ chartType, sourceRows, bucketRows, grandTotal }`.

- `sourceRows` and `bucketRows` are the rows in their order, each with `rowId`, `shownName` and `rowTotal`. The `figures` of a source stand in the order of `bucketRows`.
- `grandTotal` is the sum of all. The totals of the sources and the totals of the categories each add up to it. A measure that never adds up has none.
- The rest is a row with `isRest`. `rowCount` is the number of things in it, `memberRows` are those that were sent, and `leftOutCount` says how many more there are.
