# Configuration public contract

> **In short:** a Nuxt 4 layer that holds declared, typed settings for a platform, its tenants, their groups and each person's own account, resolves the value in force, and changes it only through recorded requests, under policy and legal rules that accounts, organisations and accountable authorities define.

| Item | Status |
|---|---|
| Contract version 2 (this document) | The approved target. **Not implemented** |
| Code in this repository | Implements superseded version 1, with fixed approval, delay, expiry, retention, assurance and limit values ([Current implementation](#current-implementation-version-1)). No verification was run for this document |
| Release | None: package version `0.0.0`, no tag |
| Capability compatibility | `Configuration` 2 |

This document is the only integration handover: consumers, hosts, implementers and test substitutes need nothing else from this repository's source. *Must*, *never* and *only* are requirements on an implementation or, where stated, on a consumer.

## Contents

- [Purpose and boundaries](#purpose-and-boundaries) · [current implementation](#current-implementation-version-1) · [who controls behaviour](#who-controls-behaviour)
- [install](#install-and-compose) · [host settings](#host-settings) · [scopes](#scopes-precedence-and-visibility) · [declarations](#declaring-a-setting) · [catalogue](#native-catalogue) · [types](#public-types)
- [server](#server-functions) · [answers](#qualified-effective-answers) · [resource contexts](#resource-contexts) · [client](#client-functions-and-components) · [HTTP](#http-api) · [operations](#further-operations)
- [changes](#changes) · [errors](#errors) · [events](#events) · [permissions](#permissions) · [ports](#host-ports) · [consumed contracts](#consumed-contracts) · [data and security](#data-rights-retention-and-security) · [screens](#screens-and-headless-surface)
- [test doubles](#test-doubles) · [verification](#acceptance-and-verification) · [Clock preferences](#optional-clock-presentation-preferences-host-declared) · [open reconciliation](#open-reconciliation) · [you will hit this](#you-will-hit-this)

## Purpose and boundaries

Configuration owns setting declarations, scope-bound values, change requests and approvals, revision history, resolution of the value in force with its provenance, and its own outbox. Nothing undeclared is stored.

It does **not** own, and never decides:

| Not here | Owner |
|---|---|
| A setting's business meaning and enforcement | The declaring domain |
| Names, contact details, locale, time zone, chosen theme | Profile |
| Sign-in identifiers, credentials, authentication policy | Authentication |
| Tenants, groups, hierarchy, memberships | Identity |
| Roles, grants, access decisions | Authorisation |
| Theme definitions and the effective theme | Theme Manager |
| Legal duties, constraints and holds | Legal Compliance; Privacy for rights and purpose |
| Approval procedure, waiting periods, policy applicability | Workflow and Policy |
| Verified host-name ownership and routing | Site Hosting |
| NTP or NTS selection, application and verification | Infrastructure |
| Secrets, uploaded files | The host's secret and asset stores |

A setting is never an access grant, a business fact, a readiness claim or proof that anything downstream happened. Inheriting a value confers no access.

## Current implementation (version 1)

The code here implements version 1. Version 2 is a **breaking change**: build new consumers and test doubles against this document. [The version 1 design notes](docs/contracts.md) describe what the code does today.

| Subject | Version 1 code | Version 2 |
|---|---|---|
| Approval route | Fixed by risk, Identity group requirements and owner counts | Policy decides; Workflow completes |
| Delays and expiry | 72 and 168 hours, 7 days | Only what policy sets |
| Step-up | `aal2`; phishing resistant within 15 minutes for `critical` | Policy and legal rules |
| Retention | 400 days, 30 to 2,190 | Policy and legal rules |
| Limits | 50 keys, 100 or 500 history rows and others | `ConfigurationLimits` from policy |
| Tenant selection | The `site.host-names` setting | Verified site binding only |
| Change status | `awaiting`, `delayed` and others | `pending` with `blockedBy` |
| Removed | `retentionDays`, `provideConfigurationRetention`, `countQualifying`, `riskOf`, `isOwner`, `countOwners`, `APPROVAL_FLOOR`, `CONFIGURATION_RETENTION`, `CRITICAL_FRESHNESS_MINUTES` | |

Kept: setting declarations, the native catalogue, scopes and precedence, effective-setting reads and their answer shapes. Migration keeps stored values, definitions and history; re-evaluates open requests under current rules without reusing version 1 approvals; and erases nothing until a retention rule applies.

## Who controls behaviour

- **Policy** (accounts and organisations) and **legal constraints** (accountable authorities) are the points of control for approval, separation, waiting, expiry, assurance, retention, holds and limits. Configuration has no fixed or default value for any of them. Legal constraints bind policy.
- Confirmed absence of a procedural rule means no approval and no delay. An undefined limit, or an unavailable or stale rule or provider, refuses the operation; nothing falls back.
- Invariants no rule can change: authentication, authorisation, tenant isolation, schema validation, commitment integrity and atomicity.
- The value types of the [native catalogue](#native-catalogue) have fixed shapes, such as a text length. They describe what a value is; they are not operating limits.
- Consumers must ignore unknown event types and response properties, and treat an unknown error code or reason as the generic failure of its HTTP status.

## Install and compose

```bash
pnpm add "@nuxt-layers/configuration@github:nuxt-layers/configuration#master"
```

Also declare `@nuxt-layers/error-normalisation` (required peer, version `0.1.0`) at the commit this repository pins in `package.json`, currently `0f9b3c3eb33f63113232e470ea3c896a07037191`. `@nuxt-layers/ui` `0.1.0` is an optional peer, needed only for the administration screens.

| Entry | Holds |
|---|---|
| `@nuxt-layers/configuration` | The Nuxt layer: `extends: ['@nuxt-layers/configuration']`; server functions are auto-imported |
| `@nuxt-layers/configuration/contracts` | Types, Zod schemas, catalogue, errors, events, permissions, ports (imports only Zod) |
| `@nuxt-layers/configuration/migrations` | `runConfigurationMigrations(pool, schema, runtimeRole?): Promise<string[]>`, `CONFIGURATION_MIGRATIONS` |
| `@nuxt-layers/configuration/tailwind.css` | Presentation classes |

Nothing else is importable. Never read the layer's database schema.

An operator first runs the migrations with a scoped migration credential. The host then composes once, in one Nitro plugin:

```ts
await composeConfiguration({
  database: { dialect: 'postgres', pool, runtimeRole },
  catalogue: [demoEnabled],
  deployment: { 'site.name': 'Example' },
  subjectResolver: configurationSubjectResolverFromAuthentication({ getAuthenticatedPrincipal }),
  directory: configurationDirectoryFromIdentity(getIdentityDirectory()),
  governance: configurationGovernanceFromIdentity(getIdentityAccessGovernance()),
  access: configurationAccessDecisionFromAuthorisation({ qualifies: authorisationQualifies }),
  platformGroupId: process.env.IDENTITY_PLATFORM_GROUP_ID!,
  policy,       // your adapter to the Policy capability
  constraints,  // your adapter to Legal Compliance and Privacy
})
```

```ts
interface ConfigurationComposition {
  mode?: 'durable' | 'deployment-only'                     // default durable
  database: { dialect: 'postgres'; pool: PostgresPoolLike; schema?: string; runtimeRole: string }  // never migrationPool
  directory: ConfigurationDirectory
  governance: ConfigurationGovernance
  access: ConfigurationAccessDecision
  subjectResolver: ConfigurationSubjectResolver
  platformGroupId: string
  policy: ConfigurationPolicyPort                          // required in durable mode
  constraints: ConfigurationConstraintPort                 // required in durable mode
  workflow?: ConfigurationWorkflowPort                     // needed where policy requires a procedure
  siteBinding?: { tenantForHost(host: string): Promise<{ tenantId: string | null; installationPublic: boolean } | 'refused'> }  // needed to serve a tenant over HTTP; Site Hosting's configurationSiteBinding adapter satisfies it
  evidence?: ConfigurationEvidencePort                     // needed where independent accountability applies
  tenants?: ConfigurationTenants
  catalogue?: readonly ConfigurationSettingDeclaration[]   // the host's own declarations
  deployment?: Readonly<Record<string, unknown>>
  clock?: ConfigurationClock
  ids?: { newId(): string }                                // UUID Generator: canonical UUIDv7
  references?: { validate(i: { key: string; value: unknown; scope: ScopeContext }): Promise<boolean> }  // theme, asset, host name
  diagnostics?: { record(entry: { code: string; severity: 'info' | 'warning' | 'error'; operation: string
    correlationId?: string; durationMs?: number; reason?: string }): void }   // never blocks, carries no values
  definitionEvents?: boolean                               // default false
  presentation?: boolean                                   // default true; false mounts no UI
}
function composeConfiguration(input: ConfigurationComposition): Promise<void>
```

`deployment-only` needs no database, policy or constraints, serves only validated deployment values and defaults, and refuses every scoped read and change with `unavailable`. It is chosen at startup, never entered on failure.

Startup checks each host declaration, asks its validator about the deployment value or default, verifies that the connected role is `runtimeRole` without superuser, create, replication or row-security bypass attributes, that exactly the expected migrations are applied, that the tables are readable and that policy defines every limit. Any failure rejects startup and leaves nothing composed. There is no ephemeral or in-memory fallback.

The earlier individual functions remain: `provideConfigurationDatabase` (which alone accepts `migrationPool`, used by `migrateConfigurationDatabase()`), `…Catalogue` (replaces, not appends), `…Deployment`, `…Directory`, `…Tenants`, `…Governance`, `…AccessDecision`, `…PlatformGroup`, `…SubjectResolver`, `…Clock`. A required port that is missing throws `ConfigurationCompositionError` or answers `unavailable`.

## Host settings

| Setting | Default | Does |
|---|---|---|
| `NUXT_CONFIGURATION_TRUST_FORWARDED_HOST` (`runtimeConfig.configuration.trustForwardedHost`) | `false` | `true` only behind the host's own proxy that sets `X-Forwarded-Host`; otherwise a client could choose its tenant |
| `configuration.pages.enabled` (`nuxt.config.ts`) | `true` | `false` registers no page; components and the API remain |
| `configuration.pages.paths.settings`, `.changes`, `.history` | `/configuration`, `/configuration/changes`, `/configuration/history` | Page locations; absolute paths only |
| `configuration.signIn` | `/sign-in` | Sign-in page linked when signed out |
| `configuration.messages` (`app.config.ts`) | en-GB catalogue | Wording overrides by message key |
| `provideConfigurationDeployment(values)` | None | The only source of `locked` values, and the layer below the platform's for the rest |

## Scopes, precedence and visibility

| Scope | Holds values for | Changed by |
|---|---|---|
| `platform` | The whole deployment, below every tenant and group | `configuration.platform-settings:manage` on the platform group |
| `tenant` | A tenant and its groups | `configuration.tenant-settings:manage` on a root group of the tenant, named as `governingGroupId` |
| `group` | A `standard` group and, for settings that inherit by `lineage`, its descendants | `configuration.group-settings:manage` on the group itself |
| `account` | One person alone | That person only; no permission reaches another's account |

The value in force is the first of: the deployment value when `locked` (and nothing else for a locked key); the account's value (account reads) or the group's own then, by `lineage`, the nearest ancestor's (group reads); the tenant's; the platform's; the deployment value; the declared default. A scope that a declaration does not list is skipped. A key with no value anywhere is absent from the answer. A selected stored value whose definition is incompatible is `unavailable`; it never falls through.

Account and group are separate reads and are never combined.

The tenant of a request comes only from the verified site binding, never from `site.host-names`, which records requested names. An unbound host is refused unless it is the installation's public host, which may administer a tenant by naming `tenantId`.

| Viewer | Reads |
|---|---|
| Anonymous | `public` platform and tenant values; a group or account read is `unauthenticated` |
| Signed in, tenant read | `members` values if a member of the tenant, else `public` |
| Signed in, group read | `members` as member of that group or with `configuration.settings:view` on it; `public` as a member of its tenant; else `forbidden` |
| Signed in, account read | Their own account only, up to `members` |
| Server code | What it asks for, up to `server`; it must have authorised its caller first |

## Declaring a setting

The layer's keys use the reserved namespaces `site`, `organisation`, `contact`, `social`, `legal` and `seo`. Hosts and other layers declare their own:

```ts
const demoEnabled = defineConfigurationSetting({
  key: 'demo.enabled', owner: 'demo', version: 1, validate: async ({ value }) => typeof value === 'boolean',
  schema: z.boolean(), scopes: ['platform'], visibility: 'public', sensitivity: 'organisational',
  risk: 'low', default: false, locked: true,
})
```

```ts
type ConfigurationScopeKind = 'platform' | 'tenant' | 'group' | 'account'
type ConfigurationVisibility = 'public' | 'members' | 'server'          // ascending
type ConfigurationRisk = 'low' | 'medium' | 'high' | 'critical'
type ConfigurationSensitivity = 'organisational' | 'possibly-personal'

interface ConfigurationSettingDeclaration<Value = unknown> {
  key: string                      // /^[a-z][a-z0-9-]{0,39}\.[a-z][a-z0-9-]{0,62}$/
  owner?: string                   // required by composeConfiguration
  version?: number                 // positive integer; required by composeConfiguration
  validate?: (context: ConfigurationValidationContext) => Promise<boolean>  // required by composeConfiguration
  schema: z.ZodType<Value>
  scopes: readonly ConfigurationScopeKind[]                             // non-empty
  inherits?: 'lineage' | 'none'    // default lineage
  visibility: ConfigurationVisibility   // an account setting is never public
  sensitivity: ConfigurationSensitivity
  risk: ConfigurationRisk
  default?: Value                  // must satisfy schema
  locked?: boolean                 // deployment only; no run-time change
  accountOperational?: boolean     // must be true, with organisational sensitivity, for account scope
}
interface ConfigurationValidationContext {
  scope: ConfigurationScopeKind | 'deployment'
  scopeId: string | null; tenantId: string | null
  key: string; value: unknown; definitionVersion: number
  phase: 'request' | 'activation' | 'deployment'
  transition?: { kind: 'definition-migration' | 'rollback'; previousDefinition: ConfigurationDefinition | null; previousValue: unknown }
}
interface ConfigurationDefinition {          // the evidence kept with changes, values and history
  owner: string; version: number; schema: Record<string, unknown>; scopes: readonly ConfigurationScopeKind[]
  visibility: ConfigurationVisibility; sensitivity: ConfigurationSensitivity; risk: ConfigurationRisk
  inherits: 'lineage' | 'none'; locked: boolean; accountOperational: boolean; default?: unknown
}
```

Owner duties: a validator is side-effect free; `false` refuses and rejection or throwing is `unavailable`. Change the meaning of a schema refinement only with a new `version`. Never declare a secret, personal data or another artefact's policy. Malformed, duplicate or reserved keys and a default the schema refuses fail at startup.

A stored value made under an older definition is not used. It moves only through a governed `definition-migration` (newer version, same owner, `expectedRevision` of the stored value). A `rollback` restores a historical previous value that is still compatible, under the same rules. Neither rewrites history. Values stored before definitions were recorded are reported `legacy-unverified`.

## Native catalogue

P, T, G are platform, tenant and group. All lineage-inherited; none locked. Text is NFC-normalised, white space collapsed and trimmed, without control, format or private-use characters, and is always rendered as text.

| Key | Value | Scopes | Visibility | Sensitivity | Risk | Default |
|---|---|---|---|---|---|---|
| `site.name` | text 1–80 | P T | public | organisational | medium | |
| `site.host-names` | 1–10 distinct `HostName` | T | server | organisational | high | |
| `site.tagline` | text 1–160 | P T G | public | organisational | low | |
| `site.default-locale` | `Locale` | P T | public | organisational | medium | `en-GB` |
| `site.logo` | `AssetReference` | P T G | public | organisational | medium | |
| `site.default-theme` | `Code` | P T G | public | organisational | low | |
| `organisation.legal-name` | text 1–200 | P T G | public | organisational | high | |
| `organisation.trading-name` | text 1–200 | P T G | public | organisational | medium | |
| `organisation.registration` | `{ jurisdiction, number }` (`GB` or `GB-ENG`; text 1–40) | P T G | public | organisational | high | |
| `organisation.tax-number` | `{ scheme: Code, number }` (text 1–40) | P T G | public | organisational | high | |
| `organisation.registered-address` | `PostalAddress` | P T G | public | possibly-personal | high | |
| `organisation.postal-address` | `PostalAddress` | P T G | public | possibly-personal | medium | |
| `contact.general` | `ContactPoint` | P T G | public | possibly-personal | medium | |
| `contact.data-protection` | `ContactPoint` plus optional `identityId`; at least one field | P T G | public | possibly-personal | high | |
| `contact.security` | `ContactPoint` plus optional `policy`, `encryption` (HTTPS), `acknowledgements` (`Link`), `preferredLanguages` (≤10 `Locale`) | P T | public | possibly-personal | high | |
| `social.links` | 0–20 `{ network, url: Link }`; network `bluesky`, `facebook`, `github`, `instagram`, `linkedin`, `mastodon`, `threads`, `tiktok`, `x`, `youtube`, `other` | P T G | public | organisational | low | |
| `legal.links` | `{ privacy, terms, cookies?, accessibility?, 'modern-slavery'? }` of `Link` | P T G | public | organisational | high | |
| `seo.description` | text 1–300 | P T G | public | organisational | low | |
| `seo.image` | `AssetReference` | P T G | public | organisational | low | |
| `seo.title-template` | text 1–80 with exactly one `%s` | P T | public | organisational | low | |

```ts
type HostName = string   // lower-case DNS name ≤253, no scheme, port or path
type Locale = string     // structural BCP 47, ≤35
type Code = string       // lower-case letters and digits joined by hyphens, ≤64
type Link = string       // credential-free https URL ≤2048, or a same-site path ≤512 without '//' prefix or '..'
type AssetReference = { assetId: string; alt: string }          // assetId ≤200, alt ≤250; the host's asset store
type PostalAddress = { lines: string[]; locality?: string; region?: string; postcode?: string; country: string }
// 1–4 lines of ≤120; locality, region ≤120; postcode ≤20; country ISO 3166-1 alpha-2
type ContactPoint = { email?: string; phone?: string; url?: string }  // at least one; E.164 phone; https url
```

The same shapes are exported as `…Schema` values (`safeTextSchema`, `linkSchema`, `httpsUrlSchema`, `sitePathSchema`, `emailSchema`, `phoneNumberSchema`, `localeSchema`, `countryCodeSchema`, `codeSchema`, `hostNameSchema`, `assetReferenceSchema`, `postalAddressSchema`, `contactPointSchema`), with `CONFIGURATION_SETTINGS`, `SOCIAL_NETWORKS`, `buildConfigurationCatalogue`, `configurationDefinition`, `validateConfigurationDeclarations`, `resolveConfiguration`, `highestRisk`, `riskRank`, `visibilityRank`, `canonicalJson` and `meetsAssurance(subject, requirement)`.

## Public types

Identifiers of tenants, groups, identities and changes are canonical lower-case UUIDv7. Instants are ISO 8601 UTC. A digest is lower-case hex SHA-256 of the value's `canonicalJson` (object keys sorted, `undefined` omitted, finite numbers only).

```ts
interface ConfigurationAssurance { level: 'aal1' | 'aal2' | 'aal3'; phishingResistant: boolean; authenticatedAt: string }
interface ConfigurationSubject { identityId: string; kind: 'person' | 'service'; assurance: ConfigurationAssurance }

type ConfigurationProvenance =
  | { source: 'locked' | 'account' | 'tenant' | 'platform' | 'deployment' | 'default' }
  | { source: 'group'; groupId: string }
interface ConfigurationEffectiveRevision {
  definitionOwner: string | null; definitionVersion: number | null
  revision: string | null; effectiveAt: string | null
  qualification: 'recorded' | 'legacy-unverified' | 'deployment' | 'default'
}
interface ConfigurationAnswer {
  values: Record<string, unknown>
  provenance: Record<string, ConfigurationProvenance>
  revisions?: Record<string, ConfigurationEffectiveRevision>   // server answers
  unavailableKeys?: string[]                                   // administration reads only
}

type ConfigurationChangeTarget =
  | { scope: 'platform' }
  | { scope: 'tenant'; tenantId: string; governingGroupId: string }
  | { scope: 'group'; groupId: string }
  | { scope: 'account' }                       // always the requester's own
type ConfigurationScopeReference =
  | { scope: 'platform' } | { scope: 'tenant'; tenantId: string }
  | { scope: 'group'; groupId: string } | { scope: 'account'; identityId: string }
type ConfigurationTransition = {
  kind: 'definition-migration' | 'rollback'; key: string
  expectedRevision: string | null; historyChangeId?: string    // historyChangeId exactly for rollback
}
type ConfigurationChangeRequest = {
  target: ConfigurationChangeTarget
  set: Record<string, unknown>                 // 1 to limits.keysPerChange; null clears
  expected: Record<string, string | null>      // digest of each key's value at this scope as seen; null if none
  justification: { reasonCode: string; reference?: string }    // reference ≤200
  transition?: ConfigurationTransition         // exactly one key
  requestId: string                            // UUID; idempotency key
  effectiveFrom?: string
}
interface ConfigurationChange {
  changeId: string
  definitions?: Record<string, ConfigurationDefinition> | null
  transition?: ConfigurationTransition | null
  target: ConfigurationChangeTarget
  governingGroupId: string; tenantId: string | null; requesterId: string
  risk: ConfigurationRisk; policyRevision: string; procedureRef?: string
  keys: readonly string[]; set: Record<string, unknown>
  justification: { reasonCode: string; reference?: string }
  digest: string
  status: 'pending' | 'applied' | 'rejected' | 'cancelled' | 'expired' | 'conflicted'
  blockedBy: readonly ('procedure' | 'hold' | 'scheduled' | 'dependency' | 'evidence' | 'retry')[]
  reasonCode: string | null
  requestedAt: string; effectiveFrom: string | null; expiresAt: string | null; decidedAt: string | null
  correlationId: string
}
interface ConfigurationDocument {
  format: 'nuxt4-layers.configuration'; version: 1
  scope: 'platform' | 'tenant' | 'group'; exportedAt: string
  values: Record<string, unknown>              // 1 to limits.keysPerChange
}
```

Each has a matching exported schema (`configurationChangeRequestSchema`, `changeTargetSchema`, `scopeReferenceSchema`, `subjectSchema`, `configurationDocumentSchema`, `configurationEventSchema` and so on). Exported constants include `CHANGE_STATUSES`, `CONFIGURATION_POLICY_DEFINITION` and `SETTING_KEY_PATTERN`; `CONFIGURATION_CONTRACT_VERSION` is 2.

## Server functions

```ts
function getConfiguration(input: { tenantId?: string; groupId?: string; accountId?: string
  keys?: readonly string[]; visibility: ConfigurationVisibility }): Promise<ConfigurationAnswer | null>
function readConfigurationForViewer(input: { subject: ConfigurationSubject | null; tenantId: string | null
  groupId?: string; account?: boolean }): Promise<ConfigurationAnswer | null>
function getConfigurationTenantForHost(host: string): Promise<string | null>

function getConfigurationChanges(): {
  request(i: { subject: ConfigurationSubject; request: unknown; correlationId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  decide(i: { subject: ConfigurationSubject; changeId: string; changeDigest: string; decision: 'approve' | 'reject'
    requestId: string; correlationId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  cancel(i: { subject: ConfigurationSubject; changeId: string; correlationId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  get(i: { subject: ConfigurationSubject; changeId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  readScope(i: { subject: ConfigurationSubject; target: ConfigurationChangeTarget; tenantId?: string | null }): Promise<ScopeView>
}
function listConfigurationHistory(input: { subject: ConfigurationSubject; target: ConfigurationChangeTarget
  limit?: number; tenantId?: string | null }): Promise<HistoryEntry[]>            // newest first; limit ≤ limits.pageItems

function exportConfiguration(input: { scope: ConfigurationScopeReference }): Promise<ConfigurationDocument>  // not account
function requestConfigurationImport(input: { subject: ConfigurationSubject; document: unknown
  target: ConfigurationChangeTarget; justification: { reasonCode: string; reference?: string }; requestId: string; correlationId: string }): Promise<ConfigurationChange>

function migrateConfigurationDatabase(): Promise<string[]>
function runConfigurationMaintenance(): Promise<{ expired: number; applied: number; rejected: number
  retention: { history: number; changes: number } }>
function relayConfigurationOutbox(input: { publish: (event: ConfigurationEvent) => Promise<void>; limit?: number }): Promise<number>  // limit ≤ limits.maintenanceBatch
function applyConfigurationIdentityEvent(event: unknown): Promise<boolean>       // true when newly applied
function syncConfigurationTenants(tenants: readonly { tenantId: string; state: 'active' | 'closing' | 'closed' }[]): Promise<number>  // ≤ limits.maintenanceBatch

function disposeConfigurationGroup(input: { groupId: string; correlationId: string }): Promise<void>
function disposeConfigurationTenant(input: { tenantId: string; correlationId: string }): Promise<void>
function disposeConfigurationAccount(input: { identityId: string; correlationId: string }): Promise<void>
function exportConfigurationAccountData(input: { identityId: string }): Promise<{ identityId: string; values: unknown[]; history: unknown[] }>
function exportConfigurationTenantData(input: { tenantId: string }): Promise<{ tenantId: string; values: unknown[]; history: unknown[] }>

interface ScopeView {
  viewerId: string; tenantId: string | null; target: ConfigurationChangeTarget; closed: string | null
  declarations: { key: string; owner: string; version: number; risk: ConfigurationRisk; visibility: ConfigurationVisibility
    sensitivity: ConfigurationSensitivity; inherits: 'lineage' | 'none'; schema: Record<string, unknown> }[]  // locked keys omitted
  values: Record<string, unknown>          // set at this scope
  digests: Record<string, string>          // the `expected` of a request
  storedRevisions?: Record<string, string>
  inForce: ConfigurationAnswer | null
  openChanges: ConfigurationChange[]
}
interface HistoryEntry {
  changeId: string; key: string; previous: unknown; next: unknown; appliedAt: string
  previousDefinition?: ConfigurationDefinition | null; nextDefinition?: ConfigurationDefinition | null
  transition?: ConfigurationTransition | null
}
```

Behaviour:

- `getConfiguration` performs **no authorisation**: call it only from trusted server code, never with a browser-supplied identifier. It answers `null` for an unknown, closed or deleted tenant, group or account, or a personal group; `accountId` with `groupId` or `tenantId` is `validation-failed` (`account-alone`).
- `export…`, `dispose…`, `sync…`, maintenance, relay and Identity events are operator or trusted-service operations with no HTTP route; the host authorises them.
- An import requests, as one change, only the keys that differ. It never bypasses a rule.
- `decide` forwards the decision to Workflow; Configuration keeps no vote of its own.
- Server functions reject with `ConfigurationFailure(code, reason?)`.
- Other artefacts get values through ports the host fills with these functions; Configuration imports none of them.

## Qualified effective answers

Alongside the plain answers, a qualified per-key answer.

```ts
type Instant = string
type ScopeContext =
  | { kind: 'platform' } | { kind: 'tenant'; tenantId: string }
  | { kind: 'group'; tenantId: string; groupId: string } | { kind: 'account'; identityId: string }
type EffectiveEntry = {
  key: string
  status: 'effective' | 'absent' | 'unconfigured' | 'unavailable'
  value?: unknown                                   // only when effective
  source?: { kind: string; reference?: string; revision: string }  // reference omitted where restricted
  definitionVersion?: number
  validFrom?: Instant; validUntil?: Instant
}
type ScopeEffectiveAnswer = { context: ScopeContext; observedAt: Instant; revision: string
  completeness: 'complete' | 'partial' | 'unavailable'; entries: readonly EffectiveEntry[] }
type HistoricalAnswer = ScopeEffectiveAnswer & { at: Instant }

function resolveScopeEffective(caller: ConfigurationSubject, input: { context: ScopeContext; keys: readonly string[]
  atomicRequired: boolean }): Promise<ScopeEffectiveAnswer>
function resolveHistorical(caller: ConfigurationSubject, input: { context: ScopeContext; keys: readonly string[]
  at: Instant }): Promise<HistoricalAnswer>
```

- One entry per requested key (at most `limits.keysPerResolve`). `absent` is an optional key with no value; `unconfigured` is a key a mode requires with none; neither is `null`, which is a value only where the schema allows it.
- `revision` in `source` is a non-empty string for every effective entry, including deployment and default values, stable while the value and its definition are unchanged.
- A partial answer names unavailable keys and substitutes nothing. With `atomicRequired`, unless every key is qualified from one snapshot the whole answer is `unavailable`.
- A historical read uses the definitions, ownership and values then in force; without enough evidence it answers `partial` or `unavailable`, never today's value. It needs `configuration.history:view`.
- A consumer records the revision it relied on for consequential decisions, and decides separately what a later change means.

The validator context gains an optional `effective?: { inherited?: unknown }`, the value that would apply without the candidate, so that an owner can allow narrowing only. Validators must accept its absence by refusing anything they cannot judge.

### Qualified Message Queue policy snapshot (target v2)

Existing `defineConfigurationSetting` and `resolveScopeEffective(caller,{context,keys,atomicRequired:true})` remain unchanged. The MQ owner registers its twelve integer definitions, server visibility, version 1, exact bounds and cross-key base/max retry constraint. The bounds, defaults and authority for each are owned by Message Queue: *Configuration* (§5.1) in the entry *Message Queue conceptual design* of [RESOURCES.md](RESOURCES.md). Configuration enforces them only through the registered declarations. The keys are: max-claim-bytes, max-fanout, max-active-deliveries, max-custody, max-attempts, max-replays, retry-base-seconds, retry-max-seconds, retention-days, worker-concurrency, metadata-retention-days, backup-retention-days (all prefixed message-queue.). worker-concurrency and backup-retention-days allow platform scope only; remaining keys platform/tenant. No group/account/resource override. A tenant snapshot includes the inherited platform-only keys; no tenant substitute or partial fallback. Installation uses platform scope within the verified installation, never a fabricated tenant.

```ts
type QualifiedScopeSnapshot = ScopeEffectiveAnswer & { installationId:string; validUntil:Instant;
  evidenceRef:string }
function resolveQualifiedScopeSnapshot(caller: ConfigurationSubject, input:{
  context:Extract<ScopeContext,{kind:'platform'|'tenant'}>;
  keys:readonly string[]; atomicRequired:true
}):Promise<QualifiedScopeSnapshot>
```

This additive target refinement of effective-settings uses one atomic revision, current active scope and independently verified caller. Exact unique requested keys must all have status effective, source revision, definitionVersion and qualified value; unknown, absent, stale, conflicting or unconfigured required entry makes completeness unavailable. EvidenceRef binds exact installation, scope, requested keys, snapshot revision and observation; validUntil is the earliest current source/authority validity, next known transition, or `limits.snapshotValiditySeconds` after observation, which policy defines. Re-read to confirm matching complete revision immediately before application and do not extend a stale answer. Definitions remain owner-owned; Configuration does not enforce MQ business retry or retention conditions beyond registered constraints, never reads MQ tables or waits for MQ. The old v1 map and existing v2 qualified reads are not changed.

## Resource contexts

`getConfigurationResources(): ResourceSettings<ConfigurationSubject>` is the server entry. A domain registers its own resource types; registration is trusted, server-side and at startup, with one owner per type. It reconciles Booking's need for offering and pool settings.

```ts
type ResourceContext = { tenantId: string; ownerGroupId: string; owner: string; type: string; id: string }
type ContextProof = { context: ResourceContext; revision: string; observedAt: Instant; validUntil: Instant; active: boolean }
type ResourceRegistration = { owner: string; type: string; keys: readonly string[]; fallback: 'group'|'tenant'|'none'; contractVersion: string
  qualify(context: ResourceContext): Promise<ContextProof | null>
  validate(context: ResourceContext, candidate: Readonly<Record<string, unknown>>): Promise<{ valid: boolean; reason?: string }> }
type EffectiveAnswer = { context: ResourceContext; observedAt: Instant; revision: string; completeness: 'complete'|'partial'|'unavailable'; entries: readonly EffectiveEntry[] }
type ResourceChange = { context: ResourceContext; requestId: string; expectedRevision: string; changes: readonly { key: string; operation: 'set'|'clear'; value?: unknown }[]; effectiveFrom?: Instant; purpose: string; procedureRef?: string }
type ChangeReceipt = { requestId: string; status: 'accepted'|'pending'|'applied'|'rejected'|'cancelled'|'expired'|'conflicted'|'unknown'; revision?: string; reason?: string }
interface ResourceSettings<C> {
  registerResourceContext(registration: ResourceRegistration): Promise<{ registered: boolean; revision?: string }>
  resolveEffective(caller: C, input: { context: ResourceContext; keys: readonly string[]; atomicRequired: boolean }): Promise<EffectiveAnswer>
  requestChange(caller: C, change: ResourceChange): Promise<ChangeReceipt>
  reconcileCommand(caller: C, input: { context: ResourceContext; requestId: string }): Promise<ChangeReceipt>
}
```

- A definition is immutable within its version; an incompatible duplicate registration is refused.
- `qualify` is independent and read-only and never waits on the originating change. A missing, inactive, stale or mismatched proof refuses.
- The domain owner validates its business constraints; Configuration owns values, revisions, history and atomic application.
- Resolution is resource, then only the registered fallback's eligible chain (group and ancestors, tenant, platform, deployment, default); `none` is the resource value, deployment and default only. No implicit account fallback, no resource hierarchy, no fabricated group. An invalid selected value, stale proof, denied access or unqualified constraint never falls through.
- With `atomicRequired`, every required key, and the qualified absence of each optional key, comes from one revision, else the answer is `unavailable`. A pending or staged value is never effective.
- Only registered keys are read or written. `set` requires `value`; `clear` forbids it.
- The same `requestId` with the same content returns the recorded receipt; with different content it is `rejected` (`idempotency-conflict`). A timeout after a possible effect is `unknown`: reconcile the same `requestId`; never issue a new one.
- Expected revision, permission, owner validation, policy and constraints are checked both at admission and at activation.
- A consumer that cannot get a complete answer refuses the dependent commitment; for example, Booking registers its offering and pool types and keys, and maps one full answer into its rules.
- Changes need `configuration.resource-settings:manage` and the domain's own authority. Transferring or closing a resource never moves its settings silently.

## Client functions and components

```ts
function useConfiguration(options?: { signedIn?: boolean; groupId?: MaybeRefOrGetter<string | undefined> }): {
  data; values; value<T>(name: string): ComputedRef<T | undefined>; error; status; refresh }
function useConfigurationHead(): void       // title template, lang, description, og:site_name from public values
function useConfigurationAdministration(): {
  history(scope); readScope(scope); requestChange(body); decide(change, 'approve' | 'reject'); cancel(change) }
type ConfigurationAdminScope =
  | { scope: 'platform' } | { scope: 'tenant'; governingGroupId: string; tenantId?: string }
  | { scope: 'group'; groupId: string } | { scope: 'account' }
```

Also auto-imported for custom screens: `useConfigurationAdminScope`, `useConfigurationRoutes`, `useConfigurationText`, `hasConfigurationMessage`, `useConfigurationAction` and `configurationErrorOf`. They decide nothing: the server checks every request again.

| Component | Properties; events and slots |
|---|---|
| `ConfigurationSiteName` | none |
| `ConfigurationOrganisationDetails`, `ConfigurationSocialLinks`, `ConfigurationLegalLinks` | `groupId?` |
| `ConfigurationContact` | `kind?: 'general' \| 'data-protection'` (default `general`), `groupId?` |
| `ConfigurationAlert` | `tone?: 'error' \| 'success' \| 'info' \| 'warning'`, `title?`, `focusOnMount?`; default slot |
| `ConfigurationSettingsAdmin`, `ConfigurationChangesAdmin`, `ConfigurationHistoryAdmin` | `scope: ConfigurationAdminScope` |
| `ConfigurationScopeChooser` | `scope?`, `groupId?`, `governingGroupId?`, `tenantId?` |
| `ConfigurationNavigation` | `scope`, `current: 'settings' \| 'changes' \| 'history'`, `pendingCount?` |
| `ConfigurationSettingEditor` | `declaration`, `view`, `scope`; emits `changed` |
| `ConfigurationValueField`, `ConfigurationNavigationIcon` | Parts of the editor and navigation; not intended for direct use |

Components with no value render nothing.

## HTTP API

Prefix `/api/configuration`. The subject comes from the host's resolver and the tenant from the host name, never from the request.

| Method and path | Who | Input | Success |
|---|---|---|---|
| `GET /public` | Anyone | none | 200 `ConfigurationAnswer`; `cache-control: public` with `max-age` from `limits.publicCacheSeconds`, `etag`, `vary: Host`; 304 |
| `GET /` | Signed in | `groupId?` or `scope=account` | 200 `ConfigurationAnswer` |
| `GET /admin` | Read permission; own account | `scope`, `groupId?`, `governingGroupId?`, `tenantId?` | 200 `ScopeView` |
| `POST /changes` | Manage permission; own account | `ConfigurationChangeRequest` | 200 applied, 202 pending; `ConfigurationChange` |
| `GET /changes/{id}` | Requester, decider, viewer | none | 200 `ConfigurationChange` |
| `POST /changes/{id}/decision` | Eligible participant | `{ changeDigest, decision, requestId }` | 200 `ConfigurationChange` |
| `POST /changes/{id}/cancel` | Requester | none | 200 `ConfigurationChange` |
| `GET /history` | Read permission; own account | as `/admin`, plus `limit?` | 200 `HistoryEntry[]` |

Bodies and queries are strict: unknown fields are `validation-failed`. State-changing requests need an `Origin` (or `Referer`) on the request's own host. An `x-correlation-id` UUID is honoured. Protected responses are `private, no-store`. A tenant's host reaches only that tenant's and the platform's scopes and changes.

## Further operations

Additional server functions and routes, equivalent in permission, validation and outcome. Lists are cursor-paged (`{ items, nextCursor?, observedAt }`, at most `limits.pageItems` per page), filtered by authority before counting, with stable ordering.

| Operation | HTTP under `/api/configuration` | Permission | Input → output |
|---|---|---|---|
| `describeCatalogue` | `GET /catalogue` | view | context, key or prefix, cursor → authorised declarations |
| `resolveScopeEffective`, `resolveHistorical` | `GET /effective`, `GET /history/effective` | view; history | as above |
| `previewChange` | `POST /changes/preview` | manage | change request → candidate digest, current and proposed values, validation, required assurance and procedure; commits nothing |
| `listChanges` | `GET /changes` | view | scope, status, key, risk, interval, cursor → changes |
| `reconcileCommand` | `GET /commands/{requestId}` | requester, view | → recorded receipt or `unknown` |
| `listHistoryPage` | `GET /history/page` | history | scope, key, interval, cursor → entries |
| `previewRollback`, `requestRollback`, `previewMigration`, `requestMigration` | `POST /changes/rollback[/preview]`, `POST /changes/migration[/preview]` | manage | revision or new definition, expected revision → preview or `ConfigurationChange` |
| `exportConfigurationPage` | `POST /export` | export | scope, keys, history interval?, cursor → export page |
| `previewImport`, `requestImport` | `POST /import[/preview]` | import and manage | document, target → differences, or one change |
| `querySummary` | `GET /reports/summary` | reports | scope, interval, dimensions → qualified counts, never values |
| `getStatus`, `recoverWork` | `GET /status`, `POST /operations/recover` | operations | safe health; exact job and request identifier → receipt |
| `disposeScope` | server only | lifecycle | owner event or rights instruction, holds, request identifier → `{ disposed, held, remaining, complete }` |

```ts
type Page<T> = { items: readonly T[]; nextCursor?: string; observedAt: Instant }
type Paging = { cursor?: string; limit?: number }                       // limit ≤ limits.pageItems
type Interval = { from: Instant; until: Instant }
type Write = { requestId: string; justification: { reasonCode: string; reference?: string }; correlationId: string }
type CatalogueEntry = ScopeView['declarations'][number]
type Preview = { candidateDigest: string; current: Record<string, unknown>; proposed: Record<string, unknown>
  problems: readonly { key: string; reason: string }[]; risk: ConfigurationRisk
  requiredAssurance: AssuranceRequirement; procedure: ProcedureRequirement }
type RollbackInput = { target: ConfigurationChangeTarget; key: string; historyChangeId: string; expectedRevision: string | null }
type MigrationInput = { target: ConfigurationChangeTarget; key: string; value: unknown; expectedRevision: string }
type ExportEntry = { key: string; owner: string; definitionVersion: number; operation: 'set' | 'clear'
  value?: unknown; provenance: ConfigurationProvenance }
type ExportPage = { format: 'configuration'; version: 2; installationId: string; observedRevision: string; observedAt: Instant
  entries: readonly ExportEntry[]; history?: readonly HistoryEntry[]; nextCursor?: string; coverage: 'complete' | 'partial' }
type ImportPreview = { changed: readonly string[]; unchanged: readonly string[]; redacted: readonly string[]
  problems: readonly { key: string; reason: string }[] }
type SummaryRow = { dimensions: Record<string, string>; measure: string; count: number }
type Status = { ready: boolean; revision: string; unavailable: readonly string[]; pending: number; overdue: number
  oldestOverdueSeconds?: number; lastMaintenanceAt?: Instant }
type LifecycleReceipt = { requestId: string; disposed: number; held: number; remaining: number; complete: boolean }

// Each rejects with ConfigurationFailure; `caller` is a verified subject.
interface ConfigurationTargetOperations {
  describeCatalogue(caller: ConfigurationSubject, i: Paging & { context: ScopeContext; key?: string; prefix?: string }): Promise<Page<CatalogueEntry>>
  previewChange(caller: ConfigurationSubject, i: ConfigurationChangeRequest & { effectiveFrom?: Instant }): Promise<Preview>
  listChanges(caller: ConfigurationSubject, i: Paging & { target: ConfigurationChangeTarget; status?: ConfigurationChange['status']
    key?: string; risk?: ConfigurationRisk; interval?: Interval }): Promise<Page<ConfigurationChange>>
  reconcileCommand(caller: ConfigurationSubject, i: { requestId: string }): Promise<ChangeReceipt>
  listHistoryPage(caller: ConfigurationSubject, i: Paging & { target: ConfigurationChangeTarget; key?: string; interval?: Interval }): Promise<Page<HistoryEntry>>
  previewRollback(caller: ConfigurationSubject, i: RollbackInput): Promise<Preview>
  requestRollback(caller: ConfigurationSubject, i: RollbackInput & Write): Promise<ConfigurationChange>
  previewMigration(caller: ConfigurationSubject, i: MigrationInput): Promise<Preview>
  requestMigration(caller: ConfigurationSubject, i: MigrationInput & Write): Promise<ConfigurationChange>
  exportConfigurationPage(caller: ConfigurationSubject, i: Paging & { scope: ConfigurationScopeReference; keys?: readonly string[]; history?: Interval }): Promise<ExportPage>
  previewImport(caller: ConfigurationSubject, i: { document: ConfigurationDocument | ExportPage; target: ConfigurationChangeTarget }): Promise<ImportPreview>
  requestImport(caller: ConfigurationSubject, i: Write & { document: ConfigurationDocument | ExportPage; target: ConfigurationChangeTarget }): Promise<ConfigurationChange>
  querySummary(caller: ConfigurationSubject, i: Paging & { target: ConfigurationChangeTarget; interval: Interval
    dimensions: readonly ('tenant' | 'scope' | 'namespace' | 'status' | 'risk' | 'reason')[] }): Promise<Page<SummaryRow>>
  getStatus(caller: ConfigurationSubject): Promise<Status>
  recoverWork(caller: ConfigurationSubject, i: { jobId: string; requestId: string }): Promise<ChangeReceipt>
  disposeScope(i: { scope: ConfigurationScopeReference; instructionRef: string; holds: readonly string[]; requestId: string }): Promise<LifecycleReceipt>
}
function getConfigurationOperations(): ConfigurationTargetOperations
```

HTTP takes the same fields as the query or JSON body without `caller`, and `correlationId` from the header. `requestImport` with more changed keys than `limits.keysPerChange` is `capacity-exceeded`: submit them in groups.

The export page is `{ format: 'configuration', version: 2, installationId, observedRevision, observedAt, entries: { key, owner, definitionVersion, operation: 'set' | 'clear', value?, provenance }[], history?, nextCursor?, coverage }` of at most `limits.pageBytes`. Import accepts this and the version 1 document; it treats every entry as a proposal, rejects unknown fields and locked keys, and transfers no access, approval or source identity.

## Changes

Every change is a recorded change request, whatever its risk.

1. Each key is declared, settable at the scope, not locked and valid.
2. The scope exists and, for a tenant, the governing group is a root group of it.
3. The requester is a person, not a service identity, and holds the scope's manage permission now (strong read).
4. The scope is writable: a closing tenant, or an archived or orphaned group, is `conflict`.
5. The owner's validator accepts, and legal constraints allow the change.
6. Policy is evaluated. The requester meets the assurance it and the constraints require, else `insufficient-assurance`.
7. Expected digests match.

Risk is the highest declared risk of the keys. It is a fact given to policy; it causes nothing by itself. With no procedure, hold or future instant required, the change applies at once.

| From | Event | To |
|---|---|---|
| request | nothing blocks | `applied` |
| request | policy refuses | nothing recorded; `conflict` |
| request | procedure, hold, future instant or evidence outstanding | `pending`, with `blockedBy` |
| `pending` | every block cleared | `applied` |
| `pending` | Workflow or policy refuses | `rejected` |
| `pending` | expiry set by policy is reached | `expired` (no expiry without one) |
| `pending` | requester cancels | `cancelled` |
| `pending` | expected values or definitions changed | `conflicted` |

Applying re-checks scope, permission, rules, definitions and expected values in one transaction; a failing port leaves the request `pending`. A patch applies entirely or not at all. Where policy requires separation, neither the requester nor an identity they control counts, and a completion must bind this `changeId`, `digest` and the current policy revision. A changed policy follows its stated in-flight rule, else the request is re-evaluated; it is never silently weakened.

**Retries.** A repeated `requestId` with the same content returns the recorded change; with different content it is `conflict` (`idempotency-conflict`). After a lost response, use `reconcileCommand`.

## Errors

HTTP errors are `{ code, messageKey, reason? }`; server functions throw `ConfigurationFailure`.

| Code | Status | Meaning | Caller |
|---|---|---|---|
| `unauthenticated` | 401 | No signed-in subject | Sign in |
| `forbidden` | 403 | Refused, or the thing does not exist; never says which | Do not retry |
| `insufficient-assurance` | 403 | Step-up needed | Step up, repeat |
| `validation-failed` | 400 | Invalid input; `reason` is a code | Correct |
| `conflict` | 409 | State moved or a rule refused; `reason` is a code | Reload, decide again |
| `unavailable` | 503 | A port, rule, store or definition cannot answer | Retry later; after a write, reconcile first |
| `capacity-exceeded` | 429 | A policy limit is reached | Reduce or back off |
| `unconfigured` | 503 | A required rule or binding is missing | Fix the composition or policy |

Conflict reasons (`CONFIGURATION_CONFLICT_REASONS`): `values-changed`, `scope-closing`, `scope-read-only`, `own-request`, `controlled-identity`, `already-decided`, `not-open`, `change-differs`, `requirement-raised`, `not-governing`, `permission-lost`, `setting-changed`, `host-taken`, `idempotency-conflict`, `policy-unavailable`, `procedure-required`, `procedure-invalid`, `hold-active`, `time-unavailable`, `evidence-unavailable`, `dependency-unavailable`, `incompatible-definition`, `limit-exceeded`. Validation reasons are codes such as `unknown-setting`, `not-settable-here`, `locked-setting`, `owner-constraint`, `reference-missing` or a value schema's code.

Errors, events and logs never carry a value, name or raw exception. Failures are projected through Error Normalisation; an unrecognised one is `unavailable`.

## Events

Written to the outbox in the same transaction as the fact, delivered at least once and in order by `relayConfigurationOutbox`. A `publish` that rejects leaves the event pending. Deduplicate by `eventId`; a receipt is not proof of any downstream action.

Envelope: `{ eventId, type, occurredAt, correlationId, actorId: string | null, data }`.

| `type` | `data` |
|---|---|
| `configuration.change-requested` | `changeId, scope, scopeId, governingGroupId, keys, risk, blockedBy, policyRevision, expiresAt, effectiveFrom` |
| `configuration.change-held` | `changeId, blockedBy, until?` |
| `configuration.change-decided` | `changeId, outcome: 'applied' \| 'rejected' \| 'expired' \| 'cancelled' \| 'conflicted', participantIds, reasonCode` |
| `configuration.changed` | `scope, scopeId, keys, changeId` |
| `configuration.reset` | `scope, scopeId, reasonCode: 'tenant-disposed' \| 'group-disposed' \| 'account-closed'` |
| `configuration.retention-applied` | `history, changes` |
| `configuration.definition-activated`, `.definition-retired` | `owner, key, previousVersion, version`; only with `definitionEvents` |

`scopeId` is `null` at platform scope. Notify participants from `change-requested`: Configuration sends no mail.

Consumed, through `applyConfigurationIdentityEvent` (idempotent by `eventId`; other types are ignored; a malformed known type is `validation-failed`): `tenant.created`, `tenant.closing`, `tenant.closing-cancelled`, `tenant.closed` (`disposal: 'due' | 'deferred'`), `tenant.disposal-due`, `group.deleted` (`disposal`), `group.disposal-due`, `identity.closed`.

## Permissions

Add `CONFIGURATION_PERMISSIONS` to Authorisation's catalogue, register their resource types (the permission before the colon; the resource is the governing group) and name them in roles explicitly.

| Permission | Risk | Allows, on the governing group |
|---|---|---|
| `configuration.settings:view` | low | Reading a tenant's or group's values (`server` ones too), history and open changes |
| `configuration.group-settings:manage` | medium | Requesting and deciding a group's changes |
| `configuration.tenant-settings:manage` | high | Requesting and deciding a tenant's changes, on one of its root groups |
| `configuration.platform-settings:manage` | critical | Reading, requesting and deciding platform changes, on the platform group |

`CONFIGURATION_TARGET_PERMISSIONS` adds `configuration.resource-settings:manage`, `configuration.history:view`, `configuration.settings:export`, `configuration.settings:import`, `configuration.reports:view`, `configuration.operations:manage` and `configuration.lifecycle:manage`. Export needs view as well; import needs manage. The risk column is a declared classification; assurance comes from policy.

Membership, hierarchy and tenant creation confer nothing.

## Host ports

Every port rejects on failure; Configuration then fails closed, never acting on a null, partial or stale answer.

```ts
type Consistency = 'strong' | 'bounded'
interface ConfigurationSubjectResolver { resolve(event: unknown): Promise<ConfigurationSubject | null> }
interface ConfigurationDirectory {                                   // Identity
  describeGroup(groupId: string, o: { consistency: Consistency }): Promise<{ groupId: string; tenantId: string
    kind: 'personal' | 'standard'; state: 'active' | 'archived' | 'orphaned' | 'deleted'; lineage: readonly string[] } | null>  // root first
  describeActor(identityId: string, o: { consistency: Consistency }): Promise<{ identityId: string; kind: 'person' | 'service'
    personalGroupId: string | null; memberships: readonly { groupId: string; tenantId: string }[] } | null>
}
interface ConfigurationGovernance {                                  // Identity, always strong
  describeGroup(i: { groupId: string; identityId: string; correlationId: string }): Promise<{
    groupId: string; tenantId: string; kind: 'personal' | 'standard'; state: 'active' | 'archived' | 'orphaned' | 'deleted'
    parentId: string | null; rootId: string
    recoveryHoldEndsAt: string | null; controlledIdentityIds: readonly string[] } | null>   // facts given to policy
}
interface ConfigurationAccessDecision {                              // Authorisation
  allows(i: { identityId: string; permission: string; groupId: string; consistency: Consistency }): Promise<boolean>
}
interface ConfigurationTenants { describeTenant(tenantId: string): Promise<{ tenantId: string; state: 'active' | 'closing' | 'closed' } | null> }
interface ConfigurationClock { now(): Date }
interface PostgresPoolLike { query(text: string, values?: readonly unknown[]): Promise<unknown>; connect(): Promise<unknown> }  // pg-compatible
```

Without `tenants`, tenant states come from Identity's events and `syncConfigurationTenants`. Without `clock`, the system clock is used; where time matters the host supplies its qualified clock. The host schedules `runConfigurationMaintenance()` and the relay at `limits.maintenanceIntervalSeconds`.

The exported adapters `configurationDirectoryFromIdentity`, `configurationGovernanceFromIdentity`, `configurationAccessDecisionFromAuthorisation`, `configurationSubjectResolverFromAuthentication`, `configurationGroupResource` and `configurationPermissionRisk` take the providers' functions as arguments, typed structurally. They translate vocabulary, decide nothing and pass failures on.

### Policy and legal ports

```ts
type Limit = number | 'unlimited'
interface ConfigurationLimits {          // every member must be defined
  declarations: Limit; keysPerChange: Limit; keysPerResolve: Limit; lineageDepth: Limit
  valueBytes: Limit; commandBytes: Limit; jsonDepth: Limit; pageItems: Limit; pageBytes: Limit
  pendingPerInstallation: Limit; pendingPerTenant: Limit; maintenanceBatch: Limit
  maintenanceIntervalSeconds: number; retryMinSeconds: number; retryMaxSeconds: number
  providerTimeoutMs: number; publicCacheSeconds: number
  snapshotValiditySeconds: number       // longest life of a qualified scope snapshot
}
type AssuranceRequirement = 'none' | { level: 'aal1' | 'aal2' | 'aal3'; phishingResistant: boolean; maxAgeSeconds: Limit }
type ProcedureFacts = { operation: 'change' | 'rollback' | 'definition-migration' | 'import' | 'read' | 'administration'
  changeId?: string; digest?: string; target: ConfigurationChangeTarget | ResourceContext
  tenantId: string | null; requesterId: string; keys: readonly string[]; definitionVersions: Record<string, number>
  owners: readonly string[]; risk: ConfigurationRisk; sensitivity: ConfigurationSensitivity
  requestedAt: Instant; effectiveFrom?: Instant; recoveryHoldEndsAt?: Instant }
type ProcedureRequirement =
  | { outcome: 'not-applicable'; policyRevision: string; assurance: AssuranceRequirement }
  | { outcome: 'required'; policyRevision: string; assurance: AssuranceRequirement; procedureRequired: boolean
      independentApproval: boolean; holdUntil?: Instant; expiresAt?: Instant }
  | { outcome: 'refused'; policyRevision: string; reason: string }
  | { outcome: 'unavailable' }
type ProcedureCompletion = { procedureRef: string; changeId: string; digest: string
  outcome: 'pending' | 'completed' | 'refused' | 'withdrawn'
  participantIds: readonly string[]; policyRevision: string; outcomeRevision: string; validUntil: Instant }
type RetentionRule = { policyRevision: string; historyDays: Limit; decidedChangeDays: Limit; receiptDays: Limit }

interface ConfigurationPolicyPort {                                  // Policy
  limits(): Promise<{ policyRevision: string; limits: ConfigurationLimits } | 'unavailable'>
  evaluate(facts: ProcedureFacts): Promise<ProcedureRequirement>
  retention(i: { scope: ScopeContext; sensitivity: ConfigurationSensitivity }): Promise<RetentionRule | 'unavailable'>
}
interface ConfigurationConstraintPort {                              // Legal Compliance and Privacy
  check(i: { scope: ScopeContext; keys: readonly string[]; action: 'disclose' | 'change' | 'dispose' }): Promise<{
    allowed: boolean; reason?: string; holds?: string[]; assurance?: AssuranceRequirement
    minimumRetentionDays?: number; maximumRetentionDays?: number } | 'unavailable'>
}
interface ConfigurationWorkflowPort {                                // Workflow
  open(facts: ProcedureFacts, requirement: ProcedureRequirement): Promise<{ procedureRef: string }>   // idempotent by changeId
  status(procedureRef: string): Promise<ProcedureCompletion>
  decide(i: { procedureRef: string; subject: ConfigurationSubject; digest: string; decision: 'approve' | 'reject'
    requestId: string }): Promise<ProcedureCompletion>
  cancel(i: { procedureRef: string; requestId: string }): Promise<void>
}
interface ConfigurationEvidencePort {                                // Audit
  admit(record: { sourceEventId: string; type: string; action: string; risk: ConfigurationRisk; actorId: string | null
    scope: ScopeContext; changeId?: string; outcome: string; occurredAt: Instant; correlationId: string; digest?: string }):
    Promise<{ status: 'accepted'; evidenceId: string } | { status: 'pending' | 'rejected' | 'unavailable' }>
}
```

`CONFIGURATION_POLICY_DEFINITION` is the definition a host registers with Policy: the facts above and the outcomes Configuration enforces. Constraints bind policy: the stronger assurance applies, and retention is kept within legal bounds. Where they cannot both be met, or either port is unavailable, the affected action is refused and disposal is held. Evidence records carry no values; where prior evidence is required and not accepted, the change stays `pending`. Types are `configuration.definition-changed`, `.protected-access`, `.access-denied`, `.change-requested`, `.change-decided`, `.change-applied`, `.change-refused`, `.import-export`, `.lifecycle-changed` and `.recovery`.

## Consumed contracts

| Provider | Used for | When unavailable |
|---|---|---|
| Application PostgreSQL 16 or later | Own schema; scoped runtime and migration roles | Startup rejects; operations `unavailable` |
| Identity contract 1 | Directory, governance facts, tenant lifecycle events | `unavailable`; nothing cached is substituted |
| Authentication | Principal and assurance. A service or guest assertion has no human level: never substitute one | `unauthenticated` or `unavailable` |
| Authorisation | Access decisions; the host binds the current published calls to these shapes | Refused or `unavailable` |
| Clock | `now()` | Timed operations `unavailable`; the system clock is used only when none is composed |
| Policy | Procedure, assurance, retention, expiry and limits | Refused; never a local default |
| Legal Compliance and Privacy | Constraints and holds | Refused; disposal held |
| Workflow | Completion of required procedures | Request stays `pending` |
| Audit | Independent evidence | Affected change stays `pending` |
| Error Normalisation 0.1.0 | Safe failure projection | Generic `unavailable` |
| UI 0.1.0, Theme Manager | Administration screens only | Headless use is unaffected |

## Data rights, retention and security

Values are organisational facts. An address or contact point can still be personal data (a sole trader's home), so it is declared `possibly-personal`: it never reaches events or logs, contact points name a role or mailbox, and a named person is referred to by Identity's identifier and shown through Profile. Change records, approvals and history hold actor identifiers and are personal data.

Maintenance erases history, decided changes and receipts only under a retention rule from policy, within legal bounds; without one nothing is erased, and a change creating `possibly-personal` data is refused. Current values remain until changed or disposed. Disposal is by the owner event or the `dispose…` functions; account disposal follows `identity.closed`. A lawful hold suspends deletion of the affected records only.

Never put a secret, token or credential in a setting. Render text as text. Administration pages are sent with `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.

## Screens and headless surface

| Page | Default path | Scope from the query |
|---|---|---|
| Settings | `/configuration` | `?scope=platform`, `?scope=tenant&governingGroupId=…` (plus `&tenantId=…` on the platform's host), `?scope=group&groupId=…`, `?scope=account` |
| Changes | `/configuration/changes` | As above |
| History | `/configuration/history` | As above; paged; rollback and migration start here |

Screens use `@nuxt-layers/ui` components: include `@nuxt-layers/ui` once in `extends` and import its `tailwind.css`, Theme Manager's `presentation.css` and this package's `tailwind.css` in one Tailwind pipeline. Theme Manager is the only styling authority. Wording is the en-GB `configuration.*` catalogue; label a host's setting with `configuration.setting.<key>`, a category with `configuration.admin.category.<namespace>` and a field with `configuration.field.<name>`. Keep legible `pen-muted-default` on `fill-base-default`, `edge-error-default` on `fill-input-default` and `edge-base-active` on `fill-base-default`.

A screen the host draws itself must still: take the person only from the resolver and the tenant only from the host name; send the headers above; send state changes with a same-host `Origin`; send `requestId`, `expected` digests and the change `digest`, reloading on `values-changed` or `change-differs`; show what a change would do beside what is in force, with risk and provenance; render values as text; present refused and unknown things alike; meet WCAG 2.2 AA in light and dark.

Screens also give `/configuration/operations`, catalogue search, preview before submission, paging, import and export, and `help/` and `i18n/` resources for every state, reason and field.

## Test doubles

A consumer or host test needs no database and no provider. A conforming double:

- implements the functions it uses with the types above, and resolves with `resolveConfiguration` over `buildConfigurationCatalogue(CONFIGURATION_SETTINGS, declarations)`;
- reproduces precedence, locked keys, visibility by viewer, `null` for unknown or closed contexts and `validation-failed` for account plus group or tenant;
- never lets one tenant, group or account see another's values, and answers unknown and refused alike with `forbidden`;
- reproduces the change table, digests, `values-changed`, `change-differs`, `own-request`, assurance, idempotency and `scope-read-only`;
- takes policy, constraints and limits as explicit test input, with no built-in rule or limit of its own;
- can be told to fail: `unavailable` from any port, resolver or store, and `ConfigurationCompositionError` for a missing port;
- reproduces per-key statuses, atomic reads and `unknown` receipts.

Doubles are for tests only: never composed in production, never a fallback, and never a way to skip a permission.

## Acceptance and verification

An implementation claims this contract only with evidence from a real scoped PostgreSQL store and a host that composes within 50 lines from this document alone.

- Catalogue and precedence: every native key, custom declarations, locks, four scopes and resource contexts, absent against `null`, lineage, account and group separation, cross-tenant isolation.
- Control: with no rule, an authorised change applies at once; each rule takes effect and can be changed without a code change; a missing, stale or conflicting rule refuses.
- Change: each state and block, assurance, separation and controlled identity refusal, multi-key atomicity, at most one commit among concurrent requests on one revision, rollback, migration, incompatible definition refusal.
- Surfaces: each server function and route agrees on permission, validation and outcome; strict bodies, origin checks, no enumeration, no value in errors, events or logs.
- Compatibility: a version 1 store migrates with values and history intact, and version 1 effective reads return the same shapes.
- Failure and recovery: restart, interrupted commit and relay, overdue maintenance, clock failure, each missing provider, restore, retention, disposal.
- Capacity (a measured target, not a limit): with 1,000 declarations, 100 tenants, 10,000 active revisions and 20 concurrent callers, resolve 20 keys at p95 ≤250 ms and apply a 20-key change at p95 ≤1 s.
- Presentation: all journeys, keyboard and assistive technology, light and dark, WCAG 2.2 AA.

## Optional Clock presentation preferences (host-declared)

The keys below are **not built in**. A host may declare them; Configuration neither imports nor invokes Clock.

| Key | Default | Accepts |
|---|---|---|
| `clock.locale` | `en-GB` | `localeSchema` |
| `clock.time-zone` | `UTC` | A time zone the server's `Intl` recognises |
| `clock.hour-cycle` | `h23` | `h11`, `h12`, `h23`, `h24` |
| `clock.date-pattern` | `dd/MM/yyyy` | 1–120 characters of the pattern set below |
| `clock.time-pattern` | `HH:mm:ss` | as above |
| `clock.date-time-pattern` | `dd/MM/yyyy HH:mm:ss` | as above |

```ts
import { z } from 'zod'
import { defineConfigurationSetting, localeSchema } from '@nuxt-layers/configuration/contracts'

const timeZone = z.string().min(1).max(100).refine((value) => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true }
  catch { return false }
}, 'invalid-time-zone')
const pattern = z.string().min(1).max(120).regex(/^[A-Za-z0-9 /:.'-]+$/, 'invalid-pattern-characters')

const setting = (key: string, schema: z.ZodType<string>, value: string) => defineConfigurationSetting({
  key, schema, default: value, owner: 'clock-preferences', version: 1, validate: async () => true,
  scopes: ['platform', 'tenant', 'group'], visibility: 'members', sensitivity: 'organisational', risk: 'low',
})

export const clockPresentationDeclarations = [
  setting('clock.locale', localeSchema, 'en-GB'),
  setting('clock.time-zone', timeZone, 'UTC'),
  setting('clock.hour-cycle', z.enum(['h11', 'h12', 'h23', 'h24']), 'h23'),
  setting('clock.date-pattern', pattern, 'dd/MM/yyyy'),
  setting('clock.time-pattern', pattern, 'HH:mm:ss'),
  setting('clock.date-time-pattern', pattern, 'dd/MM/yyyy HH:mm:ss'),
]
```

Pass these in the `catalogue` of the one `composeConfiguration` call, with the host's other declarations. Read them for the signed-in viewer with `readConfigurationForViewer({ subject, tenantId, groupId? })`, or server-side with `getConfiguration({ tenantId, keys, visibility: 'members' })` after the host's own authorisation.

- Configuration checks shape only. It does not show that Clock accepts a pattern; never label one as Clock-validated, and never let a display pattern set a storage format.
- Personal locale and time zone are Profile's. Keep these keys at platform, tenant and group scope unless the host has established a single source of truth with Profile.
- Resolve on the server for each request, serialise only that viewer's values into the request payload, reuse them at hydration, keep personalised responses private and discard them on sign-out.

## Open reconciliation

These need their owners; do not settle them locally.

| Item | State |
|---|---|
| Policy, Legal Compliance and Workflow | No published interface fits these ports yet; they are Configuration's receiving interfaces and the host adapts |
| Fixed limits elsewhere | The Policy and Legal Compliance designs state ceilings and defaults of their own; their owners decide |
| Clock setting keys | Clock declares camel-case `clock.*` keys, which the key grammar refuses; the keys below are host examples only |
| Authorisation, Authentication, Identity | Their current contracts have moved on since the bundled adapters were typed; the host's type check is the proof, and service assertions have no human level |
| Booking | Resource contexts above answer its proposal; Booking's own binding shape maps to them in the host |
| Attendance | Its `read({ tenantId, keys })` port maps to `getConfiguration` or `resolveScopeEffective`; narrowing-only validation needs `effective.inherited` |
| Message Queue | Its design registers twelve settings; its published contract (entry *Message Queue contract* in [RESOURCES.md](RESOURCES.md)) declares nine and omits `worker-concurrency`, `metadata-retention-days` and `backup-retention-days`. Message Queue pull request 6 declares all twelve and is not yet merged |
| Audit | Producer source and event definitions must be registered with Audit before the `evidence` port is usable |
| Release | No tag or package version exists, although [the roadmap](docs/roadmap.md) records earlier version numbers |

## You will hit this

- Tenant, group and identity identifiers are Identity's UUIDv7s; `forbidden` also means "does not exist".
- Deployment values come only from `composeConfiguration` or `provideConfigurationDeployment`; no `app.config.ts` key or `NUXT_PUBLIC_CONFIGURATION_*` variable is read for them.
- Setting `site.host-names` routes nothing; bind the host through the site binding.
- Without a defined value for every limit, durable mode does not start.
- Group values are never served anonymously, and `members` group values need membership of that group, not an ancestor.
- Service identities never request or approve.
- Account settings must not describe the person: names, contact details, locale, time zone and theme are Profile's.


## Scheduler scoped settings target binding

Scheduler declares its exact `scheduler.*` version-1 definitions, scope/locks/defaults and cross-field validation from its owning contract; Configuration owns admission, effective precedence, change and revision. Reuse `resolveQualifiedScopeSnapshot(caller,{context,keys,atomicRequired:true})` from the existing qualified scope contract: installation maps to platform, tenant maps to the exact tenant. No resource-context or group/account override, fabricated tenant, fallback to partial values, mixed revisions or direct settings writes. Include all required inherited keys and source provenance. Recheck qualified completeness and expiry immediately before application. Use the published platform/tenant change-request operations with original operation key, expected effective revision, explicit set/clear and applicable procedure; only applied plus matching current complete snapshot can activate. Pending/accepted/unknown remain pending/unknown; reconcile by original ID. No implicit settings change by Scheduler, no provider cutover through an ordinary update. No reverse dependency; Configuration may receive Scheduler maintenance invocation independently. Immutable deployment mode remains separate. Target contract compatibility is version 2; no release or implementation acceptance asserted.

## UUID Generator dependency binding

Provider: `UUIDGenerator` contract version 1 (`1.0.0-target`), root package `@nuxt-layers/uuid-generator`; consult its root `CONTRACT.md`. This is a required dependency for owned identifier generation. The published target is sufficient for implementation and isolated contract substitutes, not proof of installed or operational compatibility.

Use the synchronous `generate-uuid` operation, `generateUuid(7)`. Accept only `result.ok === true` with the requested supported version, RFC variant 2, canonical lowercase `result.value.text` and matching 16-octet bytes; project the text to any existing owner-local ID-only binding. Do not change existing owner-local signatures or pass business context into the UUID library. No new host business service or provider API is implied.

Refuse the affected new allocation or admission using the owner's existing failure result; do not fabricate an identifier or silently fall back. Map `ok: false` or invalid provider output safely at the owner boundary without disclosing raw identifiers or provider exceptions. The record owner enforces scope and atomic uniqueness; retry a confirmed collision only within its bounded policy, never overwrite, and preserve an already allocated identifier on command replay or import. UUID validity does not grant access, prove existence, or establish trusted time. Test-only substitutes reproduce both successful and failed typed results; operational use requires independently accepted compatible revisions.


## Process source cooperation facet (target compatibility 1)

These are additive, server-only, compatibility-1 target projections of this owner's existing public service, not a replacement contract, new runtime dependency on Process, new HTTP route, new permission, alternative owner, or claim of implementation. The source's context and reference types are structural projections; a recipient validates them, does not trust request values or widen scope. The source event identifies the registered workload and current actor/authority independently; authenticate the invoking workload, re-establish current authority, deadline and purpose, validate the exact source, subject, scope, revision and allowed operation using owner-public bindings. Source Scope remains the actual source scope; provider-owned references use their actual context and a separately qualified association to the source; do not fabricate a tenant/group, elevate personal use to installation, or assume scope from identity, a UUID, role, membership or reference. Tenant-wide uses the exact independently verified tenant and authority anchor only; personal uses the permanent group and its actual tenant or null. An optional mode unsupported in the actual scope refuses; mandatory unavailable operations fail closed. Scope, revision, observedAt, validUntil and provenance on verified query results reflect independently qualified current facts; partial, stale, denied or unrepresentable facts do not become confirmed. Safe codes only; no sensitive data or protected existence in refusal. Command UUID is stable, exact input and source fingerprint; same identity and content reconciles original result, conflicting identity refuses, unknown is reconciled before any repeat. Provider implementation owns this projection and native mapping; host only supplies composed owner projection, never access, retry, data or business mappings.

The following projection is supplied by the owner through its composed service, retaining the native target's operations and behaviour.

```ts
export type ProcessSourceScope =
  | { installationId: string; kind: 'installation' }
  | { installationId: string; kind: 'tenant'; tenantId: string }
  | { installationId: string; kind: 'group'; tenantId: string; groupId: string }
  | { installationId: string; kind: 'personal'; tenantId: string | null; groupId: string }
export type ProcessSourceRef = { owner: string; type: string; id: string; scope: ProcessSourceScope; revision?: string }
export type ProcessBindingCall<E> = { event: E; scope: ProcessSourceScope; purpose: string; correlationId: string; deadline: string; signal?: AbortSignal }
export type ProcessQualification<T> =
  | { status: 'verified'; value: T; scope: ProcessSourceScope; source: ProcessSourceRef; revision: string; observedAt: string; validUntil: string }
  | { status: 'refused' | 'unavailable' | 'unknown'; code: string }
export type ProcessBindingCommand = { commandId: string; expectedRevision?: string; source: ProcessSourceRef }
export type ProcessBindingReceipt<T> =
  | { status: 'committed'; value: T; receipt: ProcessSourceRef; revision: string }
  | { status: 'pending' | 'unknown'; reconciliation: ProcessSourceRef; code: string }
  | { status: 'refused'; code: string }
export type ProcessSettingKey = 'maxStages'|'maxRequirementsPerStage'|'maxOpenInstances'|'maxReturnsPerStage'|'maxRequestBytes'|'maxTextChars'|'maxDocumentBytes'|'maxExportRows'|'exportExpiryMinutes'|'dueSoonHours'|'maintenanceIntervalSeconds'|'retryMaxAttempts'|'retryMaxDelaySeconds'|'closedInstanceRetentionDays'|'receiptRetentionDays'|'workspaceEnabled'
export type ProcessSettings = { [K in Exclude<ProcessSettingKey,'workspaceEnabled'>]: number } & { workspaceEnabled: boolean }
export interface ProcessConfigurationFacet<E> {
  resolveProcessSettings(c: ProcessBindingCall<E>): Promise<ProcessQualification<ProcessSettings>>
}
```

Project Configuration's effective settings at installation and exact tenant scope. Group/personal-tenant use that tenant's qualified narrowing of installation; installation-personal uses only the explicitly qualified installation defaults/ceilings for this application source, never Domain 2 actor elevation. No group/account/resource override. All keys required in a complete atomic current revision; owner settings remain process.* and validated against Process declarations; no stale/partial fallback, missing or invalid value refuses affected new work. Register Process owner definitions through existing Configuration registration, not a duplicate store.

## Qualified workload effective settings (additive target, compatibility 2)

For existing effective-settings only, add a server-only bound read that preserves the human-only ConfigurationSubject and existing resolveQualifiedScopeSnapshot. Authentication service credentials carry null human AAL; the suite must verify actual active service identity, credential, audience, scope and current Authorisation decision, never cast it to a person or invent a human assurance level.

```ts
export interface ConfigurationWorkloadSubject {
 kind:'service'; identityId:string; installationId:string; tenantId:string; owningGroupId:string;
 credentialId:string; audience:string; authenticatedAt:Instant; expiresAt:Instant;
 assurance:{level:null;phishingResistant:false}; authorityRef:string
}
export function resolveQualifiedWorkloadSnapshot(caller:ConfigurationWorkloadSubject,input:{
 context:Extract<ScopeContext,{kind:'tenant'|'group'}>; keys:readonly string[]; atomicRequired:true;
 owner:string; purpose:string; correlationId:string; deadline:Instant
}):Promise<QualifiedScopeSnapshot>
```

Bind this method only to independently authenticated authorised workload context at composition, never a client assertion. Recheck current scope and definition owner/version, exact keys, allowed read authority and purpose via Authorisation; the owner filter is a restriction, not a grant. Tenant and group must match qualified recipient authority, with no ancestor inference. For Pricing use owner pricing and its declared effective settings, permit no account or arbitrary platform read. Existing platform-controlled inherited effective values are returned only as part of the authorised tenant/group answer. Complete means exactly requested keys, effective entries and one verified snapshot revision, with current source provenance, definition owner/version and expiry; return unavailable for absent or conflicting required keys, stale authority or provider failure. Optional missing settings remain explicitly absent and only their owner's documented absence mode applies. No management, approval, mutation or elevated human operation is permitted through this method. Its expiry is bounded by workload, decision, source and next effective transition; compare complete revision before affected effects. This does not weaken the previous human subject/assurance or any existing scope type. No additional HTTP route, role, settings store or provider callback.
