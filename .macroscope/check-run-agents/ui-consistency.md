---
title: UI Consistency
include:
  - "apps/admin/src/**/*.svelte"
  - "apps/admin/src/**/*.css"
---

# UI consistency review

Review only the changed lines.

- Flag hard-coded colours where a variable from `apps/admin/src/app.css` exists.
- Flag a new chart, meter, badge or table that rebuilds one of `apps/admin/src/lib/components` instead of using it.
- Flag inline scripts, new origins, or inline styles; the CSP allows none.
- Flag a value shown without its freshness (`AsOf`) where the page shows freshness for its other values.
