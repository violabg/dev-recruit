// Renders the review document: the template (assets/design-review.html) with the design JSON inlined.
// The page renders itself client-side from that JSON, so the document is one self-contained file.
import { runChecks } from "./checks.mjs";
import { authorisationOf, batchOf } from "./plan.mjs";

const MARKER = "/*__DESIGN_DATA__*/null";
const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

// Derives the parent/child hierarchy of operations: Testing operations declaring a valid parentOperationId nest
// under their parent Production operation; every other operation stays a root node, preserving plan order.
function buildOperationTree(operations) {
  const byId = new Map(operations.map((op) => [op.id, op]));
  const childrenOf = new Map();
  const roots = [];
  for (const op of operations) {
    if (op.parentOperationId && op.parentOperationId !== op.id && byId.has(op.parentOperationId)) {
      const list = childrenOf.get(op.parentOperationId) ?? [];
      list.push(op.id);
      childrenOf.set(op.parentOperationId, list);
    } else {
      roots.push(op.id);
    }
  }
  const node = (id) => ({ id, children: (childrenOf.get(id) ?? []).map(node) });
  return roots.map(node);
}

// `knowledgeFiles` maps catalogue file_id -> { fileId, path, title, tier }; `knowledge` keeps legacy kid texts.
export function renderDocument(template, design, { knowledge = [], knowledgeFiles = {} } = {}) {
  if (!template.includes(MARKER)) throw new Error("design-review.html has no data marker");
  const batches = Object.fromEntries(design.path.operations.map((op) => [op.id, { batch: batchOf(op), authorisation: authorisationOf(op) }]));
  const operationTree = buildOperationTree(design.path.operations);
  const payload = { design, checks: runChecks(design), knowledge, knowledgeFiles, batches, operationTree };
  const json = JSON.stringify(payload)
    .split("<").join("\\u003c")
    .split(LINE_SEPARATOR).join("\\u2028")
    .split(PARAGRAPH_SEPARATOR).join("\\u2029");
  const title = (design.path.title ?? design.designId).replace(/[<>&]/g, "");
  return template.replace(MARKER, () => json).replace("<title>Design</title>", () => `<title>${title} — Design</title>`);
}
