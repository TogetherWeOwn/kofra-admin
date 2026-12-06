---
title: Test Signal
model: gpt-6-1-terra
reasoning: medium
input: incremental
tools:
  - browse_code
  - modify_pr
# An explicit include overrides ignore.md, which skips test files for every other check.
include:
  - "**/*.spec.*"
  - "**/*.test.*"
requires:
  - Check
maxBudgetPerRun: 1
maxBudgetPerPR: 5
conclusion: neutral
---

# Test signal review

Review only the tests this pull request adds or grows. Tests it moves, renames, or deletes are not findings. Read `docs/internals/15_testing.md` (`## What to test`) first and hold new tests to it.

A new test earns permanent CI cost only when **both** hold:

1. It catches a realistic regression that TypeScript, schemas, lint, and existing tests miss.
2. Normal users would hit it and we would drop work to hotfix it — **or** it guards a high-consequence area (security/permissions/secrets, data loss/corruption, protocol correctness, migrations, or a documented perf/budget guard) or a new module's core behavior.

Flag and ask to delete, trim, fold, or move down a layer:

- **Exotic edges**: rare encodings, races with harmless fallbacks, values the contract never sends.
- **UI polish & copy**: labels, spacing, ordering, and chart styling.
- **One-off fixes & tooling**: null guards, dev or CI scripts, mock-call mirrors.
- **Bloat & duplication**: a new file for a single fix, or the same case repeated in a parser test and an e2e test.

Leave `All clear` for tests of the Access check, stale and missing data handling, parsers against the storage service's fixtures, and the audit row.

Leave `All clear` when nothing above applies.

Post each finding as a brief inline comment on the new test with one concrete fix. Ask only for fewer or smaller tests, never for more coverage.

When there are no findings, make the entire final response exactly `All clear` on one line with nothing else.
