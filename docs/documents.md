# Reader documents

The same tree of blocks, drawn for reading alone, without a plane. A converter, a snapshot or a log takes it from data. Back to [README.md](../README.md).

Audience: developers who save, convert or log what MLT draws.

## Use

```js
import { readerDocument } from "./mlt261-blocks/index.js";
import { saveFile } from "./mlt261/index.js";

const { node, html, text } = readerDocument(resultBlocks, {
	title: "Lamp report",
	styles: [...document.querySelectorAll("link[rel=stylesheet]")].map((linkNode) => linkNode.href)
});
document.querySelector("screen-body").append(node);
saveFile("lamp-report.html", html, { type: "text/html;charset=utf-8" });
```

`blocks` is one block or a list of blocks. `title` stands as the heading and the title of the document. `lang` and `dir` are those of the page unless given. `path` is the path the block kinds see, `document` unless given. `tools` adds the drawings and readers of the application. Reader presentation is always in force, whatever `tools` says. `styles` are stylesheet addresses for the HTML source. A relative address is resolved against the page, and only `http:` and `https:` remain.

| Result | What it is |
|---|---|
| `node` | A detached `view-document`, with its heading and the reader blocks. Its content needs no plane, listener or service |
| `html` | A complete HTML document with the title, language, a viewport and the linked stylesheets. It carries no script |
| `text` | Plain text for a log: one line for a heading, field, item or row. A table keeps its cells apart with a tab |

## What a reader keeps

- Every block keeps its content. Its command bar, help control and menu are gone.
- A form is a record of its values. Tabs and selects become columns. A fold is open, so every row stands in sight.
- A chart, a calendar, a comparison and the other interactive kinds lose their controls, folds and bus bindings. Their figures, rows and lines remain. A comparison shows every line and no lead.
- A table of commands keeps the name of each act as plain text. A button with a mark or a label keeps it as a plain mark; a button that carried only a command is gone.
- The reader node is a clone. Every listener of the live block is gone with it. `mlt-click`, `mlt-input`, `mlt-enter`, `mlt-enter-click`, `tabindex`, `aria-pressed` and their neighbours are taken out as well.
- A kind of the application still gets `blockTools.isReader`, and leaves out its own controls there.

`blockTools.isReader` on `blockNode` gives the same reader block alone. `readerDocument` adds the heading, the full source and the text, and makes the detached clone part of the contract.

For an editable view, keep the live block and attach handlers. For a saved or converted read-only view, take this one. The block tree is the same in both.
