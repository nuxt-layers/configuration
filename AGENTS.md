# Machine-assisted development instructions

Retrieve and apply the current accepted architecture instructions, development protocol and applicable accepted decisions and standards (entries *Architecture instructions*, *Development protocol* and the decision rows in [RESOURCES.md](RESOURCES.md)). Use the approved conceptual design and this repository's [CONTRACT.md](CONTRACT.md) to establish ownership, scope and interfaces. Consume other artefacts only through their published public contracts.

Work within the authorised scope; preserve unrelated work and report evidence, limitations and material decisions in the owning pull request. Do not execute tests or builds, merge protected branches, or change accepted architecture without explicit authorisation. Do not invent missing contracts or claim unverified functionality. Keep repository-specific instructions limited to genuine local requirements.

## Repository-specific requirements

Configuration owns setting declarations, scope-bound values, change requests and approvals, revision history, effective resolution with provenance and its outbox. [CONTRACT.md](CONTRACT.md) *Purpose and boundaries* lists what it must never store or decide. British spelling everywhere, including code and the manifest.

### Contract obligations

- [CONTRACT.md](CONTRACT.md) is the single public contract, contract version 2, and is not implemented. The code still implements version 1 (*Current implementation*); `tests/contracts.test.ts` pins version 1 and changes with the version 2 implementation, in the same reviewed change.
- Never hardcode or default a limit, delay, expiry, retention period, assurance level or approval route: they come from the policy and constraint ports. Invariants (authentication, authorisation, tenant isolation, validation, atomicity) are not configurable.
- Keep [capability.json](capability.json), [infrastructure-requirements.json](infrastructure-requirements.json), [RESOURCES.md](RESOURCES.md), [CHANGELOG.md](CHANGELOG.md), [docs/contracts.md](docs/contracts.md) and [docs/roadmap.md](docs/roadmap.md) in step with code. Items under *Open reconciliation* need their owners.
- Report a conflict with the conceptual design (entry *Configuration conceptual design*) and resolve it there, not locally.

### Implementation rules

- Members are reached only through ports the host supplies; never import another `@nuxt-layers/*` package in server or shared code. Screens use the public UI components.
- `shared/` imports only zod. `server/internal` and `server/database` are private.
- Nothing undeclared is stored. Every change is a recorded request checked by the rules in CONTRACT.md; imports and migrations are no exception.
- Events and logs carry identifiers, keys and codes only, never a value. Required ports fail closed: no in-memory or file fallback.
- Never edit a released migration in `server/database/migrations.ts`; add a new one.
- Endpoints (`server/api/configuration/`) take the subject only from `requireSubject` or `optionalSubject` and the tenant only from the host name, parse strictly, call the server functions, never SQL, and are wrapped in `configurationHandler`. `tests/http.test.ts` mounts every file.
- Pages and components reach the server only through composables. Text comes from `app/configuration-messages.ts`; style only through `configurationClasses`; any cross-role pairing goes in `app/configuration-pairings.ts` and docs/contracts.md §15. Never weaken an accessibility or contrast assertion.
- Adapters (`server/utils/configuration-adapters.ts`) take providers' functions as arguments, translate vocabulary only and pass every failure on.
- The layer is at the repository root in Nuxt 4 structure; `playground/` is a test host, never published. Use pnpm, commit the lockfile, add no `prepare` or `postinstall` script.

### Verification (when authorised)

- `pnpm install`, `pnpm dev:prepare`, then `pnpm check` (type check and tests); one file: `pnpm vitest run tests/<name>.test.ts`; `pnpm build:playground`; `pnpm test:e2e` (Playwright with axe, light and dark, port 3442).
- Database suites need `CONFIGURATION_TEST_DATABASE_URL`, the admin URL of a local disposable PostgreSQL 16, or the Desktop mode in [README.md](README.md). They skip locally without it and fail in CI. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if Playwright's browser is not installed.
- `python3 scripts/check_markdown.py` after every documentation change.
