# Glossary

- **Access**: Cloudflare Access, which guards the admin host. Its signed token is checked again by the Worker on every request.
- **Acknowledgement**: an operator's note that an alert's current run is seen. It applies to that run (`active_since`) only.
- **Alert lane**: the service whose database holds alert rules and firing state. This app reads it and keeps no copy.
- **Audit row**: an append-only record of an operator action (time, Access email, action, target, result, request id) in `OPS_DB`.
- **Data source**: `mock` (generated sample data) or `live` (the storage service's admin read endpoints), set by `DATA_SOURCE`.
- **Refresh class**: how often a figure is re-read: 10 s (snapshot, status, alerts), 5 min (buckets), 10 min (cost).
- **Snapshot**: the storage service's `/_admin/ops-snapshot` response. Ingest rates are the difference between two snapshots.
- **Stale**: a figure whose last read failed; the page keeps the last good value and marks it.
