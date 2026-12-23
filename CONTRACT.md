# Configuration Host Contract

Configuration 0.0.0 (contract version 1). Compose using the public startup operation below. Identity, Authorisation and Authentication retain their own authority; Configuration consumes their public ports. Full ADR-0012 acceptance remains pending.

## Install

Declare `@nuxt-layers/error-normalisation` directly in the consuming host's dependencies using the accepted Git commit (currently `github:nuxt-layers/error-normalisation#313246a8dad9ebba384c5ff720d88ffff6e4ce49`, package version `0.1.0`). It is a required peer of this artefact, not an implicit transitive Git dependency. Standalone development uses the same pinned dev dependency. Keep pnpm's `blockExoticSubdeps` and frozen-lockfile checks enabled.

```json
"@nuxt-layers/configuration": "github:nuxt-layers/configuration#master"
```

`extends: ['@nuxt-layers/configuration']` in `nuxt.config.ts`; install with `--frozen-lockfile`. One Nitro plugin, beside the IAM suite's (server functions and adapters are auto-imported):

```ts
await composeConfiguration({
  database: { dialect: 'postgres', pool, runtimeRole },
  catalogue: [demoEnabled],
  deployment: { 'site.name': 'Example' },
  subjectResolver: configurationSubjectResolverFromAuthentication({ getAuthenticatedPrincipal }),
  directory: configurationDirectoryFromIdentity(getIdentityDirectory()),
  governance: configurationGovernanceFromIdentity(getIdentityAccessGovernance()),
  access: configurationAccessDecisionFromAuthorisation({ qualifies: authorisationQualifies, countQualifying: countAuthorisationQualifying }),
  platformGroupId: process.env.IDENTITY_PLATFORM_GROUP_ID!,
})
```

Before starting the host, an operator runs `runConfigurationMigrations(migrationPool, schema, runtimeRole)` from the public `@nuxt-layers/configuration/migrations` entry point using only the scoped migration credential. The host supplies only its scoped runtime pool and actual runtime role. Startup checks role identity and restrictive attributes, exact migration IDs and reads of required tables before registering the database. Failure rejects startup and clears composition; no ephemeral database is substituted. Optional inputs: `tenants`, `clock`, `retentionDays`, `catalogue`, `deployment`. Existing individual `provideConfiguration*` functions remain available for compatibility; do not use migration credentials in an operational host.

## Settings

| Setting | Default | Does |
|---|---|---|
| `NUXT_CONFIGURATION_TRUST_FORWARDED_HOST` (`runtimeConfig.configuration.trustForwardedHost`) | `false` | `true` only behind the host's own proxy that sets `X-Forwarded-Host`; otherwise a client could choose its tenant |
| `configuration.pages.enabled` (`nuxt.config.ts`) | `true` | `false` registers no administration page; components and the API remain |
| `configuration.pages.paths.settings`, `.changes` | `/configuration`, `/configuration/changes` | Where the administration pages live; absolute paths only |
| `configuration.signIn` | `/sign-in` | The sign-in page the pages link to when signed out |
| `configuration.messages` (`app.config.ts`) | en-GB catalogue | Wording overrides, by message key (§Screens) |
| `provideConfigurationDeployment(values)` | None | The deployment's values: the only source of `locked` settings, and the layer below the platform's for the rest |
| `provideConfigurationRetention({ days })` | 400 | How long `possibly-personal` history and decided changes are kept; 30 to 2,190, else start-up fails |
| `site.host-names` (a tenant's setting, `high`, `server`) | None | The host names that select a tenant; a request on any other name sees platform values only |

### Scopes and precedence

| Scope | Holds values for | Changed by |
|---|---|---|
| `platform` | The whole deployment, below every tenant and group | `configuration.platform-settings:manage` on the platform group; always at least `high` |
| `tenant` | A tenant and its groups | `configuration.tenant-settings:manage` on a root group of the tenant, named as `governingGroupId` |
| `group` | A `standard` group and, for settings that inherit by `lineage`, its descendants | `configuration.group-settings:manage` on the group itself |
| `account` | One person alone: their own settings, never naming them in a request | That person only, with no approver; no permission reaches another's account |

The value in force is the first of: the deployment value when `locked`; the account's or group's own value, then (by `lineage`) the nearest ancestor's; the tenant's; the platform's; the deployment value; the declared default. Each answer carries its provenance per key. Inheriting a value confers no access.

### Declaring a setting

The layer's own keys live in the reserved `site`, `organisation`, `contact`, `social`, `legal` and `seo` namespaces. A host declares its own:

```ts
const demoEnabled = defineConfigurationSetting({ key: 'demo.enabled', owner: 'demo', version: 1, validate: async ({ value }) => typeof value === 'boolean', schema: z.boolean(), scopes: ['platform'], visibility: 'public', sensitivity: 'organisational', risk: 'low', default: false, locked: true })
```

`scopes` any of the four; `visibility` `public`, `members` or `server` (an `account` setting is never `public`); `sensitivity` `organisational` or `possibly-personal`; `risk` `low` to `critical`; `inherits` `lineage` (default) or `none`. A `locked` setting is set only by `provideConfigurationDeployment`: no scope, page or import changes it at run time, and a change naming it is `validation-failed`. Use it for what the deployment, not an administrator, decides, such as `demo.enabled`. Never declare a secret, personal data or another member's policy.

### Optional Clock presentation preferences (host-declared)

**Available today:** Configuration accepts host-declared keys, validates their declared schemas, resolves permitted scopes and returns effective values with provenance. The six `clock.*` keys below are **not built in**. The host declares them; Configuration does not import or invoke Clock.

| Key | Default | Type |
|---|---|---|
| `clock.locale` | `en-GB` | Locale string (structural BCP 47 check) |
| `clock.time-zone` | `UTC` | Time-zone identifier recognised by the server's `Intl` runtime |
| `clock.hour-cycle` | `h23` | `h11`, `h12`, `h23` or `h24` |
| `clock.date-pattern` | `dd/MM/yyyy` | Bounded presentation-pattern string |
| `clock.time-pattern` | `HH:mm:ss` | Bounded presentation-pattern string |
| `clock.date-time-pattern` | `dd/MM/yyyy HH:mm:ss` | Bounded presentation-pattern string |

**Legacy individual-provider example.** For new `composeConfiguration` use, register only platform/tenant/group defaults and supply explicit owner/version and the actual source-owner validator. Do not compose the legacy example unchanged.

**Complete legacy host declaration example.** Put the following in the host's own TypeScript module (for example `shared/clock-preferences.ts`). The imports are public; `zod` must be available to the host. This example is equivalent to the optional repository example, not a Configuration API addition.

```ts
import { z } from 'zod'
import { defineConfigurationSetting, localeSchema } from '@nuxt-layers/configuration/contracts'

const scopes = ['platform', 'tenant', 'group', 'account'] as const
const timeZoneSchema = z.string().min(1).max(100).refine((value) => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true }
  catch { return false }
}, 'invalid-time-zone')
const patternSchema = z.string().min(1).max(120)
  .regex(/^[A-Za-z0-9 /:.'-]+$/, 'invalid-pattern-characters')
const hourCycleSchema = z.enum(['h11', 'h12', 'h23', 'h24'])

function setting(key: string, schema: z.ZodType<string>, defaultValue: string) {
  return defineConfigurationSetting({
    key, schema, scopes, visibility: 'members',
    sensitivity: 'organisational', risk: 'low', default: defaultValue,
  })
}

export const clockPresentationDeclarations = [
  setting('clock.locale', localeSchema, 'en-GB'),
  setting('clock.time-zone', timeZoneSchema, 'UTC'),
  setting('clock.hour-cycle', hourCycleSchema, 'h23'),
  setting('clock.date-pattern', patternSchema, 'dd/MM/yyyy'),
  setting('clock.time-pattern', patternSchema, 'HH:mm:ss'),
  setting('clock.date-time-pattern', patternSchema, 'dd/MM/yyyy HH:mm:ss'),
] as const
export const clockPresentationKeys = clockPresentationDeclarations.map(s => s.key)

export type ClockPresentationPreferences = {
  locale: string
  timeZone: string
  hourCycle: 'h11' | 'h12' | 'h23' | 'h24'
  datePattern: string
  timePattern: string
  dateTimePattern: string
}

export function toClockPresentationPreferences(values: Record<string, unknown>): ClockPresentationPreferences {
  const parsed = Object.fromEntries(clockPresentationDeclarations.map(s => [
    s.key, s.schema.parse(values[s.key] ?? s.default),
  ]))
  return {
    locale: parsed['clock.locale'] as string,
    timeZone: parsed['clock.time-zone'] as string,
    hourCycle: parsed['clock.hour-cycle'] as ClockPresentationPreferences['hourCycle'],
    datePattern: parsed['clock.date-pattern'] as string,
    timePattern: parsed['clock.time-pattern'] as string,
    dateTimePattern: parsed['clock.date-time-pattern'] as string,
  }
}
```

Register the declarations **once**, in the host's existing Nitro composition plugin, alongside its other settings. `provideConfigurationCatalogue` replaces the host-supplied catalogue rather than appending to it; include all other host declarations in the same call. Register before `provideConfigurationDeployment`.

```ts
provideConfigurationCatalogue([...otherHostDeclarations, ...clockPresentationDeclarations])
```

**Authorised read.** The public server function `readConfigurationForViewer({ subject, tenantId, groupId?, account? })` accepts a subject returned by the trusted authentication resolver. It enforces the current viewer's account/group access. These are two **alternative** reads, not a single combined scope; in server code, import the declaration module from the host. The function is available through Configuration's server auto-imports.

```ts
// The host obtained subject through its authenticated server request,
// and tenantId/groupId from its trusted tenancy and membership context.
const accountAnswer = await readConfigurationForViewer({
  subject, tenantId, account: true,
})
if (!accountAnswer) throw new Error('Configuration context unavailable')
const accountPreferences = toClockPresentationPreferences(accountAnswer.values)

// Alternatively: a group-context read, subject to membership/permission checks.
const groupAnswer = await readConfigurationForViewer({ subject, tenantId, groupId })
if (!groupAnswer) throw new Error('Configuration context unavailable')
const groupPreferences = toClockPresentationPreferences(groupAnswer.values)
```

Server-side hosts may instead use `getConfiguration({ tenantId?, groupId?, accountId?, keys?, visibility: 'members' | 'server' })` with `keys: clockPresentationKeys`, **only after their own authorisation**. That privileged API does not check whether a supplied `accountId` belongs to the caller; do not expose it directly to browser requests. The `readConfigurationForViewer` examples above are safer for viewer-specific HTTP/SSR reads. A missing account context, unknown tenant or unavailable port must not silently switch to another account's values.

**Effective values and fallback.** An account read resolves account → tenant → platform → deployment → declared default; a group read resolves current group → nearest ancestor (when `inherits: 'lineage'`) → tenant → platform → deployment → declared default. `getConfiguration({ accountId })` rejects combinations with `groupId` or `tenantId` and does **not** include group lineage. For a required account-plus-group policy, the host must specify and authorise separate reads rather than invent a combined Configuration precedence. Each non-locked setting has a default, and the mapping helper returns that default when a key is absent. A present invalid value is rejected by the schema; it is never accepted as a fallback.

**Validation boundary.** Configuration checks locale shape, server-supported time-zone values, enumerated hour cycle, and pattern character/length bounds. This does **not** prove that a pattern is syntactically or semantically valid to Clock. Pattern interpretation, strict token parsing, date/time correctness and the proposed `parsePattern`/`formatPattern` operations belong to Clock and are **not yet implemented** under its integration proposal. The host must not label a structurally accepted pattern as Clock-validated. Display patterns must not determine canonical storage formats.

**Account ownership.** The current Configuration contract assigns personal locale and time-zone preferences to Profile. The declarations above demonstrate Configuration's generic account-scope capability, **not** a transfer of personal preference ownership. Until a host establishes an explicit, single source of truth with Profile, use platform/tenant/group defaults for these keys; do not persist separate authoritative account locale/time-zone values in Configuration. Neither Configuration nor Clock should directly depend on Profile.

**SSR and hydration.** Resolve an authorised viewer's effective preferences server-side for each request, project to the six primitive fields, and serialise **only that viewer's object** into request-scoped SSR payload. Reuse those exact values for the initial browser hydration; do not silently replace locale/time zone with browser detection. Personalised responses must use private/no-store caching as appropriate and never place account data in shared caches or public runtime configuration. On sign-out or viewer change, discard viewer-specific preferences.

Configuration works without Clock. A host without Configuration can provide the documented defaults itself. The sample declarations and projection are host code, not new exported functions from the Configuration package.
## Host passes

| Need | Shared shape (ADR-0012 §2) | Today |
|---|---|---|
| Database | A `pg` pool; the layer owns its schema | `{ dialect: 'postgres', pool, schema?: 'configuration', runtimeRole }` via `composeConfiguration` (legacy individual provider additionally accepts `migrationPool`). Without it database-dependent reads and changes are `unavailable`; no fallback store is used |
| Caller | `resolveCaller(event)` | `provideConfigurationSubjectResolver({ resolve(event) })` → `{ identityId, kind: 'person' \| 'service', assurance: { level, phishingResistant, authenticatedAt } }` or `null`; the tenant comes from the host name, never the caller |
| Access | `decide(caller, action, resource)` | Not offered yet. Four ports, filled by the adapters above: access decision (`allows`, `countQualifying`, `riskOf`), Identity's directory and access governance, and the platform group. `provideConfigurationTenants({ describeTenant })` is optional |
| Mail | `send(...)` | None: Configuration sends no mail. Notify approvers from `configuration.change-requested` |
| Events | The outbox, drained by `relay()` | `relayConfigurationOutbox({ publish, limit? })`. Inbound: relay Identity's events to `applyConfigurationIdentityEvent(event)`; call `syncConfigurationTenants(tenants)` once for tenants that predate the layer |
| Scheduled work | `tasks: { name, every, run }[]` | `runConfigurationMaintenance()` (expiries, delays, holds, retention) and the relay, on the host's scheduler, e.g. every few minutes |
| Clock | `now()` | `provideConfigurationClock({ now })`; system clock without it. The suite's one clock, never movable outside tests |
| Settings | Application decisions | `provideConfigurationCatalogue(declarations)`, `provideConfigurationDeployment(values)` |

## Client and server functions

| Where | Function | Does |
|---|---|---|
| Client | `useConfiguration({ signedIn?, groupId? })` | `{ values, value(key), data, error, status, refresh }`: public values for this host name, or what the signed-in viewer may read |
| Client | `useConfigurationHead()` | Title template, `lang`, description and `og:site_name` from public values |
| Client | `useConfigurationAdministration()` | `readScope`, `requestChange({ target, set, expected, justification })`, `decide(change, 'approve' \| 'reject')`, `cancel(change)` |
| Server | `getConfiguration({ tenantId?, groupId?, accountId?, keys?, visibility })` | Values in force with provenance; server code passes `'server'`. How other layers get values: the host fills their ports with it |
| Server | `getConfigurationChanges()` | `request`, `decide`, `cancel`, `get`, `readScope` |
| Server | `listConfigurationHistory`, `exportConfiguration`, `requestConfigurationImport` | History; a scope's values as a document; that document as one ordinary pending change |
| Server | `exportConfigurationTenantData`, `disposeConfigurationTenant`, `disposeConfigurationGroup`, `exportConfigurationAccountData`, `disposeConfigurationAccount` | The layer's part in tenant export, disposal and data-subject requests |
| Server | `migrateConfigurationDatabase()`, `relayConfigurationOutbox`, `runConfigurationMaintenance()` | Migrations, events, scheduled work |

HTTP under `/api/configuration`: `GET /public`, `GET /`, `GET /admin`, `POST /changes`, `GET /changes/{id}`, `POST /changes/{id}/decision`, `POST /changes/{id}/cancel`, `GET /history`. Errors are `{ code, messageKey, reason? }`: `unauthenticated` 401, `forbidden` 403, `insufficient-assurance` 403, `validation-failed` 400, `conflict` 409, `unavailable` 503. `reason` comes only with `conflict` and `validation-failed` (`values-changed`, `scope-closing`, `scope-read-only`, `own-request`, `already-decided`, `change-differs`, `host-taken`, …; `CONFIGURATION_CONFLICT_REASONS`).

## Permissions

Add `CONFIGURATION_PERMISSIONS` to Authorisation's catalogue, register their resource types (`configuration.settings`, `configuration.group-settings`, …: the resource is the governing group itself) and name them in roles explicitly: `high` and `critical` are outside wildcards.

| Permission | Risk | Allows, on the governing group |
|---|---|---|
| `configuration.settings:view` | low | Reading a tenant's or group's values (`server` ones too), history and open changes |
| `configuration.group-settings:manage` | medium | Requesting and approving a group's changes |
| `configuration.tenant-settings:manage` | high | Requesting and approving a tenant's changes, on one of its root groups |
| `configuration.platform-settings:manage` | critical | Reading, requesting and approving platform changes, on the platform group |

How a change is decided: every change is a pending change, whatever its risk. The requester must hold the scope's permission now (`strong`); its risk is the highest of each key's risk, the permission's risk and, at `platform`, `high`; the requester steps up to it (`high` aal2; `critical` aal2, phishing resistant, within 15 minutes). `low` and `medium` apply at once. `high` and `critical` need one approver who holds the same permission, else an owner of the parent or root group, else a published delay (72 or 168 hours). An approval is bound to the change's digest; every rule is checked again on applying.

## Definition evidence

New host declarations passed to `composeConfiguration` require `owner`, positive integer `version`, and async `validate(context)`; account scopes additionally require `accountOperational: true` and organisational sensitivity. The owner validates deployment/default values, requests and activation. A refused activation is rejected; a failed provider leaves the operation unavailable. Approval digests bind a snapshot of the declaration. Applied values and history retain this evidence. Server effective answers include per-key `revisions` with recorded change ID, effective time, definition owner/version and qualification. Legacy stored values are explicitly unverified, deployment/default values have no invented persisted revision, and a selected incompatible definition produces `unavailable` rather than fallback. The history endpoint includes the prior and next definition evidence. Legacy pending requests must be proposed afresh; existing stored values retain null historical evidence. Changing semantic refinements requires the owner to increment the version. Definition migration is a deliberate single-key governed transition: supply `transition: { kind: 'definition-migration', key, expectedRevision }` with the current stored revision, replacement value and expected value digest. The source owner must validate the transition under a newer definition; owner changes and version downgrades are refused. Rollback uses `transition: { kind: 'rollback', key, expectedRevision, historyChangeId }` and the historical previous value; incompatible historical values cannot be reactivated. Both require at least high risk and normal scope governance; neither rewrites history. The administration GUI supports migration and rollback review. Legacy individual-provider registration is unchanged.

## Screens

Administration uses a container-aware workspace and shared UI adaptive rows. The authorised catalogue alone supplies categories; reserved site settings are grouped for readability, other keys use their namespace, and hosts may localise `configuration.admin.category.<namespace>` and `configuration.setting.<key>`. Search spans all authorised categories; history search filters the already-authorised returned entries only. Existing routes, server contracts, scope, change/approval/rollback semantics and optional presentation boundaries are unchanged. Inline editors reflow on narrow hosts and restore trigger focus on cancellation. Host composes UI once as before.


The optional history screen at `/configuration/history` uses the same scope selector and server-authorised history endpoint as the settings and changes screens. It lists the latest 100 applied setting changes, including the previous and applied values, UTC timestamp and change identifier. It does not perform rollback or reveal unauthorised scopes. The path is configurable via `configuration.pages.paths.history`.

The presentation part uses the public `@nuxt-layers/ui` components (UI 0.1.0 with Configuration primitives). Hosts rendering Configuration administration screens install UI at the accepted revision, include `@nuxt-layers/ui` once in their `extends`, and import `@nuxt-layers/ui/tailwind.css` in the same Tailwind pipeline as `@nuxt-layers/theme-manager/presentation.css` and `@nuxt-layers/configuration/tailwind.css`. Theme Manager remains the sole semantic styling authority. Headless server functions and contracts do not use UI. The ConfigurationAlert component retains its public props and error-focus behaviour; recursive schema editing, scopes, approval decisions and persistence remain Configuration-owned.

| Page | Default path | Scope, from the query |
|---|---|---|
| Settings | `/configuration` | `?scope=platform`, `?scope=tenant&governingGroupId=…` (and `&tenantId=…` on the platform's host name), `?scope=group&groupId=…`, `?scope=account` |
| Changes | `/configuration/changes` | As above |

Move them with `configuration: { pages: { paths: { settings, changes } } }`; keep only the components with `pages: { enabled: false }`. ADR-0009's `presentation: false` is not offered yet: components (`ConfigurationSiteName`, `ConfigurationOrganisationDetails`, `ConfigurationContact`, `ConfigurationSocialLinks`, `ConfigurationLegalLinks` and the administration ones) are auto-registered but render only where used.

Wording: the en-GB catalogue's `configuration.*` keys, overridden in `app.config.ts` under `configuration.messages`; errors `configuration.error.<code>`, reasons `configuration.reason.<reason>`. Label a host's own setting with `configuration.setting.<key>` (else the key shows) and a form field with `configuration.field.<name>`. Keep legible: `pen-muted-default` on `fill-base-default`, `edge-error-default` on `fill-input-default`, `edge-base-active` on `fill-base-default`.

## Headless surface

A screen the host draws itself must still:

- take the signed-in person only from the subject resolver and the tenant only from the host name, and decide nothing: every action is decided again on the server;
- send administration pages with `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` (the layer's pages set them);
- send state-changing requests with an `Origin` on the request's own host;
- send each changed key's `expected` digest with a change, and a decision with the change's `digest`, reloading on `values-changed` or `change-differs`;
- show what a change would do beside what is in force, with its risk and provenance;
- render values as text, never markup; show a refused or unknown tenant, group or change alike;
- meet WCAG 2.2 AA in light and dark mode.

## You will hit this

- Tenant, group and identity identifiers are Identity's opaque UUIDv7s. Events and logs carry identifiers, keys and codes only, never a value.
- Keys are `namespace.name`, lower-case ASCII with `-`. A duplicate, a reserved namespace or a default the schema refuses fails at start-up.
- The docs name `app.config.ts` `configuration.values` and `NUXT_PUBLIC_CONFIGURATION_*` for deployment values; The current implementation reads only `provideConfigurationDeployment`.
- A tenant's first host name is set from the platform's own host name, with `?tenantId=`. A host name belongs to one tenant (`host-taken`).
- Group values are never served anonymously; `members` group values need a membership of that group, not an ancestor.
- `forbidden` also means "does not exist". A missing required port throws `ConfigurationCompositionError` at first use and answers `unavailable`; nothing falls back.
- Service identities never request or approve. Nobody approves their own change (`own-request`) or one by an identity they control.
- A change within the requester's recovery hold waits until the hold ends. A closing tenant, or an archived or orphaned group, is read-only.
- Account settings must not describe the person: names, contact details, locale, time zone and theme are Profile's.

## Proposed target contract extension — Booking reconciliation

| Status | Value |
|---|---|
| Target compatibility | Next compatible target, subject to owner acceptance; current documented interfaces unchanged |
| Implementation and verification | Extension not established as implemented, released or accepted |

The approved [Configuration design](https://github.com/nuxt-layers/architecture/blob/de36c73ea30f89d5e925d991cdfc10e8079408be/docs/capabilities/configuration/capability-record.md) CFG-06 adds resource contexts to the existing platform/tenant/group/account contract. These are proposed owner-side server operations, not current exports. Use the existing trusted caller and setting declaration conventions; a target scope is never authority.

```ts
type Instant = string
type ResourceContext = { tenantId: string; ownerGroupId: string; owner: string; type: string; id: string }
type ContextProof = { context: ResourceContext; revision: string; observedAt: Instant; validUntil: Instant; active: boolean }
type ResourceRegistration = {
  owner: string; type: string; keys: readonly string[]
  fallback: 'group' | 'tenant' | 'none'; contractVersion: string
  qualify(context: ResourceContext): Promise<ContextProof | null>
  validate(context: ResourceContext, candidate: Readonly<Record<string, unknown>>): Promise<{ valid: boolean; reason?: string }>
}
type EffectiveEntry = { key: string; status: 'effective'|'absent'|'unconfigured'|'unavailable';
  value?: unknown; source?: { kind: string; reference?: string; revision: string };
  definitionVersion?: number; validFrom?: Instant; validUntil?: Instant }
type EffectiveAnswer = { context: ResourceContext; observedAt: Instant; revision: string;
  completeness: 'complete'|'partial'|'unavailable'; entries: readonly EffectiveEntry[] }
type ResourceChange = { context: ResourceContext; requestId: string; expectedRevision: string;
  changes: readonly { key: string; operation: 'set'|'clear'; value?: unknown }[];
  effectiveFrom?: Instant; purpose: string; procedureRef?: string }
type ChangeReceipt = { requestId: string; status: 'accepted'|'pending'|'applied'|'rejected'|'cancelled'|'expired'|'conflicted'|'unknown';
  revision?: string; reason?: string }
interface ResourceSettings<C> {
  registerResourceContext(registration: ResourceRegistration): Promise<{ registered: boolean; revision?: string }>
  resolveEffective(caller: C, input: { context: ResourceContext; keys: readonly string[]; atomicRequired: boolean }): Promise<EffectiveAnswer>
  requestChange(caller: C, change: ResourceChange): Promise<ChangeReceipt>
  reconcileCommand(caller: C, input: { context: ResourceContext; requestId: string }): Promise<ChangeReceipt>
}
```

Registration is trusted startup, one owner/type, allowed keys only, immutable compatible definition/version; reject duplicate incompatible declarations. Qualification requires current owner-provided existence, scope, lifecycle and revision evidence via independent read-only callback; never await the originating change. Configuration owns values, revisions, history and atomic application, while the domain owner validates business constraints. Resolve exactly selected resource, then only its declared eligible group/tenant/installation/deployment/default fallback according to existing locked and precedence rules; no implicit account fallback or fabricated group. Invalid selected value, stale owner proof, denied access or unqualified applicable constraint cannot fall through. Atomic reads are unavailable unless all requested required keys (and qualified absence for optional keys) are from one coherent revision; report per-key provenance, effective interval and qualification. Never return a staged candidate as effective. Change checks expected snapshot revision, same request identity/content, current permissions, owner validation and required procedure both at admission and activation; immutable history, scheduled work, atomic application. Same ID/content returns current authorised receipt, changed content conflicts; timeout after possible effect is unknown, reconcile same ID. Booking registers offering/pool types and its own declared keys, maps full snapshot into RuleView, refuses affected commitment if unavailable. No new direct SQL or public browser trust boundary. Verify incompatible registrations, scope isolation, override/clear, fallback, atomic reads, stale proof, concurrent changes, pending versus applied and replay under current authority.
