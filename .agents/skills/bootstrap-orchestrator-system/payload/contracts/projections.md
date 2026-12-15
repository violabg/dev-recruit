# Design projections

Lab-authored contract, derived from the captured `get_design_snapshot`, `get_design_document` and the 3.3.0 design artifact and instructions (`design_implementation_operation` has no capture). The runtime implements it in `runtime/lib/projections.mjs` and `runtime/lib/render.mjs`, and builds every projection from `design.json` on each call so no reader ever sees a stale view.

The served operation and the implementation ledger are defined in `contracts/design-model.md` (`#implementation-loop`). `get_design_verification` was removed upstream in build 3.3.0.0; the design verifier reads the design through `#capability:design-obligations`, `#capability:design-snapshot` and `#capability:design-checks`.

## snapshot

`#capability:design-snapshot` — arguments `sessionId`, `jobId`. A compact markdown projection of the whole design, one item per line, ids preserved:

```text
# Design snapshot — <title or designId>
status: Draft | plan: ... | approved: ... | title: ...

## Overview       - current codebase: ... / - gaps: ...
## Obligations    - O1 | requirement | <behavior> | class: ... | boundaries: ... | source: ...
## Contracts      - CT1 | file: ... | breaking change: D1 | signature: ... | realized by: IM1
## Public APIs    - API1 | POST /path | auth: ... | queryString: ... | request: ... | responses: ... | realized by: IM1
## Filesystem     - FS1 | modified | <path> | module: ... | reason: ... | change: ... | impact: ...
## Operations     - IM1 | production | batch: production | <operation> | status: ... | dependsOn: ... | files: ... | implements: O1 | contracts: CT1 | apis: API1 | knowledge files: 6, 7 | realizes: D1 | instructions: ... | branch/negative/exception arms
                    (a Testing operation adds "| test type: Unit" and "| parent: IM1" when nested, a destructive one "| destructive" after its batch,
                     and an empty knowledge list with an exemption "| no knowledge: <reason>")
## Decisions      - D1 | knowledgebase | highlight: false | topic: ... | question: ... | realized by: IM1 | options: D1.1 (chosen): ... || D1.2: ...
## History        - IT1 | closed | request: ... | created: ... | closed: ... | files: added <path>; modified <path> | verifications: ... | blocks: ... | notes: ...
## Coverage       - obligations 20/20
```

Legacy `## File references` and `## Knowledge references` sections are emitted only when a pre-3.3.0 stored design carries rows in them.

Optional arguments `section` and `ids` (Lab-authored) answer part of the snapshot: `section` names one section or a comma-separated list (`Operations`), `ids` names rows by their first field (`IM3,CT1`, an array in JSON), and both together select within the section. An id that is missing is listed in a `Not found:` line; an unknown section, or a selection that finds no row, refuses. Section names ignore case, spaces and punctuation (`publicapis`, `Public APIs`), and table aliases (`apis`, `files`) are accepted.

Three more optional arguments combine with `section` and `ids` in this order (Lab-authored):

- `fields` keeps, of each row, its id and the fields named (`instructions`, `files`, `signature`, `change`). Rows with none of the fields are left out; when none is left the call refuses.
- `grep` keeps rows containing a text (case-insensitive, white-space-normalized), answering `- <id> | <n> matches | …<80 chars before/after each of first five>…`.
- `brief: true` cuts each row to its first 200 characters.

The call for a later part repeats the whole selection. On a job with no design (`FAST_IMPLEMENTATION`, `DOCUMENTATION`), the snapshot says the job has no design artifact. A long snapshot is served in parts (`part`, `revision`, `contracts/workflow-loop.md`, Parts) starting at a section heading or an item.

Lab-authored: a call with no selection and no `part`, on a design too long for one part, answers an index instead of part 1: the two header lines, each section with its row count, first and last id and size, the coverage, and the calls that read the whole design (`--part 1`), one section or a few items.

## document

`#capability:design-document` — arguments `sessionId`, `jobId`. Render `design.html` and answer:

```text
Design document (<status>): <absolute path>
```

`<status>` is `Draft`, `Approved`, or `Approved, modified after approval`. Parse the path out of the line.

`design.html` is one self-contained file: `runtime/assets/design-review.html` with the design, check results, resolved catalogue `knowledgeFiles`, batches and server-derived `operationTree` inlined as JSON, rendered client-side. The URL fragment names the section or row shown, preserving scroll position per fragment and opening any collapsed `<details>` ancestor when navigating to a nested card. Sections: Overview, Decisions (with `Highlight` toggle and source filter chips — Breaking changes, Knowledge base, Contracts, Requirements, Codebase, Internal reasoning — defaulting to no chip active = all shown), Implementation plan (hierarchical tree nesting child/Testing operations collapsed inside their parent Production operation; each operation card folds to its head with Expand all / Collapse all, markdown-rendered instructions, collapsible Edge cases and collapsible References with `knowledgeFileIds`), Filesystem (tree with Operations linked per file and in the file modal), Contracts (breaking-change internal contracts with `breakingChangeDecision` and public APIs with `queryString`, markdown-rendered), Obligations, History, Checks (legacy File references and Knowledge references appear in the header only for pre-3.3.0 designs that carry them). The layout is the Lab's own (maintainer decision, 2026-10-24); the 3.3.0 data model and features were adopted into the Lab template on 2026-12-15.
