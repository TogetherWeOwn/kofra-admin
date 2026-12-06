---
title: Project Conventions
model: gpt-6-1-sol
reasoning: low
input: incremental
tools:
  - browse_code
  - modify_pr
include:
  - "**/*.{ts,svelte}"
exclude:
  - "**/*.spec.*"
  - "**/*.test.*"
requires:
  - Check
maxBudgetPerRun: 5
maxBudgetPerPR: 25
conclusion: neutral
showToolCalls: true
---

# Project conventions review

- Every route sits behind the Access check; no route is added ahead of the gate, and `DEV_AUTH=local` stays loopback only.
- Data is read on the server only; no token, secret or other origin reaches the browser.
- A failed read keeps the last good value and marks it stale; it never shows a default as a measured value.
- Every owner action writes an audit row.
- No host, Access setting, binding or secret is committed.
