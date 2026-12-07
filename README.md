# Kofra Admin

Private. The owner's operations dashboard for Kofra: live operations, alerts, storage, cost, drills and the admin audit log. It runs as its own Cloudflare Worker behind Cloudflare Access, owner only.

**Status:** MVP pages built: Overview (pipeline, providers, queues, errors, hot tier), Alerts (with acknowledge), Storage (per bucket) and Cost. Data comes from sample data in the exact shapes of the storage service's admin read endpoints until those are deployed; the live adapter is in place behind `DATA_SOURCE=live`.

| Path         | Package        | What it is                                         |
| ------------ | -------------- | -------------------------------------------------- |
| `apps/admin` | `@kofra/admin` | Admin app; server-rendered, all data on the server |

## Documentation

- [Development](./docs/operations/00_development.md)
- [Architecture](./docs/internals/01_architecture.md)
- [Release](./docs/operations/03_release.md)

[All docs](./docs/README.md) has the full list.

## Contributing

We have limited review capacity. Small, focused fixes are the most likely to be merged. Features need an approved discussion first.

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you report a bug or open a pull request.
- Put feature requests in [Ideas](https://github.com/TogetherWeOwn/kofra-admin/discussions/categories/ideas).
- Build from source with the [development runbook](./docs/operations/00_development.md#first-checkout). The [architecture overview](./docs/internals/01_architecture.md) explains how it works.

## Licence

Copyright (c) 2026 TWO Gaming LLC. All rights reserved. No licence is granted; see [LICENSE](./LICENSE).
