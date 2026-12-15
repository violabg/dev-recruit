# Design checks

Lab-authored contract, derived from the captured `get_design_checks` responses (including build 3.3.0.0 run 9) and the rules stated by the DESIGN instructions. The runtime implements it in `runtime/lib/checks.mjs`; without the runtime, apply each rule by hand to `design.json`.

The checks are facts about the artifact: references that resolve, realized obligations, contracts, APIs and decisions, breaking-change linkage, operation hierarchy and an executable plan. They never judge whether the design realizes R — that is the orchestrator's adversarial review.

`#capability:design-checks` — arguments `sessionId`, `jobId`. Response:

```json
{ "errors": [ { "rule": "<slug>", "element": "<id>", "detail": "<text>" } ],
  "warnings": [ ... ],
  "coverage": { "obligationsTotal": 0, "obligationsRealized": 0 } }
```

Findings that differ only in the element they name are one row, whose `element` lists them all (`O1, O2`) and whose `detail` says `<element>` in their place (Lab-authored). A captured detail names no element, so it stays as it is when rows merge. The same applies to the findings of `#capability:design-approve`.

The part-writes run no full check: call `#capability:design-checks` after them. The design can be presented for approval only when `errors` is empty. Warnings never block approval. The answer is lined JSON, and a long one is served from a stored copy (`contracts/workflow-loop.md`, Stored responses).

## Errors

| Rule | Reported when |
| --- | --- |
| `operation-reference-unknown` | an operation's `refObligations`, `refContracts`, `refApis` (or legacy `fileReferences` / `knowledgeReferences`) names a row that does not exist |
| `operation-without-source` | an operation sets a `source` other than `Design` without a `sourceRef`; detail `the operation comes from an external source but does not cite it: an external step with no source is an invention` (captured on 3.0.4 run 6) |
| `operation-dependency-unknown` | `dependsOn` names an operation that does not exist |
| `operation-dependency-order` | `dependsOn` names the operation itself or one scheduled after it |
| `operation-parent-misplaced` | an operation whose `kind` is not `Testing` declares `parentOperationId` (Lab-authored slug from 3.3.0 hierarchy rules) |
| `operation-parent-invalid` | a `Testing` operation declares `parentOperationId` that does not reference an existing `Production` operation (Lab-authored slug from 3.3.0 hierarchy rules) |
| `obligation-not-realized` | operations exist and no operation lists an obligation in `refObligations`; detail `no operation of the plan realizes this obligation of R` |
| `contract-without-breaking-change-decision` | an internal contract (`CT#`) does not declare `breakingChangeDecision` referencing an existing decision with `source: "BreakingChange"` (captured on 3.3.0 run 9) |
| `contract-not-realized` | operations exist and no operation lists a contract in `refContracts` |
| `api-not-realized` | operations exist and no operation lists a public API in `refApis` |
| `contract-file-undeclared` | the filesystem has rows and a contract is hosted in a `file` none of them declares |
| `decision-chosen-count` | a decision does not have exactly one chosen option |
| `decision-realized-unknown` | an operation's `realizes` names a decision that does not exist |
| `decision-not-realized` | operations exist and no operation cites a decision that is not highlighted in `realizes` |
| `file-without-operation` | operations exist and a filesystem row's path is listed by no operation |
| `testing-operation-without-type` | a `Testing` operation declares no `testType` |
| `testing-operations` | two `Testing` operations under the same parent (or both at root) declare the same `testType`; reported on the second (scoped per parent on 3.3.0, where each production operation carries its own nested test operations) |
| `operation-test-type-misplaced` | an operation of another kind declares a `testType` |

`contract-without-breaking-change-decision`, `decision-not-realized`, `file-without-operation`, `obligation-not-realized`, `operation-without-source` and `operation-without-obligations` are captured slugs. The other slugs are Lab-authored.

A highlighted decision (`highlight: true`, or legacy `blocking: true`) is exempt from `decision-not-realized`. Before any operation exists, the realization rules and `file-without-operation` do not apply; before any filesystem row exists, `contract-file-undeclared` does not apply (Lab-authored).

## Warnings

| Rule | Reported when |
| --- | --- |
| `operation-without-obligations` | a `Production` operation declares no `refObligations`; detail `the operation writes code but realizes no obligation of R` (captured on 3.0.4 and 3.3.0 run 9; limited to `Production` is Lab-authored) |
| `operation-references-undeclared` | an operation declares neither `knowledgeFileIds` (nor legacy `knowledgeReferences`) nor `referencesExemption.knowledge` (Lab-authored) |
| `file-reference-without-detail` | legacy designs only: a file of a stored file reference has no `details` entry with both `why` and `purpose` |

## Coverage

An obligation is realized when at least one operation lists it in `refObligations`.

## Out-of-band edits

Every design operation refuses with `design-out-of-band-edit` when `design.json` no longer matches the hash of the last runtime write. Revert the manual edit, or review it and run `#capability:design-checks` with `acceptExternalEdit: "true"` to re-seal the file.
