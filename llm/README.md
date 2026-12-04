<!-- Modified: 2026-12-03 -->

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

The nP repository is the intended home for the JavaScript trainer, training
examples, tokenizer, trained checkpoint, and Node.js runtime. The included
checkpoint should let the engineer use the assistant immediately. The target
is Node.js on the Chromebook, with JavaScript for the trainer and runtime.
WebLLM was ruled out.

## Offline training and evaluation

Training must take place offline. Stage the trainer, any dependencies, the
dataset, and the tokenizer locally before disconnecting. If the chosen
approach starts from pretrained weights, stage those locally too. Verify
with the network disabled that a short run saves a checkpoint, resumes from
it, and can generate a file locally.

Use the current nPort source and tests to verify API behavior. Use the
[Node.js agent guide](../nP-agents/nodejs/AGENTS.md), the
[HTML agent guide](../nP-agents/html/AGENTS.md), and the
[schematic gallery](../dev/schematicGallery.html) to find examples and
conventions. Build training pairs from engineering requests and verified
nPort code. Keep entire circuit families or topologies out of the training
set for evaluation. Run generated files against the matching nPort version
and check the requested connections, component values, units, and analysis
results. Check the rendered schematic when the request includes one.

## Starting estimates

The December 2026 inventory found about 4.33 million characters across 544
source, test, documentation, and example files. That is about 4.33 million
character tokens or an estimated 1.1 million subword tokens. The eventual
request-and-code dataset will have its own token count. At the time of the
discussion the Chromebook had Node.js 20, an Intel Core i3-1215U, and about
2.4 GB of available RAM. Recheck these figures before choosing a model.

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
> experiment. Confirm the current nPort APIs, pick a narrow set of circuit
> requests and held-out cases, and establish a short offline training and
> checkpoint test on this Chromebook. Measure speed and memory before
> proposing a full run. Use the generated nPort files and their results to
> judge whether it works.

Use this README as the handoff. Consider adding an `AGENTS.md` when
`llm/` has contributor conventions of its own, or a `SKILL.md` when
training and evaluation are repeatable enough to document as a workflow.
