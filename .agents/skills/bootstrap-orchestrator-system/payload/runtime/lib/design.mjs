// Design operations (contracts/design-model.md): row writes with server-assigned immutable ids, granular 3.3.0
// part-writes (contracts, filesystem, operations), operation-defined signal, implementation ledger, approval,
// operation status and implementation iterations.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { reportedChecks } from "./checks.mjs";
import { designPaths, loadDesign, saveDesign, touch } from "./design-store.mjs";
import { knowledgeFile, resolveKnowledgeFile, resolveKnowledgeReference } from "./knowledge.mjs";
import { authorisationOf, batchOf, isDone, nextAutomatic, unmetDependencies } from "./plan.mjs";
import { servedOperation, snapshot, snapshotIndex, snapshotSelection } from "./projections.mjs";
import { requestSchema as schema } from "./help.mjs";
import { validate } from "./schema.mjs";
import { RuntimeError, arg, findText, iso, jobFlags, linedJson, pathGet, pathSet, pathSteps, readJson, servePart, sha256, writeJson } from "./util.mjs";
import { loadJob } from "./workflow.mjs";

function check(ctx, defName, value, tool, path = "") {
  const root = schema(ctx);
  const errors = validate(defName ? root.$defs[defName] : root, value, root, path);
  if (errors.length) {
    throw new RuntimeError(`${tool} rejected`, {
      status: "Rejected",
      errors: errors.map((detail) => ({ rule: "invalid-request", element: tool, detail })),
      applied: "nothing was applied",
    });
  }
}

// Every design write takes { sessionId, jobId, request }. The entry point (api.mjs) has already folded flat fields.
function requestOf(ctx, args, defName, tool) {
  const request = arg(args, "request") ?? {};
  check(ctx, defName, request, tool, "/request");
  return request;
}

// Resolves the design of a job. DOCUMENTATION and FAST_IMPLEMENTATION jobs have none unless opened on one.
function jobDesign(ctx, args, tool, options) {
  const job = loadJob(ctx, args, tool);
  if (!job.designId) {
    throw new RuntimeError(`${tool} failed: job '${job.jobId}' runs ${job.workflowType}, which has no design artifact; no design operation is allowed in this workflow.`);
  }
  return { job, design: loadDesign(ctx, job.sessionId, job.designId, options) };
}

// A member sent as null is treated as absent on add/patch (except explicit parentOperationId: null to detach).
function dropNullMembers(row, keepNull = new Set()) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  return Object.fromEntries(Object.entries(row).filter(([key, value]) => value !== null || keepNull.has(key)));
}

// --- row tools --------------------------------------------------------------------------------------

const ROW_TABLES = {
  "design-obligations": { def: "obligation", collection: "obligations", counter: "obligation", prefix: "O" },
  "design-decisions": { def: "decision", collection: "decisions", counter: "decision", prefix: "D" },
};

function applyOptions(decision, options) {
  decision.options ??= [];
  decision.optionCounter ??= decision.options.length;
  for (const option of options) {
    const existing = option.id ? decision.options.find((o) => o.id === option.id) : null;
    if (existing) Object.assign(existing, option);
    else {
      decision.optionCounter += 1;
      decision.options.push({ id: `${decision.id}.${decision.optionCounter}`, text: option.text, chosen: Boolean(option.chosen) });
    }
  }
  // Exactly one chosen option: the last option sent as chosen wins; the others become alternatives.
  const chosenSent = options.filter((o) => o.chosen).map((o) => o.id ?? decision.options.find((x) => x.text === o.text)?.id);
  if (chosenSent.length) {
    const winner = chosenSent[chosenSent.length - 1];
    for (const o of decision.options) o.chosen = o.id === winner;
  }
}

// Lab-authored: `outline` answers the ids an operation's refObligations need, one obligation per line with its claim.
function obligationOutline(obligations, ids) {
  const selected = ids.length ? obligations.filter((o) => ids.includes(o.id)) : obligations;
  return selected.map((o) => `${o.id}: ${(o.behavior ?? "").replace(/\s*\n\s*/g, " ").trim()}`).join("\n");
}

export function rowTool(ctx, tool, args) {
  if (arg(args, "edit") !== undefined) return editTool(ctx, tool, args);
  const table = ROW_TABLES[tool];
  const { design } = jobDesign(ctx, args, tool);
  const outline = String(arg(args, "outline") ?? "false") === "true";
  const request = requestOf(ctx, args, "rowRequest", tool);
  if (outline && request.operation !== "Read") throw new RuntimeError(`${tool} rejected: outline applies to the operation Read only. Nothing was applied.`);
  const rows = request.rows ?? [];
  const ids = request.ids ?? [];
  const collection = design[table.collection];
  rows.forEach((row, index) => check(ctx, table.def, row, tool, `/request/rows/${index}`));

  switch (request.operation) {
    case "Read": {
      if (outline) return obligationOutline(collection, ids);
      const selected = ids.length ? collection.filter((r) => ids.includes(r.id)) : collection;
      return linedJson(selected);
    }
    case "Add": {
      const added = [];
      for (const row of rows) {
        if (row.id !== undefined) throw new RuntimeError(`${tool} rejected: an Add row carries no id; the runtime assigns ${table.prefix}# ids. Nothing was applied: remove id from the Add rows and send them again.`);
        design.counters[table.counter] += 1;
        const id = `${table.prefix}${design.counters[table.counter]}`;
        const { options, ...fields } = row;
        const record = { id, ...fields };
        if (tool === "design-obligations") record.origin ??= "Requirement";
        if (tool === "design-decisions") {
          record.highlight = Boolean(record.highlight);
          applyOptions(record, options ?? []);
        }
        collection.push(record);
        added.push(id);
      }
      touch(ctx, design, "added", `${tool}: ${added.join(", ")}`);
      saveDesign(ctx, design);
      return JSON.stringify({ added });
    }
    case "Update": {
      const updated = [];
      for (const row of rows) {
        const record = collection.find((r) => r.id === row.id);
        if (!record) throw new RuntimeError(`${tool} rejected: ${row.id ?? "(no id)"} does not exist`);
        const { id, options, ...fields } = row;
        Object.assign(record, fields);
        if (options) applyOptions(record, options);
        updated.push(id);
      }
      touch(ctx, design, "updated", `${tool}: ${updated.join(", ")}`);
      saveDesign(ctx, design);
      return JSON.stringify({ updated });
    }
    case "Delete": {
      if (!ids.length) throw new RuntimeError(`${tool} rejected: Delete needs the ids to remove`);
      const missing = ids.filter((id) => !collection.some((r) => r.id === id));
      if (missing.length) throw new RuntimeError(`${tool} rejected: ${missing.join(", ")} do not exist`);
      design[table.collection] = collection.filter((r) => !ids.includes(r.id));
      touch(ctx, design, "deleted", `${tool}: ${ids.join(", ")}`);
      saveDesign(ctx, design);
      return JSON.stringify({ deleted: ids });
    }
  }
}

// --- overview ---------------------------------------------------------------------------------------

export function overview(ctx, args) {
  const tool = "design-overview";
  if (arg(args, "edit") !== undefined) return editTool(ctx, tool, args);
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "overview", tool);
  if (request.operation === "Read") return linedJson(design.overview);
  if (request.currentState !== undefined) design.overview.currentState = request.currentState;
  if (request.gaps !== undefined) design.overview.gaps = request.gaps;
  touch(ctx, design, "updated", "design-overview");
  saveDesign(ctx, design);
  return JSON.stringify({ status: design.status, currentState: Boolean(design.overview.currentState), gaps: Boolean(design.overview.gaps) });
}

// --- granular part writes: contracts & APIs ---------------------------------------------------------

const cardinalOf = (prefix, id) => Number(id.slice(prefix.length));

function insertByCardinal(rows, prefix, record) {
  const n = cardinalOf(prefix, record.id);
  const at = rows.findIndex((r) => cardinalOf(prefix, r.id) > n);
  rows.splice(at === -1 ? rows.length : at, 0, record);
}

const isPositiveCardinal = (n) => Number.isInteger(n) && n >= 1;

function contractEnvelope(status, design, { added = [], patched = [], deleted = [], errors = [], warnings = [] } = {}) {
  return linedJson({ status, designStatus: design.status, added, patched, deleted, errors, warnings });
}

export function contractAdd(ctx, args) {
  const tool = "design-contract-add";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "contractAddRequest", tool);
  const errors = [];
  const contracts = (request.contracts ?? []).map((raw) => dropNullMembers(raw));
  const apis = (request.apis ?? []).map((raw) => dropNullMembers(raw));
  const seenC = new Set();
  contracts.forEach((row, index) => {
    if (!isPositiveCardinal(row.id)) errors.push(`contracts[${index}]: id must be a positive cardinal number.`);
    else {
      const id = `CT${row.id}`;
      if (design.path.contracts.some((c) => c.id === id) || seenC.has(id)) errors.push(`contracts[${index}]: ${id} already exists.`);
      seenC.add(id);
    }
  });
  const seenA = new Set();
  apis.forEach((row, index) => {
    if (!isPositiveCardinal(row.id)) errors.push(`apis[${index}]: id must be a positive cardinal number.`);
    else {
      const id = `API${row.id}`;
      if (design.path.apis.some((a) => a.id === id) || seenA.has(id)) errors.push(`apis[${index}]: ${id} already exists.`);
      seenA.add(id);
    }
  });
  if (errors.length) return { output: contractEnvelope("error", design, { errors }), exitCode: 1 };

  if (request.header) for (const [key, value] of Object.entries(request.header)) if (value) design.path[key] = value;
  const added = [];
  for (const row of contracts) {
    const { id: n, ...fields } = row;
    const id = `CT${n}`;
    insertByCardinal(design.path.contracts, "CT", { id, ...fields });
    design.counters.contract = Math.max(design.counters.contract, n);
    added.push(id);
  }
  for (const row of apis) {
    const { id: n, ...fields } = row;
    const id = `API${n}`;
    insertByCardinal(design.path.apis, "API", { id, ...fields });
    design.counters.api = Math.max(design.counters.api, n);
    added.push(id);
  }
  touch(ctx, design, "added", `${tool}: +${added.join(",") || "header"}`);
  saveDesign(ctx, design);
  return contractEnvelope("added", design, { added });
}

export function contractUpdate(ctx, args) {
  const tool = "design-contract-update";
  if (arg(args, "edit") !== undefined) return editTool(ctx, tool, args);
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "contractUpdateRequest", tool);
  const errors = [];
  const contracts = (request.contracts ?? []).map((raw) => dropNullMembers(raw));
  const apis = (request.apis ?? []).map((raw) => dropNullMembers(raw));
  contracts.forEach((row, index) => {
    const id = `CT${row.id}`;
    if (!isPositiveCardinal(row.id) || !design.path.contracts.some((c) => c.id === id)) {
      errors.push(`contracts[${index}]: ${id} does not exist.`);
    }
  });
  apis.forEach((row, index) => {
    const id = `API${row.id}`;
    if (!isPositiveCardinal(row.id) || !design.path.apis.some((a) => a.id === id)) {
      errors.push(`apis[${index}]: ${id} does not exist.`);
    }
  });
  if (errors.length) return { output: contractEnvelope("error", design, { errors }), exitCode: 1 };

  if (request.header) for (const [key, value] of Object.entries(request.header)) if (value) design.path[key] = value;
  const patched = [];
  for (const row of contracts) {
    const { id: n, ...fields } = row;
    const id = `CT${n}`;
    Object.assign(design.path.contracts.find((c) => c.id === id), fields);
    if (!patched.includes(id)) patched.push(id);
  }
  for (const row of apis) {
    const { id: n, ...fields } = row;
    const id = `API${n}`;
    Object.assign(design.path.apis.find((a) => a.id === id), fields);
    if (!patched.includes(id)) patched.push(id);
  }
  touch(ctx, design, "updated", `${tool}: ~${patched.join(",") || "header"}`);
  saveDesign(ctx, design);
  return contractEnvelope("updated", design, { patched });
}

export function contractDelete(ctx, args) {
  const tool = "design-contract-delete";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "contractDeleteRequest", tool);
  const errors = [];
  const contractIds = request.contracts ?? [];
  const apiIds = request.apis ?? [];
  contractIds.forEach((n, index) => {
    const id = `CT${n}`;
    if (!isPositiveCardinal(n) || !design.path.contracts.some((c) => c.id === id)) {
      errors.push(`contracts[${index}]: ${id} does not exist.`);
    }
  });
  apiIds.forEach((n, index) => {
    const id = `API${n}`;
    if (!isPositiveCardinal(n) || !design.path.apis.some((a) => a.id === id)) {
      errors.push(`apis[${index}]: ${id} does not exist.`);
    }
  });
  if (errors.length) return { output: contractEnvelope("error", design, { errors }), exitCode: 1 };

  const deleted = [];
  for (const n of contractIds) {
    const id = `CT${n}`;
    const idx = design.path.contracts.findIndex((c) => c.id === id);
    if (idx !== -1) {
      design.path.contracts.splice(idx, 1);
      deleted.push(id);
    }
  }
  for (const n of apiIds) {
    const id = `API${n}`;
    const idx = design.path.apis.findIndex((a) => a.id === id);
    if (idx !== -1) {
      design.path.apis.splice(idx, 1);
      deleted.push(id);
    }
  }
  touch(ctx, design, "deleted", `${tool}: x${deleted.join(",")}`);
  saveDesign(ctx, design);
  return contractEnvelope("deleted", design, { deleted });
}

// --- granular part writes: filesystem ---------------------------------------------------------------

function fsEnvelope(status, design, { added = [], merged = [], patched = [], deleted = [], errors = [], warnings = [] } = {}) {
  return linedJson({ status, designStatus: design.status, added, merged, patched, deleted, errors, warnings });
}

const normPath = (p) => String(p ?? "").replace(/\\/g, "/").trim().toLowerCase();

export function filesystemAdd(ctx, args) {
  const tool = "design-filesystem-add";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "filesystemAddRequest", tool);
  const files = (request.files ?? []).map((raw) => dropNullMembers(raw));
  const errors = [];
  const plannedNewIds = new Set();
  const plannedPaths = new Map(design.path.filesystem.files.map((f) => [normPath(f.path), f.id]));

  files.forEach((row, index) => {
    if (!isPositiveCardinal(row.id)) {
      errors.push(`files[${index}]: id must be a positive cardinal number.`);
      return;
    }
    const key = row.path ? normPath(row.path) : null;
    if (key && plannedPaths.has(key)) return; // merges into existing entry
    const id = `FS${row.id}`;
    if (design.path.filesystem.files.some((f) => f.id === id) || plannedNewIds.has(id)) {
      errors.push(`files[${index}]: ${id} already exists.`);
      return;
    }
    plannedNewIds.add(id);
    if (key) plannedPaths.set(key, id);
  });
  if (errors.length) return { output: fsEnvelope("error", design, { errors }), exitCode: 1 };

  const added = [];
  const merged = [];
  for (const row of files) {
    const { id: n, ...fields } = row;
    const existing = row.path ? design.path.filesystem.files.find((f) => normPath(f.path) === normPath(row.path)) : null;
    if (existing) {
      Object.assign(existing, fields);
      if (!merged.includes(existing.id)) merged.push(existing.id);
    } else {
      const id = `FS${n}`;
      insertByCardinal(design.path.filesystem.files, "FS", { id, ...fields });
      design.counters.pathFile = Math.max(design.counters.pathFile, n);
      added.push(id);
    }
  }
  touch(ctx, design, "added", `${tool}: +${added.join(",") || "-"}${merged.length ? ` ~merged:${merged.join(",")}` : ""}`);
  saveDesign(ctx, design);
  return fsEnvelope("added", design, { added, merged });
}

export function filesystemUpdate(ctx, args) {
  const tool = "design-filesystem-update";
  if (arg(args, "edit") !== undefined) return editTool(ctx, tool, args);
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "filesystemUpdateRequest", tool);
  const files = (request.files ?? []).map((raw) => dropNullMembers(raw));
  const errors = [];
  files.forEach((row, index) => {
    const id = `FS${row.id}`;
    if (!isPositiveCardinal(row.id) || !design.path.filesystem.files.some((f) => f.id === id)) {
      errors.push(`files[${index}]: ${id} does not exist.`);
    }
  });
  if (errors.length) return { output: fsEnvelope("error", design, { errors }), exitCode: 1 };

  const patched = [];
  for (const row of files) {
    const { id: n, ...fields } = row;
    const id = `FS${n}`;
    Object.assign(design.path.filesystem.files.find((f) => f.id === id), fields);
    if (!patched.includes(id)) patched.push(id);
  }
  touch(ctx, design, "updated", `${tool}: ~${patched.join(",")}`);
  saveDesign(ctx, design);
  return fsEnvelope("updated", design, { patched });
}

export function filesystemDelete(ctx, args) {
  const tool = "design-filesystem-delete";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "filesystemDeleteRequest", tool);
  const ids = request.files ?? [];
  const errors = [];
  ids.forEach((n, index) => {
    const id = `FS${n}`;
    if (!isPositiveCardinal(n) || !design.path.filesystem.files.some((f) => f.id === id)) {
      errors.push(`files[${index}]: ${id} does not exist.`);
    }
  });
  if (errors.length) return { output: fsEnvelope("error", design, { errors }), exitCode: 1 };

  const deleted = [];
  for (const n of ids) {
    const id = `FS${n}`;
    const idx = design.path.filesystem.files.findIndex((f) => f.id === id);
    if (idx !== -1) {
      design.path.filesystem.files.splice(idx, 1);
      deleted.push(id);
    }
  }
  touch(ctx, design, "deleted", `${tool}: x${deleted.join(",")}`);
  saveDesign(ctx, design);
  return fsEnvelope("deleted", design, { deleted });
}

// --- granular part writes: operations ---------------------------------------------------------------

// Exact single-match edits of stored instructions (shared by design-operation-update).
function patchedInstructions(stored, row, id) {
  if (row.instructions !== undefined) return { problem: "send instructions or instructionsPatch, not both" };
  let text = stored.instructions ?? "";
  for (const [index, edit] of row.instructionsPatch.entries()) {
    const count = edit.oldText === "" ? 0 : text.split(edit.oldText).length - 1;
    if (count === 0) return { problem: `instructionsPatch[${index}]: oldText was not found in the instructions of ${id}` };
    if (count > 1) return { problem: `instructionsPatch[${index}]: oldText occurs ${count} times in the instructions of ${id}; quote more of the text around it` };
    text = text.replace(edit.oldText, () => edit.newText);
  }
  return { instructions: text };
}

function validateOperationRefs(ctx, design, { kind, parentOperationId, dependsOn, refObligations, refContracts, refApis, knowledgeFileIds, realizes, selfId }) {
  const errors = [];
  if (parentOperationId !== undefined && parentOperationId !== null && parentOperationId !== 0) {
    if (!isPositiveCardinal(parentOperationId)) {
      errors.push("parentOperationId must be a positive cardinal number (or 0 / null to detach).");
    } else {
      const parentId = `IM${parentOperationId}`;
      if (kind !== "Testing") errors.push(`only a Testing operation may declare parentOperationId (got kind '${kind ?? "(none)"}').`);
      if (parentId === selfId) errors.push(`${selfId} cannot be its own parentOperationId.`);
      const parent = design.path.operations.find((o) => o.id === parentId);
      if (!parent) errors.push(`parentOperationId ${parentId} does not exist.`);
      else if (parent.kind !== "Production") errors.push(`parentOperationId ${parentId} must be a Production operation (got '${parent.kind}').`);
    }
  }
  for (const n of dependsOn ?? []) {
    const dep = `IM${n}`;
    if (!design.path.operations.some((o) => o.id === dep)) errors.push(`dependsOn references ${dep}, which does not exist.`);
  }
  for (const n of refObligations ?? []) {
    const ref = `O${n}`;
    if (!design.obligations.some((o) => o.id === ref)) errors.push(`refObligations references ${ref}, which does not exist.`);
  }
  for (const n of refContracts ?? []) {
    const ref = `CT${n}`;
    if (!design.path.contracts.some((c) => c.id === ref)) errors.push(`refContracts references ${ref}, which does not exist.`);
  }
  for (const n of refApis ?? []) {
    const ref = `API${n}`;
    if (!design.path.apis.some((a) => a.id === ref)) errors.push(`refApis references ${ref}, which does not exist.`);
  }
  for (const ref of realizes ?? []) {
    if (!design.decisions.some((d) => d.id === ref)) errors.push(`realizes names ${ref}, which no decision declares; write the decision with design-decisions first.`);
  }
  for (const fId of knowledgeFileIds ?? []) {
    if (!isPositiveCardinal(fId) || !knowledgeFile(ctx, fId)) {
      errors.push(`knowledgeFileIds names ${fId}, which is not in the current knowledge catalog.`);
    }
  }
  return errors;
}

function validateOrder(order, expectedIds) {
  const mapped = order.map((n) => `IM${n}`);
  const ok = mapped.length === expectedIds.size && new Set(mapped).size === mapped.length && mapped.every((id) => expectedIds.has(id));
  return ok ? null : `order must name every operation once (${[...expectedIds].join(", ") || "none"}); it named ${mapped.join(", ") || "none"}.`;
}

function applyOrder(design, order) {
  const byId = new Map(design.path.operations.map((op) => [op.id, op]));
  design.path.operations = order.map((n) => byId.get(`IM${n}`));
}

function opEnvelope(status, design, { operationId = null, errors = [], warnings = [], coverage = null } = {}) {
  return linedJson({ status, designStatus: design.status, operationId, errors, warnings, coverage });
}

export function operationCreate(ctx, args) {
  const tool = "design-operation-create";
  const { design } = jobDesign(ctx, args, tool);
  const raw = requestOf(ctx, args, "operationCreateRequest", tool);
  const row = dropNullMembers(raw, new Set(["parentOperationId"]));
  const errors = [];
  if (!isPositiveCardinal(row.id)) {
    return { output: opEnvelope("error", design, { errors: [`${tool}: id must be a positive cardinal number (1, 2, 3, ...)`] }), exitCode: 1 };
  }
  const id = `IM${row.id}`;
  if (design.path.operations.some((o) => o.id === id)) errors.push(`${tool}: operation ${id} already exists.`);
  errors.push(
    ...validateOperationRefs(ctx, design, {
      kind: row.kind,
      parentOperationId: row.parentOperationId,
      dependsOn: row.dependsOn,
      refObligations: row.refObligations,
      refContracts: row.refContracts,
      refApis: row.refApis,
      knowledgeFileIds: row.knowledgeFileIds,
      realizes: row.realizes,
      selfId: id,
    }),
  );
  if (row.order !== undefined) {
    const after = new Set([...design.path.operations.map((o) => o.id), id]);
    const problem = validateOrder(row.order, after);
    if (problem) errors.push(problem);
  }
  if (errors.length) return { output: opEnvelope("error", design, { operationId: id, errors }), exitCode: 1 };

  const { id: n, order, parentOperationId, ...rest } = row;
  const record = {
    id,
    ...rest,
    parentOperationId: isPositiveCardinal(parentOperationId) ? `IM${parentOperationId}` : null,
    implementationStatus: null,
  };
  if (record.dependsOn) record.dependsOn = record.dependsOn.map((x) => `IM${x}`);
  if (record.refObligations) record.refObligations = record.refObligations.map((x) => `O${x}`);
  if (record.refContracts) record.refContracts = record.refContracts.map((x) => `CT${x}`);
  if (record.refApis) record.refApis = record.refApis.map((x) => `API${x}`);

  insertByCardinal(design.path.operations, "IM", record);
  design.counters.operation = Math.max(design.counters.operation, n);
  if (order !== undefined) applyOrder(design, order);
  touch(ctx, design, "added", `${tool}: +${id}${order ? " (reordered)" : ""}`);
  saveDesign(ctx, design);
  return opEnvelope("created", design, { operationId: id, coverage: reportedChecks(design).coverage });
}

function applyDelta(current, delta, format = (x) => x) {
  const remove = new Set((delta.toRemove ?? []).map(format));
  const next = (current ?? []).filter((item) => !remove.has(item));
  for (const item of (delta.toAdd ?? []).map(format)) if (!next.includes(item)) next.push(item);
  return next;
}

export function operationUpdate(ctx, args) {
  const tool = "design-operation-update";
  if (arg(args, "edit") !== undefined) return editTool(ctx, tool, args);
  const { design } = jobDesign(ctx, args, tool);
  const rawRequest = arg(args, "request") ?? {};
  // Capture: non-cardinal operationId is refused before lookup with this message.
  if (!isPositiveCardinal(rawRequest.operationId)) {
    return {
      output: opEnvelope("error", design, {
        operationId: rawRequest.operationId !== undefined ? String(rawRequest.operationId) : null,
        errors: ["design_operation_update: operationId must be a positive cardinal number (1, 2, 3, ...)"],
      }),
      exitCode: 1,
    };
  }
  const request = requestOf(ctx, args, "operationUpdateRequest", tool);
  const id = `IM${request.operationId}`;
  const stored = design.path.operations.find((o) => o.id === id);
  if (!stored) {
    return {
      output: opEnvelope("error", design, {
        operationId: id,
        errors: [`design_operation_update: operation ${id} does not exist.`],
      }),
      exitCode: 1,
    };
  }

  const errors = [];
  const nextKind = request.kind ?? stored.kind;
  const detaching = request.parentOperationId === 0 || request.parentOperationId === null;
  const nextParentCardinal =
    request.parentOperationId !== undefined
      ? detaching
        ? null
        : request.parentOperationId
      : stored.parentOperationId
        ? cardinalOf("IM", stored.parentOperationId)
        : null;

  if (request.kind && request.kind !== "Testing" && stored.parentOperationId && !detaching) {
    errors.push(`design_operation_update: changing kind away from Testing requires clearing parentOperationId (pass 0 or null).`);
  }
  errors.push(
    ...validateOperationRefs(ctx, design, {
      kind: nextKind,
      parentOperationId: nextParentCardinal,
      dependsOn: request.dependsOn?.toAdd,
      refObligations: request.refObligations?.toAdd,
      refContracts: request.refContracts?.toAdd,
      refApis: request.refApis?.toAdd,
      knowledgeFileIds: request.knowledgeFileIds?.toAdd,
      realizes: request.realizes?.toAdd,
      selfId: id,
    }),
  );

  let nextInstructions;
  if (request.instructionsPatch !== undefined) {
    const patched = patchedInstructions(stored, request, id);
    if (patched.problem) errors.push(patched.problem);
    else nextInstructions = patched.instructions;
  }
  if (request.order !== undefined) {
    const problem = validateOrder(request.order, new Set(design.path.operations.map((o) => o.id)));
    if (problem) errors.push(problem);
  }
  if (errors.length) return { output: opEnvelope("error", design, { operationId: id, errors }), exitCode: 1 };

  for (const field of ["operation", "kind", "testType", "source", "sourceRef", "referencesExemption", "hasDestructiveSideEffects", "branches", "negatives", "exceptions"]) {
    if (request[field] !== undefined) stored[field] = request[field];
  }
  if (request.parentOperationId !== undefined) stored.parentOperationId = detaching ? null : `IM${request.parentOperationId}`;
  if (request.instructions !== undefined) stored.instructions = request.instructions;
  if (nextInstructions !== undefined) stored.instructions = nextInstructions;
  if (request.dependsOn) stored.dependsOn = applyDelta(stored.dependsOn, request.dependsOn, (x) => `IM${x}`);
  if (request.files) stored.files = applyDelta(stored.files, request.files);
  if (request.refObligations) stored.refObligations = applyDelta(stored.refObligations, request.refObligations, (x) => `O${x}`);
  if (request.refContracts) stored.refContracts = applyDelta(stored.refContracts, request.refContracts, (x) => `CT${x}`);
  if (request.refApis) stored.refApis = applyDelta(stored.refApis, request.refApis, (x) => `API${x}`);
  if (request.knowledgeFileIds) stored.knowledgeFileIds = applyDelta(stored.knowledgeFileIds, request.knowledgeFileIds);
  if (request.realizes) stored.realizes = applyDelta(stored.realizes, request.realizes);
  if (request.order !== undefined) applyOrder(design, request.order);

  touch(ctx, design, "updated", `${tool}: ~${id}${request.order ? " (reordered)" : ""}`);
  saveDesign(ctx, design);
  return opEnvelope("updated", design, { operationId: id, coverage: reportedChecks(design).coverage });
}

export function operationDelete(ctx, args) {
  const tool = "design-operation-delete";
  const { design } = jobDesign(ctx, args, tool);
  const rawRequest = arg(args, "request") ?? {};
  if (!Array.isArray(rawRequest.operationIds) || rawRequest.operationIds.length === 0) {
    return {
      output: linedJson({
        status: "error",
        designStatus: design.status,
        deleted: [],
        errors: ["design_operation_delete: operationIds is required and must contain at least one operation id."],
        warnings: [],
        coverage: null,
      }),
      exitCode: 1,
    };
  }
  const request = requestOf(ctx, args, "operationDeleteRequest", tool);
  const errors = [];
  request.operationIds.forEach((n, index) => {
    const id = `IM${n}`;
    if (!isPositiveCardinal(n) || !design.path.operations.some((o) => o.id === id)) {
      errors.push(`operationIds[${index}]: operation ${id} does not exist.`);
    }
  });
  if (errors.length) {
    return {
      output: linedJson({ status: "error", designStatus: design.status, deleted: [], errors, warnings: [], coverage: null }),
      exitCode: 1,
    };
  }

  const deletedSet = new Set(request.operationIds.map((n) => `IM${n}`));
  const deleted = [...deletedSet];
  design.path.operations = design.path.operations.filter((o) => !deletedSet.has(o.id));
  // Test children of a deleted operation are detached and become root operations.
  for (const op of design.path.operations) {
    if (op.parentOperationId && deletedSet.has(op.parentOperationId)) op.parentOperationId = null;
  }
  touch(ctx, design, "deleted", `${tool}: x${deleted.join(",")}`);
  saveDesign(ctx, design);
  return linedJson({ status: "deleted", designStatus: design.status, deleted, errors: [], warnings: [], coverage: reportedChecks(design).coverage });
}

export function operationDefined(ctx, args) {
  const tool = "design-operation-defined";
  const { design } = jobDesign(ctx, args, tool);
  const opId = arg(args, "operationId") ?? arg(args, "id");
  if (typeof opId !== "string" || !/^IM\d+$/.test(opId)) {
    throw new RuntimeError(`${tool} failed: operationId must be an IM# string (such as 'IM1').`);
  }
  if (!design.path.operations.some((o) => o.id === opId)) {
    throw new RuntimeError(`${tool} failed: operation ${opId} does not exist.`);
  }
  const { coverage } = reportedChecks(design);
  const total = design.path.operations.length;
  const done = coverage.obligationsTotal > 0 && coverage.obligationsRealized >= coverage.obligationsTotal;
  return `Obbligation covered: ${coverage.obligationsRealized}/${coverage.obligationsTotal}\nTotal Operations: ${total}\n\n---\n${done ? "All obligations covered" : "Proceed to define next operation"}`;
}

// --- implementation ledger --------------------------------------------------------------------------

function ledgerStatus(status) {
  if (status === "InProgress") return "in-progress";
  if (status === "Implemented") return "implemented";
  if (status === "Completed") return "completed";
  return "not-started";
}

export function implementationLedger(ctx, args) {
  const tool = "design-implementation-ledger";
  const { design } = jobDesign(ctx, args, tool);
  const operations = design.path.operations.map((op) => ({
    id: op.id,
    title: op.operation ?? "",
    kind: (op.kind ?? "").toLowerCase(),
    status: ledgerStatus(op.implementationStatus),
  }));
  return linedJson({ operations });
}

// --- edits in place -----------------------------------------------------------------------------------------

const EDIT_TABLES = {
  O: { owner: "design-obligations", def: "obligation", rows: (d) => d.obligations },
  D: { owner: "design-decisions", def: "decision", rows: (d) => d.decisions },
  CT: { owner: "design-contract-update", def: "contract", rows: (d) => d.path.contracts },
  API: { owner: "design-contract-update", def: "api", rows: (d) => d.path.apis },
  FS: { owner: "design-filesystem-update", def: "file", rows: (d) => d.path.filesystem.files },
  IM: { owner: "design-operation-update", def: "operationCreateRequest", rows: (d) => d.path.operations },
};

// The schema of the value at a path inside a row, or null when the row has no such field.
function fieldSchema(root, defName, steps) {
  const resolve = (node) => (node?.$ref ? root.$defs[node.$ref.split("/").pop()] : node);
  let node = resolve(root.$defs[defName]);
  for (const step of steps) {
    node = resolve(typeof step === "number" ? node?.items : node?.properties?.[step]);
    if (!node) return null;
  }
  return node;
}

// Lab-authored (contracts/design-model.md, edits): changes text inside one field of a stored row.
export function editTool(ctx, tool, args) {
  const request = arg(args, "request");
  if (request && typeof request === "object" && Object.keys(request).length) {
    throw new RuntimeError(`${tool} rejected: a call carries either request or edit, not both. Nothing was applied.`);
  }
  const { design } = jobDesign(ctx, args, tool);
  const root = schema(ctx);
  const rejected = [];
  const edited = [];
  const owned = Object.keys(EDIT_TABLES).filter((prefix) => EDIT_TABLES[prefix].owner === tool);
  [arg(args, "edit")].flat().forEach((edit, index) => {
    const reject = (message) => rejected.push({ path: `edit[${index}]`, message });
    if (!edit || typeof edit !== "object" || typeof edit.field !== "string" || typeof edit.from !== "string" || typeof edit.to !== "string") {
      return reject("an edit is { id, field, from, to }: field names the text field, from the text to find and to the text that replaces it");
    }
    let target = design.overview;
    let defName = "overview";
    let label = "overview";
    if (tool !== "design-overview") {
      const given = String(edit.id ?? "");
      const id = /^\d+$/.test(given) && owned.length === 1 ? `${owned[0]}${given}` : given;
      const table = EDIT_TABLES[/^([A-Z]+)\d+$/.exec(id)?.[1]];
      if (!table) return reject(`id '${given}' names no row; give the id as the design shows it (${owned.map((prefix) => `${prefix}1`).join(", ")})`);
      if (table.owner !== tool) return reject(`${id} belongs to ${table.owner}; edit it there`);
      target = table.rows(design).find((row) => row.id === id);
      if (!target) return reject(`${id} does not exist`);
      defName = table.def;
      label = id;
    }
    const steps = pathSteps(edit.field);
    const declared = fieldSchema(root, defName, steps);
    const value = pathGet(target, steps);
    const isText = declared && [declared.type].flat().includes("string") && !declared.enum && steps[0] !== "id";
    if (!isText || typeof value !== "string") return reject(`${label} has no text field '${edit.field}' to edit; a list, an id or a fixed value is changed with an update`);
    const found = findText(value, edit.from);
    if (found.length === 0) return reject(`the text was not found in ${label}.${edit.field} (${value.length} characters). Find it with design-snapshot and grep before editing`);
    if (found.length > 1 && edit.all !== true) return reject(`the text occurs ${found.length} times in ${label}.${edit.field}; quote more of the text around it, or set all: true to replace every occurrence`);
    let next = value;
    for (const [from, to] of [...found].reverse()) next = next.slice(0, from) + edit.to + next.slice(to);
    pathSet(target, steps, next);
    edited.push(`${label}.${edit.field}`);
  });
  if (rejected.length) return { output: linedJson({ status: design.status, edited: [], rejected }), exitCode: 1 };
  touch(ctx, design, "updated", `${tool}: edited ${[...new Set(edited)].join(", ")}`);
  saveDesign(ctx, design);
  return JSON.stringify({ edited });
}

// --- reads --------------------------------------------------------------------------------------------

export function checksTool(ctx, args) {
  const accept = String(arg(args, "acceptExternalEdit") ?? "false") === "true";
  const { design } = jobDesign(ctx, args, "design-checks", { acceptExternalEdit: accept });
  if (accept) {
    const errors = validateDesignShape(design);
    if (errors.length) throw new RuntimeError("design-checks: the edited design.json is not a valid design", { status: "Rejected", errors });
    touch(ctx, design, "resealed", "external edit accepted after review");
    saveDesign(ctx, design);
  }
  return linedJson(reportedChecks(design));
}

function validateDesignShape(design) {
  const errors = [];
  for (const key of ["obligations", "decisions", "iterations"]) {
    if (!Array.isArray(design[key])) errors.push({ rule: "invalid-design", element: key, detail: `${key} must be an array` });
  }
  if (!design.path || !Array.isArray(design.path.operations)) errors.push({ rule: "invalid-design", element: "path", detail: "path.operations must be an array" });
  return errors;
}

// The parts of a projection belong to one revision of the design: a later part of an older revision is refused.
function revisionGuard(design, args, tool, caller) {
  const revision = arg(args, "revision");
  if (revision !== undefined && revision !== design.updatedAt) {
    throw new RuntimeError(`${tool} failed: the design changed after the earlier parts were served (revision '${revision}', now '${design.updatedAt}'). Start again from part 1.`);
  }
  return { tool, next: (k) => `call ${tool} again with part ${k} and revision ${design.updatedAt} (CLI: ${jobFlags(args, caller)} --part ${k} --revision ${design.updatedAt}).` };
}

export function snapshotTool(ctx, args, caller) {
  const job = loadJob(ctx, args, "design-snapshot");
  if (!job.designId) {
    return `# Design snapshot\nThis job runs ${job.workflowType}, which has no design artifact. There is nothing to project.\n`;
  }
  const design = loadDesign(ctx, job.sessionId, job.designId);
  const guard = revisionGuard(design, args, "design-snapshot", caller);
  const selection = { section: arg(args, "section"), ids: arg(args, "ids"), fields: arg(args, "fields"), grep: arg(args, "grep"), brief: String(arg(args, "brief") ?? "false") === "true" };
  const chosen = ["section", "ids", "fields", "grep"].filter((name) => selection[name] !== undefined);
  const selecting = selection.brief || chosen.length > 0;
  const flag = (name) => (name === "ids" ? [selection.ids].flat().join(",") : `"${[selection[name]].flat().join(",").replace(/["\\$`]/g, "\\$&")}"`);
  const same = chosen.map((name) => ` --${name} ${flag(name)}`).join("") + (selection.brief ? " --brief true" : "");
  const text = selecting ? snapshotSelection(snapshot(design), selection) : snapshot(design);
  const answer = servePart(text, args, {
    ...guard,
    limit: ctx.partLimit,
    starts: (line) => /^## /.test(line) || /^- /.test(line),
    ...(selecting ? { next: (k) => `call design-snapshot again with the same selection, part ${k} and revision ${design.updatedAt} (CLI: ${jobFlags(args, caller)}${same} --part ${k} --revision ${design.updatedAt}).` } : {}),
  });
  return !selecting && arg(args, "part") === undefined && answer !== text ? snapshotIndex(text, jobFlags(args, caller)) : answer;
}

export function documentTool(ctx, args) {
  const { design } = jobDesign(ctx, args, "design-document");
  const paths = saveDesign(ctx, design);
  const status = design.status === "Approved" && design.modifiedAfterApproval ? "Approved, modified after approval" : design.status;
  return `Design document (${status}): ${paths.html}`;
}

// --- approval & status --------------------------------------------------------------------------------

export function approve(ctx, args) {
  const tool = "design-approve";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "approve", tool);
  if (!/^[A-Za-z0-9_]{1,100}$/.test(request.planName)) {
    throw new RuntimeError(`${tool} rejected: planName must match ^[A-Za-z0-9_]{1,100}$. Provided value: '${request.planName}'.`);
  }
  const findings = reportedChecks(design);
  if (findings.errors.length) {
    return {
      output: linedJson({ status: "Rejected", reason: "the design still has integrity errors; fix them and approve again", errors: findings.errors }),
      exitCode: 1,
    };
  }
  const at = iso(ctx.now());
  design.status = "Approved";
  design.approvedAt = at;
  design.planName = request.planName;
  design.planDescription = request.description ?? null;
  design.modifiedAfterApproval = false;
  touch(ctx, design, "approved", `approved as ${request.planName}`);
  saveDesign(ctx, design);
  return `Design approved (${at.slice(0, 10)} ${at.slice(11, 19)}Z).`;
}

export function operationStatus(ctx, args) {
  const tool = "design-operation-status";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "operationStatus", tool);
  const unknown = request.ids.filter((id) => !design.path.operations.some((o) => o.id === id));
  if (unknown.length) throw new RuntimeError(`${tool} rejected: unknown operation ids ${unknown.join(", ")}; no flag changed`);
  for (const operation of design.path.operations) if (request.ids.includes(operation.id)) operation.implementationStatus = request.status;
  touch(ctx, design, "status", `${request.ids.join(", ")} -> ${request.status}`);
  saveDesign(ctx, design);
  return JSON.stringify(request.ids);
}

// --- implementation loop ------------------------------------------------------------------------------

function serveText(ctx, design, operation, note, args, caller) {
  const tool = "design-implementation-operation";
  const knowledgeFiles = (operation.knowledgeFileIds ?? []).map((fId) => resolveKnowledgeFile(ctx, fId));
  const knowledge = (operation.knowledgeReferences ?? []).map((kid) => {
    const reference = (design.knowledgeReferences ?? []).find((r) => r.kid === kid);
    return reference ? { ...reference, ...resolveKnowledgeReference(ctx, reference) } : { kid, text: null, resolutionNote: `kid ${kid} is not registered` };
  });
  const answer = servePart(servedOperation(design, operation, { batch: batchOf(operation), authorisation: authorisationOf(operation), knowledgeFiles, knowledge }), args, {
    tool,
    limit: ctx.partLimit,
    starts: (line) => /^#{1,3} /.test(line),
    next: (k) => `call ${tool} again with part ${k} (CLI: ${jobFlags(args, caller)} --part ${k}); it serves the rest of ${operation.id} and does not advance the plan.`,
    onServed: (n, parts) => recordOperationPart(ctx, design, operation, n, parts.length),
  });
  return note ? answer.replace("\n", `\n${note}\n`) : answer;
}

function recordOperationPart(ctx, design, operation, n, total) {
  if (total === 1) return;
  const known = design.servedParts?.operation === operation.id ? design.servedParts.seen : [];
  design.servedParts = { operation: operation.id, total, seen: [...new Set([...known, n])].sort((a, b) => a - b) };
  saveDesign(ctx, design);
}

export function implementationOperation(ctx, args, caller) {
  const tool = "design-implementation-operation";
  const { design } = jobDesign(ctx, args, tool);
  const operations = design.path.operations;
  const requested = arg(args, "operationId") ?? arg(args, "id");
  const served = design.servedOperation ? operations.find((op) => op.id === design.servedOperation) : null;
  if (served) {
    if (requested && requested !== served.id) {
      throw new RuntimeError(`${tool} rejected: ${served.id} is served and not closed yet; close it with design-implementation-operation-close before asking for ${requested}.`);
    }
    const note = arg(args, "part") === undefined ? `${served.id} was already served and is not closed: implement it, then call design-implementation-operation-close.` : null;
    return serveText(ctx, design, served, note, args, caller);
  }
  let operation;
  if (requested) {
    operation = operations.find((op) => op.id === requested);
    if (!operation) throw new RuntimeError(`${tool} rejected: operation ${requested} does not exist.`);
    if (isDone(operation)) {
      return `batch-complete: ${requested} is already ${operation.implementationStatus}, so the operation this delegation authorised is done; a closed operation is never reopened (a correction runs outside the loop). Return the control.`;
    }
    const unmet = unmetDependencies(operations, operation);
    if (unmet.length) throw new RuntimeError(`${tool} rejected: ${requested} depends on ${unmet.join(", ")}, which are not implemented yet; a declared dependency prevails over the developer's selection.`);
  } else {
    operation = nextAutomatic(operations);
    if (!operation) {
      return operations.some((op) => !isDone(op))
        ? "batch-complete: the production and documentation batches are exhausted. The operations that remain (Testing, destructive, or waiting on one of them) require the developer's explicit selection; return the control."
        : "complete: every operation of the plan is implemented. Return the control.";
    }
  }
  operation.implementationStatus = "InProgress";
  design.servedOperation = operation.id;
  touch(ctx, design, "served", `${operation.id} served${requested ? " on the developer's authorisation" : ""}`);
  saveDesign(ctx, design);
  return serveText(ctx, design, operation, null, args, caller);
}

export function implementationOperationClose(ctx, args) {
  const tool = "design-implementation-operation-close";
  const { design } = jobDesign(ctx, args, tool);
  const operation = design.servedOperation ? design.path.operations.find((op) => op.id === design.servedOperation) : null;
  if (!operation) throw new RuntimeError(`${tool} rejected: no operation is served; call design-implementation-operation first.`);
  const parts = design.servedParts?.operation === operation.id ? design.servedParts : null;
  const unread = parts ? Array.from({ length: parts.total }, (_, i) => i + 1).filter((n) => !parts.seen.includes(n)) : [];
  if (unread.length) throw new RuntimeError(`${tool} rejected: ${operation.id} has parts that were never served (${unread.join(", ")}). Read them with design-implementation-operation before closing it.`);
  operation.implementationStatus = "Implemented";
  design.servedOperation = null;
  delete design.servedParts;
  touch(ctx, design, "operation-closed", `${operation.id} -> Implemented`);
  saveDesign(ctx, design);
  return `${operation.id} closed as Implemented. Call design-implementation-operation for the next operation.`;
}

// --- iterations ---------------------------------------------------------------------------------------

const WALK_EXCLUDES = new Set([".git", "node_modules", "bin", "obj", "dist", ".DS_Store"]);

function workspaceFiles(workspace, excludeRoot) {
  let files;
  try {
    files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: workspace, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 })
      .split("\0")
      .filter(Boolean);
  } catch {
    files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (WALK_EXCLUDES.has(entry.name)) continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else files.push(relative(workspace, path).split("\\").join("/"));
      }
    };
    walk(workspace);
  }
  const excluded = excludeRoot ? relative(workspace, excludeRoot).split("\\").join("/") : null;
  const result = {};
  for (const file of files) {
    if (excluded && !excluded.startsWith("..") && excluded !== "" && (file === excluded || file.startsWith(`${excluded}/`))) continue;
    const hash = entryHash(join(workspace, file));
    if (hash) result[file] = hash;
  }
  return result;
}

function entryHash(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) return sha256(`symlink:${readlinkSync(path)}`);
  return stat?.isFile() ? sha256(readFileSync(path)) : null;
}

export function iterationOpen(ctx, args) {
  const tool = "design-iteration-open";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "iterationOpen", tool);
  const open = design.iterations.find((it) => it.status === "Open");
  if (open) throw new RuntimeError(`${tool} rejected: iteration ${open.id} is still open; close it with design-iteration-close first.`);
  const requested = arg(request, "workspacePath");
  const workspace = requested ? (isAbsolute(requested) ? requested : resolve(ctx.workspaceRoot, requested)) : ctx.workspaceRoot;
  if (!existsSync(workspace)) throw new RuntimeError(`${tool} rejected: workspacePath does not exist: ${workspace}`);
  design.counters.iteration += 1;
  const id = `IT${design.counters.iteration}`;
  const createdAt = iso(ctx.now());
  writeJson(join(designPaths(ctx, design.sessionId, design.designId).iterations, `${id}.snapshot.json`), workspaceFiles(workspace, ctx.runtimeRoot));
  design.iterations.push({ id, request: request.request, workspacePath: workspace, createdAt, closedAt: null, status: "Open", files: [], verifications: [], blocks: [], notes: "" });
  touch(ctx, design, "iteration-open", `${id}: ${request.request}`);
  saveDesign(ctx, design);
  return JSON.stringify({ iterationId: id, createdAt });
}

export function iterationClose(ctx, args) {
  const tool = "design-iteration-close";
  const { design } = jobDesign(ctx, args, tool);
  const request = requestOf(ctx, args, "iterationClose", tool);
  const iteration = design.iterations.find((it) => it.id === request.iterationId);
  if (!iteration) throw new RuntimeError(`${tool} rejected: iteration ${request.iterationId} does not exist`);
  if (iteration.status === "Closed") throw new RuntimeError(`${tool} rejected: iteration ${iteration.id} is already closed; nothing was modified`);
  const before = readJson(join(designPaths(ctx, design.sessionId, design.designId).iterations, `${iteration.id}.snapshot.json`), {});
  const after = workspaceFiles(iteration.workspacePath, ctx.runtimeRoot);
  const files = [];
  for (const [path, hash] of Object.entries(after)) {
    if (!(path in before)) files.push({ path, change: "Added", detail: null });
    else if (before[path] !== hash) files.push({ path, change: "Modified", detail: null });
  }
  for (const path of Object.keys(before)) if (!(path in after)) files.push({ path, change: "Deleted", detail: null });
  files.sort((a, b) => a.path.localeCompare(b.path));
  const closedAt = iso(ctx.now());
  Object.assign(iteration, { closedAt, status: "Closed", files, verifications: request.verifications ?? [], blocks: request.blocks ?? [], notes: request.notes ?? "" });
  touch(ctx, design, "iteration-close", `${iteration.id}: ${files.length} file(s)`);
  saveDesign(ctx, design);
  return JSON.stringify({ iterationId: iteration.id, closedAt });
}
