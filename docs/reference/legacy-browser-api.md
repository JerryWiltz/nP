<!-- Modified: 2026-12-06 -->
# Legacy browser API

These exports support older nPort HTML pages that managed their own editor, Run button, and output elements. They work with the page's `document`. The editor helpers use a separately loaded global `CodeMirror` with a `fromTextArea()` method.

| API | Required page elements and behavior | Return value |
| --- | --- | --- |
| `nP.callCodemirror(textAreaId)` | Pass the ID of an existing `<textarea>` as a string, without `#`. Calls `CodeMirror.fromTextArea()` with line numbering enabled and stores the resulting editor in `nP.editor`. | `undefined` |
| `nP.editor` | Holds the editor created by the most recent `callCodemirror()` call. It is `undefined` before initialization. `run()` reads the editor through `getValue()`. | Editor object or `undefined` |
| `nP.runButton(buttonId)` | Pass the ID of an existing button or other clickable element as a string, without `#`. Adds a click listener that calls `run()`. | `undefined` |
| `nP.run()` | Requires an initialized editor and a document `<head>`. Removes every element with the CSS class `remove`, then schedules the editor text to run in the current page by appending an inline `<script id="circuit">` to the head. The timer requests a 100 ms delay. | `undefined` |
| `nP.getCircuitTitle()` | Copies the HTML inside the element with ID `circuitTitle` into the first element with class `circuitTitle`. Both elements must exist. | `undefined` |
| `nP.bodyWidth()` | Reads the first `<body>` element's `clientWidth`. Call after the body exists. | Width in CSS pixels |

For the current workflow, run a standalone HTML file or paste its JavaScript into the site's REPL. See [Run an example](./index.md#run-an-example).
