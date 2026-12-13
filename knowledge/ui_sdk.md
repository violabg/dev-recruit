---
title: "ui_sdk"
tier: "PerComponent"
keywords: ["ui-sdk","components/ui","toast","cn","agent","data-agent-confirm","approval"]
intent: "When using or wrapping @ui-sdk/* primitives, toasts, class-name helpers, or agent-confirmable controls."
editable: true
---
# UI SDK conventions

## Wrappers and imports

- App UI imports controls from `@/components/ui/...`, NOT directly from `@ui-sdk/react/*`. Direct `@ui-sdk/react/*` imports belong in `components/ui/` wrappers (and specialized shells like the copilot sheet or command palette).
- `cn` is imported from the `"cn"` package (as configured in `components.json`); there is no local `cn` helper in `lib/utils.ts`.
- Key local wrapper defaults to preserve when editing or extending `components/ui/`:
  - `Select` and `DropdownMenu` default `presentation="auto"`; `Sheet` wraps the SDK drawer and defaults `side="right"`.
  - `DialogContent` and `SheetContent` render an Italian `"Chiudi"` close `Button` by default.
  - `Button` provides `loading`, `aria-busy`, spinner, and `"Caricamento"` screen-reader text.
  - Non-string `SelectItem` children are rendered via function so `SelectItemText` displays them verbatim.

## Toasts

- Mount a single `<AppToaster />` at the root layout (`app/layout.tsx`).
- Import `toast` from `@/components/ui/toast`, never from `@ui-sdk/react/toast` directly. Actions run through `useAction` already emit success/error toasts — do not duplicate them.

## Agent and confirmation contract

- `lib/ui-sdk-agent.ts` owns the client singletons `getUiSdkAgent()` (`createAgent({ allow: allowAgentStep })`) and `getUiSdkHistory()` (`createHistory(agent)`, supporting `undoSource("agent")`); both return `null` on the server.
- Mark destructive, irreversible, or high-impact actionable controls with `data-agent-confirm="<specific Italian prompt>"`.
- `allowAgentStep` allows steps without `confirm`; confirmed steps route through the registered `setAgentApprovalHandler` (mounted by `components/ui-sdk-agent.tsx`, observable via `subscribeAgentApprovalPending`), falling back to `window.confirm` and denying when unavailable.
- `confirm-dialog.tsx` forwards `payload.agentConfirm` onto `AlertDialogAction`: preserve this when adding confirmation dialogs.
- `@ui-sdk/core/agent` (`agentTools`) is for assistant route tooling only, never UI component imports.
