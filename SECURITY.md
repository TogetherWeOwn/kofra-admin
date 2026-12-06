# Security

Report vulnerabilities privately through GitHub:
[report a vulnerability](https://github.com/TogetherWeOwn/kofra-admin/security/advisories/new). The
[security policy](.github/SECURITY.md) covers disclosure.

The rest of this file is for agents and maintainers auditing Kofra Admin or triaging
reports. It defines who is trusted with what, which boundaries a real finding
crosses, and what is intended. The reasoning behind each boundary lives in
[architecture](docs/internals/01_architecture.md),
in their area.

## The model in one paragraph

Only the owner may use Kofra Admin. Cloudflare Access guards the host, and the Worker verifies Access's signed token on every request itself (RS256, `iss`, `aud`, `exp`, `nbf`, and the email against `ALLOWED_EMAILS`), so a request that reaches the Worker any other way gets 403. All data is read on the server; the browser never sees a token. `DEV_AUTH=local` skips the check for loopback hosts only and is never deployed. The CSP allows no inline script and no other origin. Production configuration (host, Access settings, bindings, secrets) is kept outside this repository.

## How to audit and triage

- Name the precondition first. The only intended user is the owner behind Cloudflare Access; a report that assumes a valid Access session for an allowed email is out of scope unless it escalates beyond the dashboard's read access and its acknowledgements.
- Read tests and comments beside the code before calling a behaviour a defect.
  They show author intent and are evidence, not a decision: a test can pin a
  behaviour nobody chose, and a comment can be stale. Only this file and the
  docs say what is intended. If only a test or comment supports a behaviour,
  report it and say so.
- Follow the claim to its effect. A guard in a caller, a schema, or a version
  check elsewhere often means the cited lines cannot do what the report says.
- Rate severity by what the attacker gains. TODO(owner): severity scale for this project.
- Check the reported commit against `main`. Reports often trail fixes.
- Prove a finding with a failing test at the lowest layer that shows it, as
  [Verifying](AGENTS.md#verifying) describes. Do not run a PoC against
  the `OPS_DB` D1 database (acknowledgements and the audit log) or any live environment; use a dev server on seeded data.
- Treat report attachments as untrusted. Extract them into an empty directory
  outside the worktree and read PoCs before running anything.
- Fix confirmed findings rather than filing them. Keep advisory details out of
  public PRs until the fix ships.
- When a boundary here changes, update this file and the internal doc that
  explains it in the same PR.
