---
name: blood
description: Develop, review and test nP’s Blood libraries under blood/. Use for .blood source files, package and workspace manifests, and Blood compiler diagnostics.
---
<!-- Modified: 2026-12-31 -->

# Blood libraries in nP

Read and follow the official skill at `~/.blood/default/share/skill/SKILL.md`.
Resolve its relative references from that skill’s directory. If the file is
missing, check `blood guide list` for available local guidance and report
the missing skill.

Follow the [Blood library development plan](../../../developmentDocs/planning/bloodLibraries.md)
for numerical conventions and verification. The workspace and four packages
are already initialized. Check the current manifests before changing dependencies.

After authorized code or manifest edits, run `blood check` and `blood test`
from the repository’s `blood/` directory. For read-only reviews, avoid these
commands because they synchronize state on disk.
