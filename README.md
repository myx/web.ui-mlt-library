# ui-mlt-library

Two libraries for web applications. MLT draws what a person sees and touches: screens, menus, forms, blocks, looks and languages. MPA holds what most applications need besides: connection, keys and model. Plain ES modules and stylesheets, with no dependencies. Only the styles are built, each into one file, and the built files are kept here.

Audience: developers who use the library in an application, or change it.

## Layout

| Path | Holds |
|---|---|
| `src/mlt261/` | The current version. Its own `README.md` states the design rules, the browser floor and how to extend it |
| `src/mpa261/` | MPA in one file: the connection to a service, the keys that sign a person in, and the model. Its own `README.md` states the frame, the events, the keys and the calls |
| `src/mlt261-transport/`, `src/mlt261-model/` | Hand on to `mpa261` and `mlt261` |
| `src/mlt261-forms/` | Forms built from a declaration of the service, with templates and controls of the application. Its own `README.md` states the declaration |
| `src/mlt261-blocks/` | The blocks of a result: text, Markdown, record, table, menu, form, figures and chart. Its own `README.md` states the declaration |
| `src/mlt261-styles/` | The styles, one file each, and the brand of an organisation over them. Its own `README.md` states the layers, the tones and how to make a style |
| `styles/` | The parts the styles are built from, `build-styles.sh` that joins them, and `saturate-style.awk` that makes a paler style out of a built one |
| `test/` | The tests: `index.html` runs those of `mlt261`, `transport.html` and `model.html` those of `mpa261`, and `forms.html`, `blocks.html` and `styles.html` those of the library of that name |
| `project.inf` | The project definition |

One folder is one version, and its name is the version. A published version is not changed in a way that breaks its users: such a change goes into a new folder, and an application moves when it chooses to.

## Use

```js
import { Plane, TemplateSet } from "./mlt261/index.js";

const templates = new TemplateSet();
templates.adopt(document);
const plane = new Plane(document.querySelector("plane"), { templates });
```

`src/mlt261/demo.html` is a complete page.

## Test

One command runs every test page in the WebKit of macOS, and exits non-zero on a failure:

```sh
python3 test/run-tests.py
```

`bash test/saturate-style.test.sh` holds the program that makes a paler style.

`run-tests.py` also takes the pages to run, such as `forms.html`. For another browser, serve the project folder, because modules do not load from `file:`:

```sh
python3 -m http.server --bind 127.0.0.1 8261
```

Open `http://127.0.0.1:8261/test/`, then `transport.html`, `model.html`, `forms.html`, `blocks.html` and `styles.html` beside it. Each page lists every test, and its title starts with `PASS` or `FAIL`. The `data-test-result` attribute of the root element carries `pass` or `fail` for an automated run.

`src/mlt261/demo.html` is the acceptance test of the published entry point, and shows its own result.

## Rules for a change

- The version folder is served as it stands. A file in it is a public file, so tests and tools stay outside it.
- `mlt261` knows no service and no transport. Its `mlt:command` event is where an application attaches one. `mpa261` knows no element, no style and no screen. Neither imports the other. `mlt261-forms` uses the elements and templates of `mlt261` alone, and `mlt261-blocks` its elements alone.
- A new test is run once against a copy of the library broken on purpose, and must fail there. `transport.html?library=<folder>` runs the tests against such a copy, and so do `model.html`, `forms.html`, `blocks.html` and `styles.html`. `run-tests.py` takes that address too.

- A built style is never edited. Change its parts in `styles/source`, run `styles/build-styles.sh`, and the test tells when a built file is behind.

## Integrate an application

1. Take the folders it needs, all of one version: from a CDN by address, or as a copy beside the page. The page names the folder once for the scripts and once for the style.
2. From another host, the page's content security policy allows that host for scripts and styles, and the host answers with `Access-Control-Allow-Origin`, because modules are always loaded with CORS.
3. Put the style's link and a `<noscript>` with a whole screen into the page itself, so both work with no script.
4. Put the layout of the application in the layer `mlt.app`, map its things to the tones of the style, and leave every other colour to the style.

## Publish

The version folder is published as it is, as exported files. `static.myx.nz` and `cdn.myx.co.nz` pull them on deploy and need no source of this project. The export is not declared yet.
