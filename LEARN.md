# LEARN.md — Issue Tracker App

A developer guide to how `issuetracker-app` models issues with optional assignees and due dates, migrates persisted data non-destructively, supports keyboard shortcuts and JSON backups, and tests accessibility with `axe-core`.

## Architecture at a glance

- **Entry & shell:** [src/main.tsx](src/main.tsx), [src/App.tsx](src/App.tsx), [src/index.css](src/index.css), [src/styles/gloss.css](src/styles/gloss.css).
- **UI components:**
  - [src/components/Toolbar.tsx](src/components/Toolbar.tsx) — search input, status/priority/due filters, and JSON backup export/import actions.
  - [src/components/IssueForm.tsx](src/components/IssueForm.tsx) — create/edit issue form with optional assignee and due-date validation.
  - [src/components/IssueList.tsx](src/components/IssueList.tsx), [src/components/IssueItem.tsx](src/components/IssueItem.tsx), [src/components/EmptyState.tsx](src/components/EmptyState.tsx) — issue listing, inline actions, and empty state.
  - [src/components/ConfirmDialog.tsx](src/components/ConfirmDialog.tsx) — confirmation modal for destructive actions and backup restore.
- **Themes & motion:** [src/theme/themes.ts](src/theme/themes.ts), [src/theme/ThemeSwitcher.tsx](src/theme/ThemeSwitcher.tsx), [src/theme/MotionToggle.tsx](src/theme/MotionToggle.tsx).

## Schema, migrations, filters & backup

- **Core types & domain logic (ISS-06, ISS-07):** [src/lib/types.ts](src/lib/types.ts), [src/lib/issues.ts](src/lib/issues.ts), and [src/lib/format.ts](src/lib/format.ts) handle issue creation, optional `assignee` and `dueOn` date validation, due filters (overdue/due soon/no due date), and sorting.
- **Persistence & migrations:** [src/lib/storage.ts](src/lib/storage.ts) and [src/hooks/useStoredState.ts](src/hooks/useStoredState.ts) validate `localStorage` payloads with Zod and migrate earlier versions in place without wiping user data.
- **JSON backup & restore (ISS-02):** [src/lib/backup.ts](src/lib/backup.ts) exports versioned JSON backups and validates imported files before prompting for confirmation.

## Keyboard shortcuts & accessibility

- **Global shortcuts (ISS-05, ISS-11):**
  - `N` opens/focuses the new-issue form (ignored while typing in inputs).
  - `/` focuses the search input; `Escape` clears and blurs search.
  - Verified in [src/test/shortcut.test.tsx](src/test/shortcut.test.tsx).
- **Automated a11y checks:** [src/test/a11y.ui.test.tsx](src/test/a11y.ui.test.tsx) runs `axe-core` across the app views.

## Running checks & tests

```bash
npm run lint          # ESLint
npm run format:check  # Prettier verification
npm run typecheck     # tsc -b
npm test              # Vitest suite
npm run build         # tsc -b && vite build
```

Test suites under `src/test/`:

- [src/test/issues.test.ts](src/test/issues.test.ts) — issue CRUD, schema validation, and due-date filters.
- [src/test/dueAndAssignee.test.tsx](src/test/dueAndAssignee.test.tsx) — assignee and due-date form/list/filter flows.
- [src/test/storage.test.ts](src/test/storage.test.ts) & [src/test/backup.test.ts](src/test/backup.test.ts) — migrations and JSON backup export/import.
- [src/test/shortcut.test.tsx](src/test/shortcut.test.tsx) — `N`, `/`, and `Escape` keyboard shortcuts.
- [src/test/theme.test.ts](src/test/theme.test.ts), [src/test/App.test.tsx](src/test/App.test.tsx), [src/test/a11y.ui.test.tsx](src/test/a11y.ui.test.tsx) — themes, full UI flows, and `axe-core` checks.
