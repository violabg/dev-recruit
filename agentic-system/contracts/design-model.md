# Design model

Lab-authored contract, derived from the captured design tools, the reference design artifact and the 3.0.3 design artifact and instructions (the implementation loop's serve and close have no tool capture). The runtime implements it in `runtime/lib/design.mjs`, `runtime/lib/plan.mjs` and `runtime/lib/design-store.mjs`. The runtime validates requests against `runtime/assets/design-requests.schema.json`; no command serves it, because upstream removed that tool. The argument descriptions of an operation are its section here, which `<token> --help` prints.

A DESIGN job produces one design. FAST_IMPLEMENTATION and DOCUMENTATION jobs have none, unless started on an existing design (`contracts/workflow-loop.md`, job-activate). A design lives in `sessions/<sessionId>/designs/<designId>/`:

| File | What it is |
| --- | --- |
| `design.json` | the structured design (this contract) |
| `design.integrity.json` | the hash of the last runtime write; a mismatch means `design.json` was edited outside the runtime |
| `design.html` | the review document, regenerated on every write |
| `iterations/IT<n>.snapshot.json` | the workspace snapshot taken when an iteration opens |

## Model

```json
{
  "schemaVersion": 3, "sessionId": "...", "designId": "...", "originJobId": "...",
  "status": "Draft | Approved", "approvedAt": null, "planName": null, "planDescription": null,
  "modifiedAfterApproval": false, "createdAt": "...", "updatedAt": "...",
  "counters": { "obligation": 0, "contract": 0, "api": 0, "pathFile": 0,
                "operation": 0, "decision": 0, "fileReference": 0, "iteration": 0 },
  "obligations": [ { "id": "O1", "origin": "Requirement | Developer", "behavior": "...", "class": "...",
                     "boundaries": "...", "sourceRef": "..." } ],
  "overview": { "currentState": "...", "gaps": "..." },
  "decisions": [ { "id": "D1", "topic": "...", "question": "...",
                   "source": "Requirements | Codebase | InternalReasoning | BreakingChange | KnowledgeBase | Contracts",
                   "highlight": false,
                   "options": [ { "id": "D1.1", "text": "...", "chosen": true } ] } ],
  "path": { "title": "...", "generator": "orchestrator",
            "contracts": [ { "id": "CT1", "file": "...", "signature": "...", "breakingChangeDecision": "D1" } ],
            "apis": [ { "id": "API1", "method": "POST", "path": "/...", "auth": "...", "queryString": "...",
                        "request": "...", "responses": [ { "status": "201", "description": "...", "body": "..." } ] } ],
            "filesystem": { "files": [ { "id": "FS1", "path": "...", "status": "Added | Modified | Deleted",
                                         "module": "...", "reason": "...", "change": "...", "impact": "..." } ] },
            "operations": [ { "id": "IM1", "operation": "...", "kind": "Production | Documentation | Testing",
                              "parentOperationId": "null | IM# (Testing only, parent must be Production)",
                              "testType": "Unit | Integration | E2E | Harness (Testing only)",
                              "instructions": "...", "dependsOn": ["IM0"], "files": [],
                              "refObligations": ["O1"], "refContracts": ["CT1"], "refApis": ["API1"],
                              "knowledgeFileIds": [6, 7],
                              "referencesExemption": { "knowledge": "..." },
                              "realizes": ["D1"], "source": "Design", "sourceRef": "...",
                              "hasDestructiveSideEffects": false,
                              "branches": [], "negatives": [], "exceptions": [],
                              "implementationStatus": "null | InProgress | Implemented | Completed" } ] },
  "servedOperation": null,
  "iterations": [ { "id": "IT1", "request": "...", "workspacePath": "...", "createdAt": "...", "closedAt": null,
                    "status": "Open | Closed", "files": [ { "path": "...", "change": "Added", "detail": null } ],
                    "verifications": [], "blocks": [], "notes": "" } ],
  "history": [ { "at": "...", "action": "...", "summary": "..." } ]
}
```

A design written before 3.0.3 may still hold obligation `elements`, `openPoints`, `refElements`, `path.requirementRef`, contract `confidence`/`evidence` and the operation kinds `Code`, `NotCode`, `Commands` and `Build`. The runtime keeps them as stored and no longer reads them, except the old kinds (see implementation-loop).

**Identity.** The runtime assigns every id from `counters`, in order, and never renumbers or reuses one. Persisted references are prefixed (`IM1`, `O1`, `CT1`); the section writes take cardinal numbers and convert them.

**Validation.** A payload with an unknown property is refused and nothing is applied. Every design operation takes `sessionId`, `jobId` and `request`. A request field sent beside them (`--operation Read`, or a flat JSON object) is read as that field of the request, and a field sent in both places is refused. Error paths are absolute: `/request/operation`, `/request/rows/0/<field>`. Lab-authored: the captured server leaves the flat form and the paths unspecified, and agents that sent a flat `Read` spent a turn on the refusal the runtime gave before.

**Ids.** A session id, a job id and a design id match `^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$`. Lab-authored: the captured format has no hyphen, and agents proposed `work-item-11` in two of three measured runs; the first character is never a hyphen, so an id is never read as a flag. `planName` keeps the captured format.

## edits

Lab-authored; the captured tools have no such argument. Every design write that updates stored text takes `edit` beside `request`: `#capability:design-obligations`, `#capability:design-decisions`, `#capability:design-overview`, `#capability:design-contract-update`, `#capability:design-filesystem-update` and `#capability:design-operation-update`.

```json
{ "sessionId": "...", "jobId": "...",
  "edit": [ { "id": "IM2", "field": "instructions", "from": "the text to find", "to": "the text that replaces it" } ] }
```

An edit changes text inside one field of a stored row, so a correction to long instructions sends the sentence and not the field. `edit` is one edit or a list.

- `id` is the row as the design shows it (`IM2`, `CT1`, `D3`). A bare number is read as the row of a command with one table (`2` is `IM2` on `design-operation-update`); `design-contract-update` needs `CT#` or `API#`, and `design-overview` takes no id.
- `field` is a text field of the row, by its name in the request schema; a nested one is a path (`options[0].text`). An id, a list and a field with fixed values are not edited: they change with an update.
- `from` must occur exactly once in the field; `all: true` replaces every occurrence. Any run of white space in `from` matches any run of white space in the field, so text quoted from a one-line snapshot row finds stored line breaks.
- The call is all or nothing and carries no `request`. A rejected edit is listed as `{ "path": "edit[0]", "message": "..." }` and none is applied. A row of another command is refused with its owner.

Response: `{"edited": ["IM2.instructions"]}`. Measured before it existed: one run spent 26 turns writing and repairing find-and-replace scripts over its own payload files to change sentences in two 10 KB fields.

## kept-requests

Lab-authored. A design write is applied whole or not at all, as captured (a foreign `header` block is the exception of the section writes), so a refused request used to be sent again in full: in one measured run five refusals cost about 55,000 output tokens of resent payloads. A refused design write of 600 bytes or more is kept for a day (`<cache root>/requests/<id>.json`) and its refusal carries `kept`: the draft id and the call that corrects it. A smaller request is cheaper to send again and is not kept.

```json
{ "sessionId": "...", "jobId": "...", "draft": "3f9a2c1d0b7e",
  "move": { "apis": "add.apis" }, "set": { "add.files[2].status": "Added" }, "drop": ["add.contracts"] }
```

The call names the draft and carries only the correction, with the paths the refusal reported (`add.contracts[0].premortem`, `/request/rows/3/elements`; a leading `request` is optional):

| Argument | Effect on the kept request |
| --- | --- |
| `move` | `{ "<from>": "<to>" }`: a value sent in the wrong place. Onto a list it is appended, onto an object merged. |
| `set` | `{ "<path>": <value> }`: a new value at a path. |
| `drop` | `["<path>"]`: a value to remove; elements of one list are removed from the last, so each index names the element the refusal named. |
| `replace` | `[{ "from", "to" }]`: text of a payload that was not valid JSON, each found exactly once, applied before it is parsed. |

The kept request with the correction applied is validated and applied as one whole request, all or nothing, exactly as if it had been sent that way; a correction that leaves it invalid is refused and keeps the new form as a new draft when it is large enough. A draft of another command, an unknown draft and a path that names nothing are refused. The CLI keeps a `--json` payload that is not valid JSON the same way and names the place of the error (`near: …`), so it is repaired with `replace` (`runtime/lib/kept.mjs`).

## row-writes

`#capability:design-obligations`, `#capability:design-decisions` — arguments `sessionId`, `jobId`, `request`:

```json
{ "operation": "Add | Read | Update | Delete", "rows": [ ... ], "ids": [ "O1" ] }
```

| Operation | Effect | Response |
| --- | --- | --- |
| `Add` | rows carry no id; the runtime assigns the next id | `{"added": ["O1", "O2"]}` |
| `Read` | `ids` selects rows; empty `ids` reads all | a JSON array of the rows, each with its `id`, one row per line |
| `Update` | each row names its `id`; only the fields sent change | `{"updated": ["O1"]}` |
| `Delete` | removes the rows named by `ids` | `{"deleted": ["O1"]}` |

`#capability:design-obligations` with `Read` also takes a top-level `outline: true` beside `request` (Lab-authored): the answer is one line per obligation, `O1: <its claim on one line>`. It is refused on any other operation and on any other table.

Table rules:

- **Obligations.** One closed claim each: `behavior`, `class`, `boundaries`, `sourceRef`. `origin` defaults to `Requirement`. No `elements` member.
- **Decisions.** Options get `D#.1`, `D#.2`, ... in the order sent. Exactly one option is chosen: on `Update`, the option sent with `chosen: true` becomes the only chosen one, every option keeps its id, and a new option without id is appended. `highlight` is honoured on `Add`. `source` accepts six values (captured on 3.3.0 run 9): `InternalReasoning`, `Codebase`, `Requirements`, `BreakingChange`, `KnowledgeBase`, `Contracts`. A decision carries no link to its operations: an operation cites it in `realizes`. `blocking`, its 3.0.0 name, still reads as `highlight` on legacy stored designs.

## overview

`#capability:design-overview` — arguments `sessionId`, `jobId`, `request: { currentState, gaps }` (or `{ "operation": "Read" }`). Written after all operations are defined, as their final synthesis: the current state of the codebase and the gaps the design closes.

Response: `{"status": "Draft", "currentState": true, "gaps": true}`.

## part-writes

On build 3.3.0.0, ten granular part-write tools replace the retired bulk section-write tools (`design_contracts`, `design_fileSystem`, `design_operations`, `design_fileReferences`, `design_knowledge_references`). Every write is all-or-nothing and takes a lock shared between runtime processes (`<runtime root>/.design-lock`, broken after 120 seconds when a process died holding it).

### Contracts and public APIs

`#capability:design-contract-add` — `request: { header?, contracts?: [{ id, file, signature, breakingChangeDecision }], apis?: [{ id, method, path, auth, queryString, request, responses }] }`. Sets optional `header` (`title`, `generator`) and adds new contracts (`CT#`) and APIs (`API#`) by cardinal `id`. Duplicate/existing id refuses the whole call. Response: `{"status":"added","designStatus":"Draft","added":["CT1"],"patched":[],"deleted":[],"errors":[],"warnings":[]}` (or `status: "error"` with `errors` on refusal, exit code 1).

`#capability:design-contract-update` — `request: { header?, contracts?: [...], apis?: [...] }` (plus Lab-authored `edit` beside `request`). Patches existing contracts/APIs by cardinal `id`; several patches per id are allowed. Missing id refuses with `contracts[0]: CT999 does not exist.`. Response: `{"status":"updated",...,"patched":[...]}`.

`#capability:design-contract-delete` — `request: { contracts?: [1], apis?: [1] }`. Deletes contracts and public APIs by cardinal id. Response: `{"status":"deleted",...,"deleted":["CT1"]}`.

### Filesystem

`#capability:design-filesystem-add` — `request: { files: [{ id, path, status, module, reason, change, impact }] }`. Adds new filesystem entries (`FS#`). A row whose `path` repeats an existing entry merges into it and reports its id in `merged` instead of creating a new cardinal id. Response: `{"status":"added","designStatus":"Draft","added":["FS1"],"merged":[],"patched":[],"deleted":[],"errors":[],"warnings":[]}`.

`#capability:design-filesystem-update` — `request: { files: [{ id, ... }] }` (plus Lab-authored `edit` beside `request`). Patches existing entries by cardinal `id`; several patches per id allowed. Missing id refuses with `files[0]: FS999 does not exist.`.

`#capability:design-filesystem-delete` — `request: { files: [1] }`. Deletes filesystem entries by cardinal id.

### Operations

`#capability:design-operation-create` — creates one operation (`IM#`) per call, linking all references in the same invocation: `id` (positive cardinal), `operation`, `kind` (`Production | Documentation | Testing`), `parentOperationId` (cardinal id of a parent `Production` operation, `Testing` only; `null`/`0` for root), `testType` (`Unit | Integration | E2E | Harness`), `instructions`, `dependsOn[]` (cardinals → `IM#`), `files[]`, `refObligations[]` (cardinals → `O#`), `refContracts[]` (cardinals → `CT#`), `refApis[]` (cardinals → `API#`), `knowledgeFileIds[]` (catalogue fileIds validated against the current index), `referencesExemption` (`{ knowledge }`), `realizes[]` (`D#`), `source`, `sourceRef`, `hasDestructiveSideEffects`, `branches[]`, `negatives[]`, `exceptions[]`, `order[]` (permutation of resulting cardinal ids). Any unresolved reference refuses the whole call. Response: `{"status":"created","designStatus":"Draft","operationId":"IM1","errors":[],"warnings":[],"coverage":{"obligationsTotal":20,"obligationsRealized":15}}`.

`#capability:design-operation-update` — updates one operation by positive cardinal `operationId` (non-cardinal refused before lookup with `design_operation_update: operationId must be a positive cardinal number (1, 2, 3, ...)`). Supports scalar field updates, `parentOperationId` (`0`/`null` detaches; changing `kind` away from `Testing` requires clearing an existing parent), `instructions` or `instructionsPatch` (`[{ oldText, newText }]`), add/remove delta objects (`{ toAdd, toRemove }`) for `dependsOn`, `files`, `refObligations`, `refContracts`, `refApis`, `knowledgeFileIds`, `realizes`, full replacements for `branches`/`negatives`/`exceptions`, `order` permutation, plus Lab-authored `edit` beside `request`. Response: `{"status":"updated","designStatus":...,"operationId":"IM1","errors":[],"warnings":[],"coverage":{...}}`.

`#capability:design-operation-delete` — `request: { operationIds: [1] }` (non-empty cardinal array; missing/empty refuses with `design_operation_delete: operationIds is required and must contain at least one operation id.`). Deletes the operations and detaches any child `Testing` operations whose `parentOperationId` was deleted (`parentOperationId = null`, becoming root operations). Response: `{"status":"deleted","designStatus":...,"deleted":["IM1"],"errors":[],"warnings":[],"coverage":{...}}`.

`#capability:design-operation-defined` — top-level arguments `sessionId`, `jobId`, `operationId` (`IM#` string). Closes one execution loop of DESIGN step 4 and reports current obligation coverage and total operations. Response (captured verbatim, including server spelling `Obbligation`):

```text
Obbligation covered: 15/20
Total Operations: 2

---
Proceed to define next operation
```

When all obligations are covered (`obligationsTotal > 0 && obligationsRealized >= obligationsTotal`), the closing line is `All obligations covered`.

No design write returns the document path: the rendered document is located only with `#capability:design-document` (`contracts/projections.md`).

## approval

`#capability:design-approve` — arguments `sessionId`, `jobId`, `request: { planName, description }`. Called only after the developer approves the design.

- `planName` must match `^[A-Za-z0-9_]{1,100}$`.
- Approval is refused while `#capability:design-checks` reports any error; warnings do not block it.
- On success: `status` becomes `Approved`, `approvedAt` and `planName` are recorded. Response: `Design approved (<YYYY-MM-DD HH:MM:SS>Z).`

The approval is permanent. A later write (a modification requested at the terminal hand-off, a design-gap repair during implementation) keeps `Approved`, sets `modifiedAfterApproval: true` and is recorded in `history`; the document shows `Approved, modified after approval`. Implementation progress — an operation status, a served or closed operation, an iteration — is recorded in `history` but is not a modification and never sets `modifiedAfterApproval` (Lab-authored).

## operation-status

`#capability:design-operation-status` — arguments `sessionId`, `jobId`, `request: { ids: ["IM1"], status: "InProgress | Implemented | Completed" }`.

All-or-nothing: if any id is unknown, no flag changes. `Completed` is set only after the orchestrator's review of the work unit passes. Response: the JSON array of updated ids.

The flag of an operation moves `null` (not started) → `InProgress` (served by `#capability:design-implementation-operation`) → `Implemented` (closed by `#capability:design-implementation-operation-close`, not reviewed yet) → `Completed` (reviewed).

## iterations

`#capability:design-iteration-open` — arguments `sessionId`, `jobId`, `request: { workspacePath, request }`. `workspacePath` (also accepted as `WorkspacePath`) defaults to the workspace root. Refused while another iteration is open.

Snapshot the workspace: every file `git ls-files -co --exclude-standard` lists (a plain walk that skips `.git`, `node_modules`, `bin`, `obj` and `dist` outside git), with its content hash, excluding the runtime root. A symlink is recorded by the hash of its target path, as git stores it, and never followed, so re-pointing a link is a modification and a link to a directory is not read; an entry that is neither a file nor a symlink (a submodule) is left out. The walk outside git does not descend into symlinked directories. Response: `{"iterationId": "IT1", "createdAt": "..."}`.

`#capability:design-iteration-close` — arguments `sessionId`, `jobId`, `request: { iterationId, verifications: [ { kind, name, outcome } ], blocks: [], notes }`. The request carries no file list: the runtime computes it as the delta between the opening snapshot and the workspace now (`Added`, `Modified`, `Deleted`). Closing a closed iteration is refused and changes nothing. Response: `{"iterationId": "IT1", "closedAt": "..."}`.

## implementation-loop

The DESIGN Implementation step realizes the approved plan one operation at a time. The orchestrator never hands the operations to the implementor: the implementor asks the runtime for them.

**Batches.** Every operation belongs to one batch, from its `kind` and its destructive flag: `Production` operations form the production batch and `Documentation` operations the documentation batch; a `Testing` operation (the test batch) and any operation with `hasDestructiveSideEffects` are served only on the developer's selection. The plan is served in the order the agent declared it, and `dependsOn` is the only precedence constraint: an operation is servable only when every operation it `dependsOn` is `Implemented` or `Completed`. The batches, their order and the selection rule come from the 3.0.3 Implementation instruction. Lab-authored: a design stored before 3.0.3 keeps its kinds, and `Code` joins the production batch, `NotCode` the documentation batch, while `Build`, `Commands` and any unknown kind wait for a selection.

`#capability:design-implementation-ledger` — top-level arguments `sessionId`, `jobId` (captured on build 3.3.0.0). Returns every operation of the job in plan order with its `id`, `title`, lower-case `kind` and hyphenated `status` (`not-started`, `in-progress`, `implemented`, `completed`):

```json
{"operations":[{"id":"IM1","title":"...","kind":"production","status":"not-started"}]}
```

`#capability:design-implementation-operation` — arguments `sessionId`, `jobId`, optional `operationId` (`IM#`) and `part`. Answers one of:

- **The operation to implement now**, in markdown, with the whole context the implementor needs, already expanded: `# Operation IM# — <title>`, its kind (with its `testType` and `parent` when nested), batch and authorisation, `dependsOn`, files, the obligations it implements and the decisions it realizes; then `## Instructions`, `## Kind rules`, `## Failure arms`, `## Overview`, `## Obligations`, `## Decisions`, `## Contracts`, `## Public APIs`, `## Filesystem`, and `## Knowledge files` (full resolved content of every `knowledgeFileIds` entry attached to the operation; legacy `knowledgeReferences` / `fileReferences` are included only on pre-3.3.0 designs). Serving sets the flag to `InProgress` and records the operation as the served one. A long operation arrives in parts (`contracts/workflow-loop.md`, Parts) that start at a heading; reading a later part never advances the plan.
- **`batch-complete: ...`** — without `operationId`, the production and documentation batches have no servable operation but operations remain open; with `operationId`, the selected operation is already `Implemented` or `Completed`, so the delegation's work is done. A closed operation is never reopened.
- **`complete: ...`** — every operation is `Implemented` or `Completed`.

Without `operationId` the runtime serves the first servable operation of the production batch, in plan order, and then of the documentation batch. With `operationId` it serves that operation on the developer's selection, whatever its batch, and refuses it when it does not exist or depends on an operation that is not done. While an operation is served and not closed, every call answers that same operation again (and refuses a different `operationId`): one operation at a time. The answer never lists, counts or names the operations that follow, nor any contract, file, decision or reference the operation does not declare.

`#capability:design-implementation-operation-close` — arguments `sessionId`, `jobId`. Closes the served operation: its flag becomes `Implemented` and the next operation becomes reachable. Refused when no operation is served, and when a part of the served operation was never served, since the operation's whole text is its specification. Response: `IM# closed as Implemented. ...`.

Lab-authored: upstream has no capture of either tool. The answer formats, the terminator texts, the `## Kind rules` texts (the instruction says the answer carries "its kind rules" without stating them; they restate the rules the 3.0.3 steps and the implementor role give each kind), the served-operation record, the re-serve of an unclosed operation and the refusals are chosen here; the batches, the terminators `batch-complete` and `complete`, the expanded context and the masked future come from the 3.0.3 Implementation instruction.
