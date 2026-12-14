<!-- Modified: 2026-12-14 -->

# Local nPort language model

This is future work. The owner wants to wait until nPort is ready and will
start a new Codex session when it is time to begin.

## What the engineer gets

An engineer describes a circuit and its analysis in plain English. A small
model trained for nPort runs locally in Node.js on the Chromebook and writes
a readable, runnable nPort file to disk. A browser example should be a plain
HTML file that loads the matching `nP.js`. The model runs while creating the
file. nPort performs the electrical analysis and draws the schematic when the
engineer opens it.

The nP repository is the intended home for the JavaScript trainer, the
reference and example dataset, tokenizer, trained checkpoint, and Node.js runtime.
The included checkpoint should let the engineer use the assistant immediately.
The target is Node.js on the Chromebook, with JavaScript for the trainer and
runtime. WebLLM was ruled out.

## Training source

Use the complete nPort API reference published through VitePress and a
reviewed selection of runnable HTML from `examples/`. The reference can span several pages. It should specify each
public API's signatures, argument forms, defaults, units, input constraints,
return values, and output formats.

For network analysis, cover both `nodal()` and `cascade()`. Show how to request
each analysis, what works for each port count, and which `network.out()`
selectors produce tables for `lineTable()`. Include complete runnable nPort
files paired with the plain-English engineering requests they answer.

Pair the plain-English `<!-- Request: ... -->` in each selected file with its
complete HTML, removing the request comment from the answer. Check the circuit,
units, output and rendering against the request and matching nP.js first.
Keep the index, generated symbol gallery, archived code, debugging fixtures
and unreviewed pages out of training. Split related variants together, including
routed and shape versions and any duplicates in the reference.

Use the reference for the matching nPort version. Source code, tests,
development notes, agent guides, and harnesses can help verify the reference
and evaluate generated code.

## Offline training and evaluation

Training must take place offline. Stage the trainer, any dependencies, the
reference dataset, and the tokenizer locally before disconnecting. Verify
with the network disabled that a short run saves a checkpoint, resumes from
it, and can generate a file locally.

Keep entire circuit families or topologies out of the training set for
evaluation. Run generated files against the matching nPort version and
check the requested connections, component values, units, and analysis
results. Check the rendered schematic when the request includes one.

## Starting estimates

Count tokens from the reference and selected example pairs using the selected
tokenizer. At the time of the discussion the Chromebook had Node.js 20, an
Intel Core i3-1215U, and about 2.4 GB of available RAM. Recheck these figures
before choosing a model.

A small proof of concept should come first. [tinygpt](https://github.com/ellyseum/tinygpt)
is a plain JavaScript trainer for a roughly 214,000-parameter model.
[Homemade GPT JS](https://github.com/trekhleb/homemade-gpt-js) has a configurable
Node.js training example built on TensorFlow.js. Neither has been benchmarked
on this Chromebook. The discussed 20–50 million parameter experiment would
use roughly 20–50 MB for 8-bit weights, plus tokenizer and other files. That
range is a candidate for testing. Decide model size and training approach
using measured training speed, memory use, and accuracy on held-out circuits.

## Handoff for the next Codex session

Start at the nP repository root and give Codex this prompt when ready:

> Read the root AGENTS.md and llm/README.md. Help me start the nPort model
> experiment. Verify the complete VitePress API reference against the current
> nPort release and review the request-and-code pairs in examples/.
> Combine the two sources, remove duplicates, choose held-out circuit families,
> and count tokens.
> Run a short offline training and checkpoint test on this Chromebook.
> Measure speed and memory before proposing a full run. Use the generated
> nPort files and their results to judge whether it works.

Use this README as the handoff. Consider adding an `AGENTS.md` when
`llm/` has contributor conventions of its own, or a `SKILL.md` when
training and evaluation are repeatable enough to document as a workflow.
