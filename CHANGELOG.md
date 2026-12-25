# Changelog

> **In short:** material changes, newest first. Nothing is released: the package is `0.0.0` and the repository has no tag. Version numbers below are milestones the project recorded in [the roadmap](docs/roadmap.md), not published releases.

## Unreleased

### Site Hosting declaration (2026-12-25)

- `capability.json` requires Site Hosting compatibility 1, now that its target contract is published. Its `configurationSiteBinding` adapter satisfies `siteBinding`. No source code, export or behaviour changed.

### Documentation and declarations (2026-12-23)

- **Breaking:** rewrote [CONTRACT.md](CONTRACT.md) as contract version 2, **not implemented**. Policy and legal constraints control approval, delays, expiry, retention, assurance and limits; no value is fixed or defaulted. The implemented version 1 is superseded.
- Corrected the recorded Error Normalisation commit and removed the claim that `app.config.ts` or `NUXT_PUBLIC_CONFIGURATION_*` supply deployment values.
- Added agent and contribution instructions, resources, capability and toolchain declarations and shared repository configuration. `toolchain-baseline.json` became `toolchain.json`; versions are unchanged.
- Expanded infrastructure requirements with supplied UTC time.

No source code, export or behaviour changed.

### Implemented since the recorded milestones

- 2026-12-06: administration redesigned as an adaptive settings workspace with history.
- 2026-12-05: presentation consolidated on the shared UI components.
- 2026-12-02: operational HTTP failures projected through Error Normalisation; public assets packaged.
- 2026-12-01: single startup composition (`composeConfiguration`), owned PostgreSQL migrations, source-owner definition evidence, migration and rollback.
- 2026-11-05: host-declared Clock preference example. Development moved to the `nuxt-layers` organisation.

## 1.2.0 (2026-10-21)

- Added `contact.security` and the one-page host contract.

## 1.1.0 (2026-10-21)

- Renamed the package to `@nuxt-layers/configuration` (then under the `nuxt4-layers` scope).

## Contract version 1 (2026-10-20)

- Declared settings; platform, tenant, group and account scopes; resolution with provenance; change requests with approvals, delays and holds; outbox events; Identity, Authorisation and Authentication adapters; HTTP API, composables, components and pages; export and import.
