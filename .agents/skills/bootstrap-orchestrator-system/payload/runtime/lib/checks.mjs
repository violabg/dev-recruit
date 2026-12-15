// Mechanical design checks (contracts/design-checks.md). Facts about the artifact only: they never judge
// whether the design realizes R — that is the orchestrator's adversarial review.

// A decision stored before `highlight` replaced `blocking` reads its old flag as the highlight.
export const isHighlighted = (decision) => Boolean(decision.highlight || decision.blocking);

// At most one Testing operation per test type per parent (or at the root); testType belongs to Testing operations
// only, and parentOperationId belongs to Testing operations referencing an existing Production operation.
function testingAndHierarchyFindings(operations) {
  const findings = [];
  const byId = new Map(operations.map((op) => [op.id, op]));
  const seen = new Map();
  for (const operation of operations) {
    if (operation.parentOperationId) {
      if (operation.kind !== "Testing") {
        findings.push({
          rule: "operation-parent-misplaced",
          element: operation.id,
          detail: `${operation.id} is a ${operation.kind} operation and declares parentOperationId ${operation.parentOperationId}; only a Testing operation may declare a parent`,
        });
      } else {
        const parent = byId.get(operation.parentOperationId);
        if (!parent || parent.kind !== "Production") {
          findings.push({
            rule: "operation-parent-invalid",
            element: operation.id,
            detail: `${operation.id} declares parentOperationId ${operation.parentOperationId}, which is not an existing Production operation`,
          });
        }
      }
    }
    if (operation.kind === "Testing") {
      if (!operation.testType) {
        findings.push({ rule: "testing-operation-without-type", element: operation.id, detail: `${operation.id} is a Testing operation and declares no testType` });
      } else {
        const scope = `${operation.parentOperationId ?? "__root__"}:${operation.testType}`;
        if (seen.has(scope)) {
          findings.push({
            rule: "testing-operations",
            element: operation.id,
            detail: `${seen.get(scope)} and ${operation.id} are both ${operation.testType} Testing operations under ${operation.parentOperationId ?? "the plan root"}; at most one per test type per parent is allowed`,
          });
        } else {
          seen.set(scope, operation.id);
        }
      }
    } else if (operation.testType) {
      findings.push({ rule: "operation-test-type-misplaced", element: operation.id, detail: `${operation.id} is a ${operation.kind} operation and declares a testType; only a Testing operation does` });
    }
  }
  return findings;
}

// Lab-authored: findings that differ only in the element they name are one row, whose `element` lists them all. A
// design written in several calls otherwise answers one row for every item not realized yet.
export function compactFindings(findings) {
  const groups = new Map();
  for (const finding of findings) {
    const name = finding.element.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const detail = finding.detail.replace(new RegExp(`(?<![\\w.])${name}(?!\\w|\\.\\w)`, "g"), "<element>");
    const key = `${finding.rule}\n${detail}`;
    if (!groups.has(key)) groups.set(key, { finding, detail, elements: new Set() });
    groups.get(key).elements.add(finding.element);
  }
  return [...groups.values()].map(({ finding, detail, elements }) => (elements.size === 1 ? finding : { rule: finding.rule, element: [...elements].join(", "), detail }));
}

// What an answer reports: every finding of runChecks, compacted.
export function reportedChecks(design) {
  const { errors, warnings, coverage } = runChecks(design);
  return { errors: compactFindings(errors), warnings: compactFindings(warnings), coverage };
}

// The references an operation declares to rows of another section, and the section that must hold each one.
const REFERENCE_FIELDS = [
  ["refObligations", (design) => design.obligations, "obligation"],
  ["refContracts", (design) => design.path.contracts, "contract"],
  ["refApis", (design) => design.path.apis, "public API"],
  ["fileReferences", (design) => design.fileReferences ?? [], "file reference"],
];

const blank = (value) => typeof value !== "string" || value.trim() === "";

export function runChecks(design) {
  const errors = [];
  const warnings = [];
  const operations = design.path.operations;
  const operationIds = operations.map((o) => o.id);
  const decisionsById = new Map(design.decisions.map((d) => [d.id, d]));

  operations.forEach((operation, index) => {
    for (const [field, rows, noun] of REFERENCE_FIELDS) {
      const known = new Set(rows(design).map((r) => r.id));
      for (const ref of operation[field] ?? []) {
        if (!known.has(ref)) errors.push({ rule: "operation-reference-unknown", element: operation.id, detail: `${operation.id} declares ${ref} in ${field}, which is no ${noun} of the design` });
      }
    }
    for (const kid of operation.knowledgeReferences ?? []) {
      if (!(design.knowledgeReferences ?? []).some((r) => r.kid === kid)) errors.push({ rule: "operation-reference-unknown", element: operation.id, detail: `${operation.id} declares kid ${kid}, which no knowledge reference registers` });
    }
    // Lab-authored: an operation declares its knowledge via knowledgeFileIds (3.3.0) or legacy knowledgeReferences,
    // or states why it needs none in referencesExemption.knowledge.
    const hasKnowledge = (operation.knowledgeFileIds ?? []).length > 0 || (operation.knowledgeReferences ?? []).length > 0;
    if (!hasKnowledge && blank(operation.referencesExemption?.knowledge)) {
      warnings.push({ rule: "operation-references-undeclared", element: operation.id, detail: `${operation.id} declares no knowledgeFileIds and no referencesExemption.knowledge saying why it needs none` });
    }
    // Captured on 3.0.4 and 3.3.0: a warning on a Production operation that realizes no obligation of R.
    if (operation.kind === "Production" && !(operation.refObligations ?? []).length) {
      warnings.push({ rule: "operation-without-obligations", element: operation.id, detail: "the operation writes code but realizes no obligation of R" });
    }
    if (operation.source && operation.source !== "Design" && blank(operation.sourceRef)) {
      errors.push({ rule: "operation-without-source", element: operation.id, detail: "the operation comes from an external source but does not cite it: an external step with no source is an invention" });
    }
    for (const dependency of operation.dependsOn ?? []) {
      const position = operationIds.indexOf(dependency);
      if (position === -1) errors.push({ rule: "operation-dependency-unknown", element: operation.id, detail: `${operation.id} depends on ${dependency}, which does not exist` });
      else if (position >= index) errors.push({ rule: "operation-dependency-order", element: operation.id, detail: `${operation.id} depends on ${dependency}, which is not scheduled before it` });
    }
  });

  errors.push(...testingAndHierarchyFindings(operations));

  // Coverage: an obligation is realized when at least one operation declares it in refObligations.
  const realizedObligations = new Set(operations.flatMap((o) => o.refObligations ?? []));
  let obligationsRealized = 0;
  for (const obligation of design.obligations) {
    if (realizedObligations.has(obligation.id)) obligationsRealized += 1;
    else if (operations.length) errors.push({ rule: "obligation-not-realized", element: obligation.id, detail: "no operation of the plan realizes this obligation of R" });
  }

  // Every internal contract on 3.3.0 must link to a BreakingChange decision (captured on run 9).
  for (const contract of design.path.contracts) {
    const decision = contract.breakingChangeDecision ? decisionsById.get(contract.breakingChangeDecision) : null;
    if (!decision || decision.source !== "BreakingChange") {
      errors.push({
        rule: "contract-without-breaking-change-decision",
        element: contract.id,
        detail: `${contract.id} must declare breakingChangeDecision referencing an existing BreakingChange decision`,
      });
    }
  }

  // Every contract and every public API is realized by at least one operation.
  if (operations.length) {
    const contracts = new Set(operations.flatMap((o) => o.refContracts ?? []));
    for (const contract of design.path.contracts) {
      if (!contracts.has(contract.id)) errors.push({ rule: "contract-not-realized", element: contract.id, detail: `no operation realizes ${contract.id} (refContracts)` });
    }
    const apis = new Set(operations.flatMap((o) => o.refApis ?? []));
    for (const api of design.path.apis) {
      if (!apis.has(api.id)) errors.push({ rule: "api-not-realized", element: api.id, detail: `no operation realizes ${api.id} (refApis)` });
    }
  }

  // A contract is hosted in a file the filesystem declares.
  const declaredPaths = new Set(design.path.filesystem.files.map((f) => f.path));
  if (design.path.filesystem.files.length) {
    for (const contract of design.path.contracts) {
      if (contract.file && !declaredPaths.has(contract.file)) {
        errors.push({ rule: "contract-file-undeclared", element: contract.id, detail: `${contract.id} is hosted in ${contract.file}, which the filesystem does not declare` });
      }
    }
  }

  const cited = new Set();
  for (const operation of operations) {
    for (const ref of operation.realizes ?? []) {
      cited.add(ref);
      if (!decisionsById.has(ref)) errors.push({ rule: "decision-realized-unknown", element: operation.id, detail: `${operation.id} realizes ${ref}, which does not exist` });
    }
  }
  for (const decision of design.decisions) {
    const chosen = decision.options.filter((o) => o.chosen).length;
    if (chosen !== 1) errors.push({ rule: "decision-chosen-count", element: decision.id, detail: `${decision.id} has ${chosen} chosen options; exactly one must be chosen` });
    if (operations.length && !isHighlighted(decision) && !cited.has(decision.id)) {
      errors.push({ rule: "decision-not-realized", element: decision.id, detail: `${decision.id} is not realized by any operation (at least one operation must cite it in realizes)` });
    }
  }

  const operationFiles = new Set(operations.flatMap((o) => o.files ?? []));
  if (operations.length) {
    for (const file of design.path.filesystem.files) {
      if (!operationFiles.has(file.path)) errors.push({ rule: "file-without-operation", element: file.id, detail: `${file.id} (${file.path}) is added, modified or deleted by no operation` });
    }
  }

  // Legacy fileReferences check (only for designs persisted before 3.3.0).
  for (const reference of design.fileReferences ?? []) {
    for (const file of reference.files ?? []) {
      const detail = (reference.details ?? []).find((d) => d.path === file);
      if (blank(detail?.why) || blank(detail?.purpose)) {
        warnings.push({
          rule: "file-reference-without-detail",
          element: reference.id,
          detail: `the file '${file}' of the symbol '${reference.symbol}' does not say why it is a reference or how the implementor must use it`,
        });
      }
    }
  }

  return {
    errors,
    warnings,
    coverage: { obligationsTotal: design.obligations.length, obligationsRealized },
  };
}
