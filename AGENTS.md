# AGENTS.md
<!-- Modified: 2026-12-31 -->

Instructions for `/home/jerrywiltz/cad-development/nP`. Use current source and tests for API behavior; keep detailed engineering explanations in `developmentDocs/`.

## Instruction scope and discovery

- Before working on a target, read the applicable instruction file in every ancestor directory from the repository root through the target's directory, in that order. Include intermediate directories even when there is no instruction file beside the target. For example, `src/np-nport/src/transistors/bjt/NPN.js` inherits this file and `src/np-nport/src/transistors/AGENTS.md`.
- In each directory, use `AGENTS.override.md` when present; otherwise use `AGENTS.md`. More specific instructions refine ancestor instructions within their subtree. Explicit user instructions and tool permissions still take precedence.
- Repeat this discovery when work moves to another subtree or an instruction file changes. A session started at the repository root must not assume deeper instructions were automatically loaded. Read explicitly referenced instructions outside the target's ancestor chain when the task requires them.
- Automatic instruction loading may truncate large files or a combined instruction chain. Explicitly read any incomplete instruction file in consecutive, bounded ranges until its end; retrieve omitted ranges when tool output is truncated. Reuse a complete reading while the file remains unchanged.

## Repo shorthands

Treat these as user-message shorthands when they reach the agent as text; they are not built-in Codex CLI commands. The `--` prefix avoids the CLI's `/` command menu.

- `--man`: List the repo shorthands in this section.
- `--stop`: Enter a persistent read-only state. Do not create, edit, move,
  rename, or delete files, or stage, commit, push, or deploy changes. Read-only
  inspection and discussion may continue. Stay stopped until an exact `--start`
  message.
- `--start`: Recognize this shorthand only when the entire user message is
  exactly `--start`, with no other text. End the `--stop` state and resume
  previously requested file changes. Mentions of `--start` within other
  messages, including requests to edit or proceed, do not resume changes. This
  shorthand does not authorize staging, committing, pushing, or deployment.
- `--screen`: Find and open the latest screenshot in `/mnt/chromeos/MyFiles/Downloads`, then report what it shows.
- `--svg <name>`: Find the intended canonical SVG under `schematics/symbols/`, allowing for misspellings and capitalization differences. Report the resolved path and show its full SVG source. If multiple symbols remain plausible, list the candidates and ask which one the user means.

## Before working

- Confirm the repository root with `git rev-parse --show-toplevel`, inspect `git status --short` and recent commits, and preserve existing changes.
- Before writing, verify each target is inside the current root. Prefer relative paths. Report and validate any absolute write target. Do not create missing parent directories for an absolute target without approval.
- `/home/jerrywiltz/nP` is a former, non-writable repo path. Check `/home/jerrywiltz/workspace-admin/logs/maintenance-log.md` when a former path is involved; never recreate it.
- The user is working from an Acer Chromebook Plus 515.
- ChromeOS downloads are under `/mnt/chromeos/MyFiles/Downloads` and may not appear under `~/Downloads`.
- Do not open Chromium unless the user asks. For browser checks, use another browser when suitable or report what remains visually unverified.

## Project map and workflow

- `src/index.js` exports nP. Subpackage entry points are `src/np-*/index.js`; Rollup produces the tracked bundles in `dist/`.
- `src/np-nport/` owns RF components and networks; `src/np-math/` owns complex, matrix, and FFT math; `src/np-digital/` owns waveform, mod, and demod; `src/np-global/` owns analysis settings; `src/np-chart/` owns charts and tables; `src/np-misc/` owns browser helpers.
- RF examples should show this order: set frequencies, create components, combine them, call `.out(...)`, then plot or tabulate. Use `nP.nodal()` for arbitrary multiport wiring and `cas()` or `nP.cascade()` for two-port cascades.
- Set `global.fList` before ordinary RF components. Components may accept an options-level `fList`; all components in one network need matching frequency rows. Digital examples set the required time or frequency grid before `mod()` and create dependent components afterward.
- Preserve public exports and aliases unless the user requests a breaking change. Update consumers, examples, tests, and `developmentDocs/components/constructorCatalog.md` when changing an n-port constructor, method, public math helper, or low-pass prototype generator.

## Repository skills

- Use [add-semiconductor](.agents/skills/add-semiconductor/SKILL.md) for semiconductor constructor, equation-family and model-record implementation work. Invoke it as `$add-semiconductor`; it complements the applicable directory instructions and does not change task authorization.
- Use [validate-device-model](.agents/skills/validate-device-model/SKILL.md) for semiconductor equation, parameter, simulator and measured-data accuracy investigations.
- Use [develop-schematics](.agents/skills/develop-schematics/SKILL.md) for canonical symbols, reusable circuit shapes, static schematics and shared layout/rendering work.
- Use [maintain-np-agents](.agents/skills/maintain-np-agents/SKILL.md) for shipped environment-guide maintenance and managed-copy synchronization.
- Use [blood](.agents/skills/blood/SKILL.md) for Blood library development, testing and compiler diagnostics under `blood/`. Invoke it explicitly with `$blood`.
- Use [check-javascript](.agents/skills/check-javascript/SKILL.md) for JavaScript correctness audits and requested bug fixes. Audits remain read-only unless fixes are requested. Invoke any skill with `$` followed by its name; all preserve the applicable task scope and authorization.

## Shipped nP agents

- Agent maintenance is required for every new feature or change to public nP behavior. Update all applicable `nP-agents/html/AGENTS.md`, `nP-agents/obsidian/AGENTS.md`, `nP-agents/nodejs/AGENTS.md` and `nP-agents/websites/AGENTS.md` in the same work as the implementation.
- Keep signatures, defaults, units, terminal order, result formats, model assumptions and limitations aligned with current behavior. Update affected embedded examples and verify runnable snippets in the relevant environment. Distinguish capabilities of each environment and its supplied or pinned bundle; do not promise unavailable APIs.
- Each shipped agent must remain self-contained for use outside this repository, without repository links or required parent/shared instructions. Preserve minimal deliverables and explicit, named nP steps; the primary task is code writing, with explanation and execution only when requested.
- When maintaining shipped guides, follow `nP-agents/AGENTS.md` and the contributor verification requirements. The shipped guides' execution restrictions describe ordinary circuit-writing tasks, not verification of requested guide maintenance. Keep the complete-reading instruction near the beginning of every shipped guide so it survives automatic loading limits; retain each guide's end marker.
- Update canonical agent files first, then refresh their managed distribution copies without overwriting user edits. For Obsidian, run `npm run agent:sync` and `npm run agent:check` in the `np-rf-analysis` plugin repository, then build and verify the plugin so its embedded agent matches. This does not authorize a commit, publication or deployment.
- Leave `nP-agents/online-repl/` empty until the user explicitly requests its agent.

## Data contracts

- `complex()` objects expose numeric `.x` and `.y`. `setR()` and `setI()` mutate and return `this`; arithmetic returns new objects. Some logging code checks `constructor.name === 'Complex'`.
- `matrix()` objects expose `.m`. Use numeric methods for numeric entries and `Cplx` methods for complex entries. Inversion and Gaussian solving return new objects without mutating caller-owned data; nodal analysis depends on complex matrix inversion.
- An `nPort` has `.spars` rows shaped `[frequency, s11, s12, s21, s22, ...]`, with complex S entries and a square port count. Preserve `.global` and frequency-aligned `.noise` covariance. Active models supply their own noise; passive fallback uses component temperature.
- `nPort.out(...)` returns a header row followed by numeric rows suitable for `lineChart()` and `lineTable()`. `noiseFloor` means output port 2 from input port 1 in dBm/Hz. Combined n-ports retain compatible noise, signal, and known intermodulation data.
- Chart helpers must not mutate caller-owned tables. Preserve common options and compatibility aliases unless the user requests an API migration.

## RF conventions

- Ideal constructors use uppercase-first names such as `Tlin()`, `Tclin()`, `Tee()`, `Short()`, and `Open()`. Physical microstrip constructors use lowercase names such as `mlin()` and `mclin()`. Ideal source filenames match public constructor names.
- RF constructors use `schematicPart(publicName, parameters)` for `_schematic` metadata. The symbol ID comes from the generated map based on `schematics/symbol-catalog.json`; do not duplicate an SVG filename in a constructor. Add a canonical symbol and runtime layout for new drawable constructors.
- Use `nodal()`, `cas()` and `cascade()` for public network construction and retain their connections for DC analysis. Do not introduce a separate public `circuit()` API or require a second netlist.
- Every new electrical constructor must also attach a validated immutable `_dcModel` using the shared DC helpers, with the same public terminal order, resolved SI parameters and construction context. Supply its actual DC circuit/device model; when physical DC information is absent, attach an actionable `requiresModel` reason instead of assuming an open or short. Preserve public `.dc` curve settings. New composition paths must retain child DC models and placement identity. Update the DC constructor audit and export-coverage tests; see `developmentDocs/analysis/dcAnalysis.md` and `developmentDocs/components/dcConstructorAudit.md`. Synthesis, digital, math and presentation helpers without electrical terminals do not need a DC stamp.
- `Tee()` port 1 is the common/shunt branch. A shunt branch runs from that port through its component to `Short()`. `seriesTee()` inserts a one-port as a floating series branch. Name electrical parts `r1`, `l1`, `c1`, etc., and put each `nodal()` connection on its own line.
- Coupled-line ports are clockwise from upper left: 1 upper left, 2 upper right, 3 lower right, 4 lower left. From port 1, port 2 is through, port 4 coupled, and port 3 isolated.
- Reuse constants from `src/np-nport/src/physicalConstants.js`. Physical-model options use canonical lower-camel-case SI names; `resistivity` is absolute ohm-meters. Preserve documented aliases, reject conflicting or unknown properties, and keep `.physicalModel` metadata. See `developmentDocs/components/physicalModelApi.md`.
- Preserve diode RF and DC behavior together. Biased diode models need their own noise covariance and weak nonlinear source model; see the diode-directory instructions.
- Every new semiconductor constructor with a model catalog must accept both a built-in model name and a user-supplied record through `model`. A new part using the constructor's equations must work from supplied data without registration, a rebuild or fetching provenance links. Named and supplied records must share defaults, validation and the DC/RF/noise/nonlinear construction path. Document supported parameters, units, required values, defaults and package limits; never silently borrow a built-in part's fit or ignore unsupported data. Verify equivalent records produce identical DC, RF, noise and intermodulation results, including network bias handoff, and accept plain records created in Node REPL/browser contexts. Keep existing named calls compatible. See `developmentDocs/semiconductors/customModels.md`.

## General solutions; no special-case workarounds

- Fix the shared cause of a failure. Do not make one example pass by adding component-name or node-number checks, example-specific coordinates, shape-specific corrections, or compensating spacing/alignment overrides.
- A small diff is appropriate when it solves the general problem. Minimal editing is not permission to substitute a local workaround for a missing shared capability.
- For schematic layout, shapes express topology, terminal roles and engineering organization. Shared tools must calculate placement, branch balance, alignment, clearance, routing, section exits and label space from those relationships and measured geometry. Read `src/np-chart/AGENTS.md` before layout work.
- Moving a correction into board data, symbol metadata, an option, a helper or generated output does not make it general. Do not add temporary corrective exceptions or silently preserve one as the solution.
- When existing tools cannot express the required relationship, identify the missing capability and implement the shared solution within the authorized task. Report any remaining limitation explicitly instead of disguising it with tuned constants.
- Verify a shared layout change across different circuit arrangements and component sizes, including reordered rows, renamed nodes and composition where applicable. Check connectivity, clearance and visual organization; a successful screenshot of one circuit is insufficient.
- Explain the shared rule being changed and disclose remaining manual compensation or special handling. Distinguish intended engineering conventions and documented style defaults from corrective workarounds. Do not describe a renderer as untweaked merely because it uses shared code or data-driven settings.

## Naming and editing

- Match nearby ES-module style, including extensionless relative imports. Public constructor filenames match exported function names. Use lowercase kebab-case `.test.js` names under `test/`, lowercase kebab-case script names under `scripts/`, and lower-camel-case topic names under `developmentDocs/`.
- In library code, prefer a named module-level helper over defining a function inside another function when the helper can stand on its own. Keep a local function only when it materially improves clarity or needs the enclosing state.
- Correct spelling in files otherwise being edited; preserve established API names and names such as Hammerstad/Jensen and Chebyshev. Update all active references when renaming a file.
- Add or update `Modified: YYYY-MM-DD` near the top of each intentionally edited hand-maintained file, using its native comment syntax. Do not add dates to generated output or edit files solely to update a date.
- Make minimal local edits. Do not overwrite unrelated user work or perform broad formatting changes.

## Parallel agent work

- For substantial work that the user asks to parallelize, use one lead agent for API decisions, integration, shared exports, generated bundles, and final verification.
- Divide independent work by area: RF circuits in `src/np-nport/`; signals and math in `src/np-digital/` and `src/np-math/`; presentation in `src/np-chart/`, REPL examples, and docs.
- Agree on public names and data shapes before parallel edits. Avoid simultaneous edits to the same file. Keep small or tightly coupled tasks with one agent.

## Build, verification, and deployment

- `npm run lint` checks hand-maintained source, scripts, tests and root build configurations for likely JavaScript bugs, unused bindings and overwritten assignments. Run it when changing those files; CI runs it before tests and builds. Keep formatting changes separate, and resolve findings rather than adding corrective exceptions. Rest-object destructuring may intentionally exclude fields; preserve that behavior when reviewing unused bindings.
- `npm run check:equations` separately audits selected semiconductor expressions, Taylor derivatives and explicit SI dimensions with math.js. The Taylor polynomial issue is fixed; legacy diode clamp derivatives still fail. See `developmentDocs/analysis/equationAudit.md`. Preserve failing evidence, and update paired expressions, units and sampled domains when equations change. This audit is not a measured-device validation or a CI gate.
- `npm test` runs Node tests. `npm run build` updates tracked browser, ESM, and CommonJS bundles after exported source changes. `npm run build:plugin` updates the separately maintained plugin bundle only when needed.
- `npm run docs:build` verifies documentation. `docs/.vitepress/dist/` is generated and ignored; do not add it to the source branch. `npm run docs:dev` is the user's local viewer.
- Use the narrowest meaningful test. For chart or DOM changes, check a browser harness under `examples/` when visual behavior matters, respecting the Chromium preference above. For RF/math changes, compare known values. For docs examples, verify changed runnable snippets.
- The browser bundle is tracked in `dist/` and copied to `docs/public/nP.js` for the REPL. Keep them aligned when browser behavior changes. Do not rebuild generated files when the user requests source-only changes.
- `npm run deploy` builds and force-pushes `gh-pages`; run it only with user authorization. Keep `package.json` and `src/np-chart/src/version.js` synchronized for version bumps.
- Do not commit `node_modules/`, browser binaries, logs, temporary verification pages, or generated docs output. Working HTML belongs in `examples/`. See `examples/AGENTS.md` and run `npm run dev:gallery` to refresh the searchable index. Companion notes and test fixtures remain in `dev/`.
