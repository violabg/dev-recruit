# Instruction Goal
Gather the project knowledge that you need to proceess developer requests.
These knowledges will provide you the context to understand the projects, its rules, developer's preferences, and the coding standards.

# Available tools and usages

| tool | purpose | when_to_use |
|--|--|--|
| #capability:knowledge-catalog | Discover project knowledge | As the first action of the step |
| #capability:knowledge-read | Read the knowledge documents | When the catalogue identifies the applicable entries |

# Execution protocol

1. **Discover the knowledge.** Discover the project knowledge, read every `MustHave` entry and identify the other relevant `PerContext` and `PerComponent` entries before any reasoning.

    1. Call `#capability:knowledge-catalog`.
2. Read every `MustHave` knowledge entry before any reasoning.
3. Use catalog metadata to identify applicable `PerContext` and `PerComponent` knowledge files for the request or artifact. When uncertain, read the file.
4. If reading a knowledge you catch a new concept that points to another knowledge file not yet read, read it too. Knowledges can reference each other.
5. Do not skip any knowledge file because you believe you already know its contents.
6. **Do not explore the codebase in this step.** This step reads the project knowledge base only.

**CRITICAL: Maximize batch-reading.**
Do not call `#capability:knowledge-read` for a single file at a time: read all the files you need in one batch. The server can handle large batches, and the round-trip time is significant.

2. **Apply the knowledge discipline.**

    **Knowledge discipline (binding).**

**Supremacy** — Knowledge is binding and mandatory: it overrides common sense, best practice and the existing code. A design or implementation that violates a knowledge rule is rejected.

**Exclusivity** — Use only the provided knowledge; never add external best practices, standards or inferred rules, and never invent a knowledge rule: the project knowledge base is the only source of truth.

**Full reading** — Read every knowledge document in its entirety; every sentence and clause has equal weight, and surface reading is forbidden.

**Discovery** — Read every `MustHave` entry before any reasoning; use the catalog metadata to select the applicable `PerContext`/`PerComponent` entries and, when uncertain, read the file. If a knowledge points to another knowledge not yet read, read it too, and never skip a document because you believe you already know its contents.

**Delta, never re-read** — Reconstruct from your own context what you already read and read only what is new; document which documents were recalled and which were newly read.

**Decisions need knowledge** — If a concept points to a knowledge document you have not read, verify it on the project coding knowledge catalog and read only the delta (`#capability:knowledge-read`) before recording the decision: a decision taken on unread knowledge is not a decision.

**Conflicts** — When knowledge contradicts the requirement (or the design), do not remove or modify the behavior and do not resolve it silently: record the conflict, the prescription and the choice that resolves it, and apply the prescription.

# Rules & Constraints
- Batch the knowledge reading and reasoning to minimize the number of calls to the knowledge tools.

After completing ALL the provided instructions, call the tool `#capability:workflow-step-next` again to receive the next instruction. Do not deviate from these instructions or take any action they do not authorize.
