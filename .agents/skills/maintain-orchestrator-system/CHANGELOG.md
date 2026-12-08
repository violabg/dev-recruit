# Changelog

Versions follow semantic versioning.

## 1.3.0

- An upgrade to Bootstrap 9.1.0 asks the new `knowledgeGuard` decision before planning when the answers file lacks it. Answering `roles` (the default) withdraws the project-wide knowledge deny an earlier kit added; only the installer's own entry is removed.
- The plan explains an `update` of a settings file that withdraws an entry the kit no longer renders.

## 1.2.1

- The maintenance plan says when an upgrade ends running jobs, as the Bootstrap changelog states it, and asks whether a job is in progress. A job file is never edited to carry it over.

## 1.2.0

- New `patch` mode: applies an approved fix to the installed runtime and records it as a kept customization, so the next upgrade recognizes it. Workflows and role contracts stay out of scope.

## 1.1.0

- Moves an installation from hidden system folders to visible ones without losing session data, answers, manifests, baselines or customizations.
- Upgrades keep the recorded shared skills folder and never recreate per-client copies.

## 1.0.0

- First release: `upgrade`, `evolve` and `audit` for installations made by `bootstrap-orchestrator-system`, driven by its installer and the answers, manifest and baselines it records.
