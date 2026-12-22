---
name: test-app
description: Run Kofra Admin locally and verify a change in a real browser.
---

Run `vp run build`, then `vp run --filter @kofra/admin preview` (wrangler dev on port 4175, mock data) and open the changed page in a browser. To skip the Access check on loopback, pass `--var DEV_AUTH:local` to `wrangler dev`, as the e2e suite does. Report the pages you walked and anything that looked wrong.
