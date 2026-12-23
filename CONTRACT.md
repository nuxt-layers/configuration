# Configuration public contract

> **In short:** a Nuxt 4 layer that holds declared, typed settings for a platform, its tenants, their groups and each person's own account, resolves the value in force, and changes it only through recorded, rule-checked requests.

| Item | Status |
|---|---|
| Contract version 1 (Parts A and C) | Implemented in this repository and frozen for 1.x; no verification was run for this document, and acceptance under the current architecture is pending |
| Target additions (Part B) | Approved design, specified here; **not implemented**. Importing or calling them fails until a release provides them |
| Release | None: package version `0.0.0`, no tag |
| Capability compatibility | `Configuration` 1 |

This document is the only integration handover: consumers, hosts, implementers and test substitutes need nothing else from this repository's source. *Must*, *never* and *only* are requirements on an implementation or, where stated, on a consumer.

## Contents

- [Purpose and boundaries](#purpose-and-boundaries)
- [Compatibility and modes](#compatibility-and-modes)
- Part A, contract version 1: [install](#install-and-compose) · [host settings](#host-settings) · [scopes](#scopes-precedence-and-visibility) · [declarations](#declaring-a-setting) · [catalogue](#native-catalogue) · [types](#public-types) · [server](#server-functions) · [client](#client-functions-and-components) · [HTTP](#http-api) · [changes](#changes) · [errors](#errors) · [events](#events) · [permissions](#permissions) · [ports](#host-ports) · [consumed contracts](#consumed-contracts) · [data and security](#data-rights-retention-and-security) · [screens](#screens-and-headless-surface)
- Part B, target additions: [composition](#target-composition) · [answers](#target-effective-answers) · [resource contexts](#target-resource-contexts) · [procedure](#target-governed-procedure) · [other operations](#target-operations) · [events and errors](#target-events-errors-and-permissions) · [limits and settings](#target-limits-and-own-settings)
- Part C: [test doubles](#test-doubles) · [verification](#acceptance-and-verification) · [Clock preferences](#optional-clock-presentation-preferences-host-declared) · [open reconciliation](#open-reconciliation) · [you will hit this](#you-will-hit-this)

## Purpose and boundaries

Configuration owns setting declarations, scope-bound values, change requests and approvals, revision history, resolution of the value in force with its provenance, and its own outbox. Nothing undeclared is stored.

It does **not** own, and never decides:

| Not here | Owner |
|---|---|
| A setting's business meaning and enforcement | The declaring domain |
| Names, contact details, locale, time zone, chosen theme | Profile |
| Sign-in identifiers, credentials, authentication policy | Authentication |
| Tenants, groups, hierarchy, memberships, approval requirements, safety periods | Identity |
| Roles, grants, access decisions | Authorisation |
| Theme definitions and the effective theme | Theme Manager |
| Approval procedure, waiting periods, policy applicability (target) | Workflow and Policy |
| Verified host-name ownership and routing (target) | Site Hosting |
| NTP or NTS selection, application and verification | Infrastructure |
| Secrets, uploaded files | The host's secret and asset stores |

A setting is never an access grant, a business fact, a readiness claim or proof that anything downstream happened. Inheriting a value confers no access.

## Compatibility and modes

- Everything in Part A stays available for all of 1.x: no export, signature, endpoint, event, port, permission or built-in key is removed or narrowed, and no key's risk is lowered.
- Every target addition is **opt-in**: a host that composes as in Part A keeps the behaviour of Part A. A stricter target rule applies only to a new operation, a new option or a new mode.
- Consumers must tolerate additions: ignore unknown event types and response properties, and treat an unknown error code or reason as the generic failure of its HTTP status.
- Removing the version 1 change routing or host-name routing needs a new major version, a documented migration and the owner's approval.

| Behaviour | Without the option (version 1) | With it (target) |
|---|---|---|
| `procedure` | Risk, group requirement and published delays decide the route ([Changes](#changes)) | Policy decides whether a procedure or hold applies; Workflow establishes completion |
| `siteBinding` | The tenant setting `site.host-names` selects the tenant | Only the verified binding selects the tenant; the setting is a request |
| `evidence` | History, events and receipts only | Independent evidence admission as well |
| `mode: 'deployment-only'` | Durable mode; a store outage is `unavailable` | Explicit read-only mode serving deployment values and defaults |

# Part A: contract version 1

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
  access: configurationAccessDecisionFromAuthorisation({ qualifies: authorisationQualifies, countQualifying: countAuthorisationQualifying }),
  platformGroupId: process.env.IDENTITY_PLATFORM_GROUP_ID!,
})
```

```ts
interface ConfigurationComposition {
  database: { dialect: 'postgres'; pool: PostgresPoolLike; schema?: string; runtimeRole: string }  // never migrationPool
  directory: ConfigurationDirectory
  governance: ConfigurationGovernance
  access: ConfigurationAccessDecision
  subjectResolver: ConfigurationSubjectResolver
  platformGroupId: string
  tenants?: ConfigurationTenants
  catalogue?: readonly ConfigurationSettingDeclaration[]   // the host's own declarations
  deployment?: Readonly<Record<string, unknown>>
  clock?: ConfigurationClock
  retentionDays?: number                                   // 30–2,190, default 400
}
function composeConfiguration(input: ConfigurationComposition): Promise<void>
```

Startup checks each host declaration, asks its validator about the deployment value or default, verifies that the connected role is `runtimeRole` without superuser, create, replication or row-security bypass attributes, that exactly the expected migrations are applied and that the tables are readable. Any failure rejects startup and leaves nothing composed. There is no ephemeral or in-memory fallback.

The earlier individual functions remain: `provideConfigurationDatabase` (which alone accepts `migrationPool`, used by `migrateConfigurationDatabase()`), `…Catalogue` (replaces, not appends), `…Deployment`, `…Directory`, `…Tenants`, `…Governance`, `…AccessDecision`, `…PlatformGroup`, `…SubjectResolver`, `…Retention`, `…Clock`. A required port that is missing throws `ConfigurationCompositionError` or answers `unavailable`.

## Host settings

| Setting | Default | Does |
|---|---|---|
| `NUXT_CONFIGURATION_TRUST_FORWARDED_HOST` (`runtimeConfig.configuration.trustForwardedHost`) | `false` | `true` only behind the host's own proxy that sets `X-Forwarded-Host`; otherwise a client could choose its tenant |
| `configuration.pages.enabled` (`nuxt.config.ts`) | `true` | `false` registers no page; components and the API remain |
| `configuration.pages.paths.settings`, `.changes`, `.history` | `/configuration`, `/configuration/changes`, `/configuration/history` | Page locations; absolute paths only |
| `configuration.signIn` | `/sign-in` | Sign-in page linked when signed out |
| `configuration.messages` (`app.config.ts`) | en-GB catalogue | Wording overrides by message key |
| `provideConfigurationDeployment(values)` | None | The only source of `locked` values, and the layer below the platform's for the rest |
| `provideConfigurationRetention({ days })` | 400 | Retention of `possibly-personal` history and decided changes, 30 to 2,190 |

## Scopes, precedence and visibility

| Scope | Holds values for | Changed by |
|---|---|---|
| `platform` | The whole deployment, below every tenant and group | `configuration.platform-settings:manage` on the platform group; always at least `high` |
| `tenant` | A tenant and its groups | `configuration.tenant-settings:manage` on a root group of the tenant, named as `governingGroupId` |
| `group` | A `standard` group and, for settings that inherit by `lineage`, its descendants | `configuration.group-settings:manage` on the group itself |
| `account` | One person alone | That person only, with no approver; no permission reaches another's account |

The value in force is the first of: the deployment value when `locked` (and nothing else for a locked key); the account's value (account reads) or the group's own then, by `lineage`, the nearest ancestor's (group reads); the tenant's; the platform's; the deployment value; the declared default. A scope that a declaration does not list is skipped. A key with no value anywhere is absent from the answer. A selected stored value whose definition is incompatible is `unavailable`; it never falls through.

Account and group are separate reads and are never combined.

The tenant of a request comes only from its host name: the tenant whose `site.host-names` contains it, else none (platform values only). The platform's own host may administer a tenant by naming `tenantId`.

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

A stored value made under an older definition is not used. It moves only through a governed `definition-migration` (newer version, same owner, `expectedRevision` of the stored value, at least `high`). A `rollback` restores a historical previous value that is still compatible, under the same rules. Neither rewrites history. Values stored before definitions were recorded are reported `legacy-unverified`.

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

The same shapes are exported as `…Schema` values (`safeTextSchema`, `linkSchema`, `httpsUrlSchema`, `sitePathSchema`, `emailSchema`, `phoneNumberSchema`, `localeSchema`, `countryCodeSchema`, `codeSchema`, `hostNameSchema`, `assetReferenceSchema`, `postalAddressSchema`, `contactPointSchema`), with `CONFIGURATION_SETTINGS`, `SOCIAL_NETWORKS`, `buildConfigurationCatalogue`, `configurationDefinition`, `validateConfigurationDeclarations`, `resolveConfiguration`, `highestRisk`, `riskRank`, `visibilityRank`, `canonicalJson`, `meetsStepUp` and `requiredApprovals`.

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
  set: Record<string, unknown>                 // 1–50 keys; null clears
  expected: Record<string, string | null>      // digest of each key's value at this scope as seen; null if none
  justification: { reasonCode: string; reference?: string }    // reference ≤200
  transition?: ConfigurationTransition         // exactly one key
}
interface ConfigurationChange {
  changeId: string
  definitions?: Record<string, ConfigurationDefinition> | null
  transition?: ConfigurationTransition | null
  target: ConfigurationChangeTarget
  governingGroupId: string; tenantId: string | null; requesterId: string
  risk: ConfigurationRisk
  route: 'none' | 'approvers' | 'parent-owner' | 'tenant-owner' | 'published-delay'
  requiredApprovals: number; ownerGroupId: string | null
  keys: readonly string[]; set: Record<string, unknown>
  justification: { reasonCode: string; reference?: string }
  digest: string
  status: 'awaiting' | 'delayed' | 'applied' | 'rejected' | 'expired' | 'cancelled'
  reasonCode: string | null
  requestedAt: string; expiresAt: string | null; appliesAt: string | null; heldUntil: string | null; decidedAt: string | null
  approvals: readonly { approverId: string; decision: 'approve' | 'reject'; decidedAt: string }[]
  correlationId: string
}
interface ConfigurationDocument {
  format: 'nuxt4-layers.configuration'; version: 1
  scope: 'platform' | 'tenant' | 'group'; exportedAt: string
  values: Record<string, unknown>              // 1–50 keys
}
```

Each has a matching exported schema (`configurationChangeRequestSchema`, `changeTargetSchema`, `scopeReferenceSchema`, `subjectSchema`, `configurationDocumentSchema`, `configurationEventSchema` and so on). Exported constants include `CONFIGURATION_CONTRACT_VERSION` (1), `CHANGE_STATUSES`, `CHANGE_ROUTES`, `APPROVAL_FLOOR`, `CONFIGURATION_RETENTION`, `CRITICAL_FRESHNESS_MINUTES` (15) and `SETTING_KEY_PATTERN`.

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
    correlationId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  cancel(i: { subject: ConfigurationSubject; changeId: string; correlationId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  get(i: { subject: ConfigurationSubject; changeId: string; tenantId?: string | null }): Promise<ConfigurationChange>
  readScope(i: { subject: ConfigurationSubject; target: ConfigurationChangeTarget; tenantId?: string | null }): Promise<ScopeView>
}
function listConfigurationHistory(input: { subject: ConfigurationSubject; target: ConfigurationChangeTarget
  limit?: number; tenantId?: string | null }): Promise<HistoryEntry[]>            // newest first; default 100, max 500

function exportConfiguration(input: { scope: ConfigurationScopeReference }): Promise<ConfigurationDocument>  // not account
function requestConfigurationImport(input: { subject: ConfigurationSubject; document: unknown
  target: ConfigurationChangeTarget; justification: { reasonCode: string; reference?: string }; correlationId: string }): Promise<ConfigurationChange>

function migrateConfigurationDatabase(): Promise<string[]>
function runConfigurationMaintenance(): Promise<{ expired: number; applied: number; rejected: number
  retention: { history: number; changes: number } }>
function relayConfigurationOutbox(input: { publish: (event: ConfigurationEvent) => Promise<void>; limit?: number }): Promise<number>  // default 100, max 1000
function applyConfigurationIdentityEvent(event: unknown): Promise<boolean>       // true when newly applied
function syncConfigurationTenants(tenants: readonly { tenantId: string; state: 'active' | 'closing' | 'closed' }[]): Promise<number>  // ≤10,000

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
- An import requests, as one pending change, only the keys that differ. It never bypasses approval.
- Server functions reject with `ConfigurationFailure(code, reason?)`.
- Other artefacts get values through ports the host fills with these functions; Configuration imports none of them.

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
| `GET /public` | Anyone | none | 200 `ConfigurationAnswer`; `cache-control: public, max-age=60`, `etag`, `vary: Host`; 304 |
| `GET /` | Signed in | `groupId?` or `scope=account` | 200 `ConfigurationAnswer` |
| `GET /admin` | Read permission; own account | `scope`, `groupId?`, `governingGroupId?`, `tenantId?` | 200 `ScopeView` |
| `POST /changes` | Manage permission; own account | `ConfigurationChangeRequest` | 200 applied, 202 pending; `ConfigurationChange` |
| `GET /changes/{id}` | Requester, decider, viewer | none | 200 `ConfigurationChange` |
| `POST /changes/{id}/decision` | Eligible approver | `{ changeDigest, decision }` | 200 `ConfigurationChange` |
| `POST /changes/{id}/cancel` | Requester | none | 200 `ConfigurationChange` |
| `GET /history` | Read permission; own account | as `/admin`, plus `limit?` 1–500 | 200 `HistoryEntry[]` |

Bodies and queries are strict: unknown fields are `validation-failed`. State-changing requests need an `Origin` (or `Referer`) on the request's own host. An `x-correlation-id` UUID is honoured. Protected responses are `private, no-store`. A tenant's host reaches only that tenant's and the platform's scopes and changes.

## Changes

Every change is a recorded change request, whatever its risk.

1. Each key is declared, settable at the scope, not locked and valid.
2. The scope exists and, for a tenant, the governing group is a root group of it.
3. The requester is a person, not a service identity, and holds the scope's manage permission now (strong read).
4. The scope is writable: a closing tenant, or an archived or orphaned group, is `conflict`.
5. The owner's validator accepts; a reference is present if the group requires one.
6. Risk is the highest of each key's risk, the permission's risk, `high` at platform scope and `high` for a transition. The requester's assurance meets it: `high` needs `aal2`; `critical` needs `aal2`, phishing resistant, within 15 minutes.
7. Expected digests match, and no requested host name belongs to another tenant.

Required approvals are the greater of the floor (`low`, `medium` 0; `high`, `critical` 1) and the group's requirement. With none, the change applies at once. Otherwise the route is the first available of: `approvers` (holders of the same permission), `parent-owner`, `tenant-owner` (one owner of the parent or root group), else `published-delay` (the group's safety period, by default 72 hours for `high` and 168 for `critical`). An account change needs no approval but still needs step-up. A recovery hold on the requester delays application until it ends.

| From | Event | To |
|---|---|---|
| request | no approval, no hold | `applied` |
| request | approval needed | `awaiting` (expires after the group's approval period, by default 7 days) |
| request | hold or published delay | `delayed` |
| `awaiting` | enough approvals | `applied`, or `delayed` if held |
| `awaiting` | a rejection | `rejected` |
| `awaiting` | expiry (maintenance) | `expired` |
| `delayed` | due (maintenance) | `applied` or `rejected` |
| `awaiting`, `delayed` | requester cancels | `cancelled` |

Applying re-checks scope, permission, requirement, risk, definitions, expected values and host names in one transaction; a rule that no longer holds rejects the change with a reason; a failing port leaves it open. A patch applies entirely or not at all. Nobody approves their own change or one by an identity they control, and each approver decides once, against the change's `digest`.

**Retries and duplicates.** Version 1 has no request idempotency key. After a lost response, read the scope (`openChanges`, `digests`) before sending again: a repeat of an applied change conflicts with `values-changed`, but a repeat of a pending one creates a second request. Decisions and cancellations are safe to repeat: the second is `conflict`.

## Errors

HTTP errors are `{ code, messageKey, reason? }`; server functions throw `ConfigurationFailure`.

| Code | Status | Meaning | Caller |
|---|---|---|---|
| `unauthenticated` | 401 | No signed-in subject | Sign in |
| `forbidden` | 403 | Refused, or the thing does not exist; never says which | Do not retry |
| `insufficient-assurance` | 403 | Step-up needed | Step up, repeat |
| `validation-failed` | 400 | Invalid input; `reason` is a code | Correct |
| `conflict` | 409 | State moved or a rule refused; `reason` is a code | Reload, decide again |
| `unavailable` | 503 | A port, store or definition cannot answer | Retry later; after a write, reconcile first |

Conflict reasons (`CONFIGURATION_CONFLICT_REASONS`): `values-changed`, `scope-closing`, `scope-read-only`, `own-request`, `controlled-identity`, `already-decided`, `not-open`, `change-differs`, `requirement-raised`, `risk-raised`, `not-governing`, `permission-lost`, `setting-changed`, `host-taken`. Validation reasons are codes such as `unknown-setting`, `not-settable-here`, `locked-setting`, `owner-constraint`, `reference-missing` or a value schema's code.

Errors, events and logs never carry a value, name or raw exception. Failures are projected through Error Normalisation; an unrecognised one is `unavailable`.

## Events

Written to the outbox in the same transaction as the fact, delivered at least once and in order by `relayConfigurationOutbox`. A `publish` that rejects leaves the event pending. Deduplicate by `eventId`; a receipt is not proof of any downstream action.

Envelope: `{ eventId, type, occurredAt, correlationId, actorId: string | null, data }`.

| `type` | `data` |
|---|---|
| `configuration.change-requested` | `changeId, scope, scopeId, governingGroupId, keys, risk, route, requiredApprovals, expiresAt, appliesAt` |
| `configuration.change-held` | `changeId, heldUntil` |
| `configuration.change-decided` | `changeId, outcome: 'applied' \| 'rejected' \| 'expired' \| 'cancelled', approverIds, reasonCode` |
| `configuration.changed` | `scope, scopeId, keys, changeId` |
| `configuration.reset` | `scope, scopeId, reasonCode: 'tenant-disposed' \| 'group-disposed' \| 'account-closed'` |
| `configuration.retention-applied` | `history, changes` |

`scopeId` is `null` at platform scope. Notify approvers from `change-requested`: Configuration sends no mail.

Consumed, through `applyConfigurationIdentityEvent` (idempotent by `eventId`; other types are ignored; a malformed known type is `validation-failed`): `tenant.created`, `tenant.closing`, `tenant.closing-cancelled`, `tenant.closed` (`disposal: 'due' | 'deferred'`), `tenant.disposal-due`, `group.deleted` (`disposal`), `group.disposal-due`, `identity.closed`.

## Permissions

Add `CONFIGURATION_PERMISSIONS` to Authorisation's catalogue, register their resource types (the permission before the colon; the resource is the governing group) and name them in roles explicitly.

| Permission | Risk | Allows, on the governing group |
|---|---|---|
| `configuration.settings:view` | low | Reading a tenant's or group's values (`server` ones too), history and open changes |
| `configuration.group-settings:manage` | medium | Requesting and approving a group's changes |
| `configuration.tenant-settings:manage` | high | Requesting and approving a tenant's changes, on one of its root groups |
| `configuration.platform-settings:manage` | critical | Reading, requesting and approving platform changes, on the platform group |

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
    parentId: string | null; rootId: string; approvalsRequired: Record<ConfigurationRisk, number>; referenceRequired: boolean
    safetyPeriods: { publishedDelayHighHours: number; publishedDelayCriticalHours: number; approvalExpiryDays: number }
    recoveryHoldEndsAt: string | null; controlledIdentityIds: readonly string[] } | null>
  isOwner(i: { identityId: string; groupId: string }): Promise<boolean>
  countOwners(i: { groupId: string; excluding: readonly string[] }): Promise<number>
}
interface ConfigurationAccessDecision {                              // Authorisation
  allows(i: { identityId: string; permission: string; groupId: string; consistency: Consistency }): Promise<boolean>
  countQualifying(i: { permission: string; groupId: string; excluding: readonly string[] }): Promise<number>  // people only
  riskOf(permission: string): Promise<ConfigurationRisk>
}
interface ConfigurationTenants { describeTenant(tenantId: string): Promise<{ tenantId: string; state: 'active' | 'closing' | 'closed' } | null> }
interface ConfigurationClock { now(): Date }
interface PostgresPoolLike { query(text: string, values?: readonly unknown[]): Promise<unknown>; connect(): Promise<unknown> }  // pg-compatible
```

Without `tenants`, tenant states come from Identity's events and `syncConfigurationTenants`. Without `clock`, the system clock is used; where time matters the host supplies its qualified clock. The host schedules `runConfigurationMaintenance()` and the relay, for example every minute.

The exported adapters `configurationDirectoryFromIdentity`, `configurationGovernanceFromIdentity`, `configurationAccessDecisionFromAuthorisation`, `configurationSubjectResolverFromAuthentication`, `configurationGroupResource` and `configurationPermissionRisk` take the providers' functions as arguments, typed structurally. They translate vocabulary, decide nothing and pass failures on.

## Consumed contracts

| Provider | Used for | When unavailable |
|---|---|---|
| Application PostgreSQL 16 or later | Own schema; scoped runtime and migration roles | Startup rejects; operations `unavailable` |
| Identity contract 1 | Directory, access governance, tenant lifecycle events | `unavailable`; nothing cached is substituted |
| Authentication | Principal and assurance. A service or guest assertion has no human level: never substitute one | `unauthenticated` or `unavailable` |
| Authorisation | Access decisions and qualifying counts; the host binds the current published calls to these shapes | Refused or `unavailable` |
| Clock | `now()` | System clock only when none is composed |
| Error Normalisation 0.1.0 | Safe failure projection | Generic `unavailable` |
| UI 0.1.0, Theme Manager | Administration screens only | Headless use is unaffected |

## Data rights, retention and security

Values are organisational facts. An address or contact point can still be personal data (a sole trader's home), so it is declared `possibly-personal`: it never reaches events or logs, contact points name a role or mailbox, and a named person is referred to by Identity's identifier and shown through Profile. Change records, approvals and history hold actor identifiers and are personal data.

Maintenance erases `possibly-personal` history and decided changes after the retention period. Current values remain until changed or disposed. Disposal is by the owner event or the `dispose…` functions; account disposal follows `identity.closed`. Legal holds are not enforced in version 1: do not call disposal for held data.

Never put a secret, token or credential in a setting. Render text as text. Administration pages are sent with `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.

## Screens and headless surface

| Page | Default path | Scope from the query |
|---|---|---|
| Settings | `/configuration` | `?scope=platform`, `?scope=tenant&governingGroupId=…` (plus `&tenantId=…` on the platform's host), `?scope=group&groupId=…`, `?scope=account` |
| Changes | `/configuration/changes` | As above |
| History | `/configuration/history` | As above; latest 100 entries; no rollback from history search |

Screens use `@nuxt-layers/ui` components: include `@nuxt-layers/ui` once in `extends` and import its `tailwind.css`, Theme Manager's `presentation.css` and this package's `tailwind.css` in one Tailwind pipeline. Theme Manager is the only styling authority. Wording is the en-GB `configuration.*` catalogue; label a host's setting with `configuration.setting.<key>`, a category with `configuration.admin.category.<namespace>` and a field with `configuration.field.<name>`. Keep legible `pen-muted-default` on `fill-base-default`, `edge-error-default` on `fill-input-default` and `edge-base-active` on `fill-base-default`.

A screen the host draws itself must still: take the person only from the resolver and the tenant only from the host name; send the headers above; send state changes with a same-host `Origin`; send `expected` digests and the change `digest`, reloading on `values-changed` or `change-differs`; show what a change would do beside what is in force, with risk and provenance; render values as text; present refused and unknown things alike; meet WCAG 2.2 AA in light and dark.

# Part B: target additions

Nothing in this part is implemented. Names, shapes and behaviour are the contract an implementation must provide as minor releases, and that test doubles reproduce. Ports to providers without a published contract are Configuration's own receiving interfaces; they are not claims about those providers.

## Target composition

```ts
interface ConfigurationTargetComposition extends ConfigurationComposition {
  mode?: 'durable' | 'deployment-only'              // default durable
  procedure?: { policy: ConfigurationPolicyPort; workflow?: ConfigurationWorkflowPort }
  siteBinding?: { tenantForHost(host: string): Promise<{ tenantId: string | null; installationPublic: boolean } | 'refused'> }
  evidence?: ConfigurationEvidencePort
  constraints?: ConfigurationConstraintPort
  ids?: { newId(): string }                          // UUID Generator: canonical UUIDv7
  references?: { validate(i: { key: string; value: unknown; scope: ScopeContext }): Promise<boolean> }  // theme, asset, host name
  diagnostics?: { record(entry: { code: string; severity: 'info' | 'warning' | 'error'; operation: string
    correlationId?: string; durationMs?: number; reason?: string }): void }   // Logging; never blocks, no values
  settings?: Partial<ConfigurationOwnSettings>
  presentation?: boolean                             // default true; false mounts no UI
}
```

`composeConfiguration` accepts it; unused options change nothing. `deployment-only` needs no database, serves only validated deployment values and defaults, and refuses every scoped read and every change with `unavailable`. It is chosen at startup, never entered on failure. `references`, when composed, checks built-in theme, asset and host-name references with their owners; a failure to answer refuses that key's change. Digests and canonical JSON stay as in version 1 whichever Cryptographic provider computes them. Diagnostic codes are `configuration.registration-failed`, `.resolution-unavailable`, `.change-conflict`, `.activation-blocked`, `.dependency-failed`, `.maintenance-overdue`, `.relay-failed`, `.recovery-failed`, `.capacity-exceeded`, `.lifecycle-reconciled`, `.ready` and `.stopped`. With `siteBinding`, an unbound host is refused unless it is the installation's public host, and `site.host-names` is validated but never used to route.

## Target effective answers

Version 1 answers stay as they are. This adds a qualified, per-key answer.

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

- One entry per requested key (at most 200). `absent` is an optional key with no value; `unconfigured` is a key a mode requires with none; neither is `null`, which is a value only where the schema allows it.
- `revision` in `source` is a non-empty string for every effective entry, including deployment and default values, stable while the value and its definition are unchanged.
- A partial answer names unavailable keys and substitutes nothing. With `atomicRequired`, unless every key is qualified from one snapshot the whole answer is `unavailable`.
- A historical read uses the definitions, ownership and values then in force; without enough evidence it answers `partial` or `unavailable`, never today's value. It needs `configuration.history:view`.
- A consumer records the revision it relied on for consequential decisions, and decides separately what a later change means.

The validator context gains an optional `effective?: { inherited?: unknown }`, the value that would apply without the candidate, so that an owner can allow narrowing only. Validators must accept its absence by refusing anything they cannot judge.

## Target resource contexts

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

- `qualify` is independent and read-only and never waits on the originating change. A missing, inactive, stale or mismatched proof refuses.
- Resolution is resource, then only the registered fallback's eligible chain (group and ancestors, tenant, platform, deployment, default); `none` is the resource value, deployment and default only. No implicit account fallback, no resource hierarchy.
- Only registered keys are read or written. `set` requires `value`; `clear` forbids it.
- The same `requestId` with the same content returns the recorded receipt; with different content it is `rejected` (`idempotency-conflict`). A timeout after a possible effect is `unknown`: reconcile the same `requestId`; never issue a new one.
- Changes need `configuration.resource-settings:manage` and the domain's own authority. Transferring or closing a resource never moves its settings silently.

## Target governed procedure

Applies only when `procedure` is composed. Risk alone then creates no approval or delay; assurance floors, permissions and separation remain.

```ts
type ProcedureFacts = { changeId: string; digest: string; target: ConfigurationChangeTarget | ResourceContext
  tenantId: string | null; requesterId: string; keys: readonly string[]; definitionVersions: Record<string, number>
  risk: ConfigurationRisk; kind: 'change' | 'rollback' | 'definition-migration' | 'import'
  requestedAt: Instant; effectiveFrom?: Instant }
type ProcedureRequirement =
  | { outcome: 'not-applicable'; policyRevision: string }
  | { outcome: 'required'; policyRevision: string; procedureRequired: boolean; independentApproval: boolean
      holdUntil?: Instant; expiresAt?: Instant }
  | { outcome: 'refused'; policyRevision: string; reason: string }
  | { outcome: 'unavailable' }
type ProcedureCompletion = { procedureRef: string; changeId: string; digest: string
  outcome: 'pending' | 'completed' | 'refused' | 'withdrawn'
  participantIds: readonly string[]; policyRevision: string; outcomeRevision: string; validUntil: Instant }
interface ConfigurationPolicyPort { evaluateChange(facts: ProcedureFacts): Promise<ProcedureRequirement> }
interface ConfigurationWorkflowPort {
  open(facts: ProcedureFacts, requirement: ProcedureRequirement): Promise<{ procedureRef: string }>   // idempotent by changeId
  status(procedureRef: string): Promise<ProcedureCompletion>
  decide(i: { procedureRef: string; subject: ConfigurationSubject; digest: string; decision: 'approve' | 'reject'
    requestId: string }): Promise<ProcedureCompletion>
  cancel(i: { procedureRef: string; requestId: string }): Promise<void>
}
```

- `not-applicable` must be explicit. `unavailable`, or `required` with a procedure and no Workflow, leaves the request pending or refuses it; no local vote, route or delay is invented.
- A completion counts only if it binds this `changeId` and `digest`, the current policy revision and a participant set that excludes the requester and controlled identities where separation is required, and is unexpired. It is checked again at activation.
- The version 1 shapes are reused: no requirement is `route: 'none'`; a procedure is `route: 'approvers'`, status `awaiting`; a hold or future instant alone is `route: 'published-delay'`, status `delayed`. `ConfigurationChange` gains `blockedBy?: ('procedure' | 'hold' | 'scheduled' | 'dependency' | 'evidence' | 'retry')[]` and `effectiveFrom?`.
- A changed policy follows its stated in-flight rule, else the request is re-evaluated; it is never silently weakened.
- Request bodies gain an optional `requestId` (UUID) and `effectiveFrom`. A repeated `requestId` with the same content returns the recorded change; with different content it is `conflict` (`idempotency-conflict`).

## Target operations

Additional server functions and routes, equivalent in permission, validation and outcome. Lists are cursor-paged (`{ items, nextCursor?, observedAt }`, at most 100 per page), filtered by authority before counting, with stable ordering.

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
| `previewImport`, `requestImport` | `POST /import[/preview]` | import and manage | document, target → differences, or one change of ≤50 keys |
| `querySummary` | `GET /reports/summary` | reports | scope, interval, dimensions → qualified counts, never values |
| `getStatus`, `recoverWork` | `GET /status`, `POST /operations/recover` | operations | safe health; exact job and request identifier → receipt |
| `disposeScope` | server only | lifecycle | owner event or rights instruction, holds, request identifier → `{ disposed, held, remaining, complete }` |

```ts
type Page<T> = { items: readonly T[]; nextCursor?: string; observedAt: Instant }
type Paging = { cursor?: string; limit?: number }                       // limit 1–100
type Interval = { from: Instant; until: Instant }
type Write = { requestId: string; justification: { reasonCode: string; reference?: string }; correlationId: string }
type CatalogueEntry = ScopeView['declarations'][number]
type Preview = { candidateDigest: string; current: Record<string, unknown>; proposed: Record<string, unknown>
  problems: readonly { key: string; reason: string }[]; risk: ConfigurationRisk
  requiredAssurance: 'aal1' | 'aal2' | 'critical'; procedure: ProcedureRequirement }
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

`requiredAssurance: 'critical'` means phishing-resistant `aal2` within 15 minutes. HTTP takes the same fields as the query or JSON body without `caller`, and `correlationId` from the header. `requestImport` with more than 50 changed keys is `validation-failed`: submit one request per group of at most 50.

The export page is `{ format: 'configuration', version: 2, installationId, observedRevision, observedAt, entries: { key, owner, definitionVersion, operation: 'set' | 'clear', value?, provenance }[], history?, nextCursor?, coverage }` of at most 1 MiB. Import accepts this and the version 1 document; it treats every entry as a proposal, rejects unknown fields and locked keys, and transfers no access, approval or source identity.

With `constraints`, a port `check(i: { scope; keys; action: 'disclose' | 'change' | 'dispose' }): Promise<{ allowed: boolean; reason?: string; holds?: string[] } | 'unavailable'>` supplies Legal Compliance and Privacy restrictions; `unavailable` refuses the affected action and holds disposal.

With `evidence`, `admit(record: { sourceEventId: string; type: string; action: string; risk: ConfigurationRisk; actorId: string | null; scope; changeId?: string; outcome: string; occurredAt: Instant; correlationId: string; digest?: string }): Promise<{ status: 'accepted'; evidenceId: string } | { status: 'pending' | 'rejected' | 'unavailable' }>` sends values-free accountability evidence to Audit, which resolves the actor and scope from its own trusted context. Types are `configuration.definition-changed`, `.protected-access`, `.access-denied`, `.change-requested`, `.change-decided`, `.change-applied`, `.change-refused`, `.import-export`, `.lifecycle-changed` and `.recovery`. Where prior evidence is required and not accepted, a high or critical change does not take effect. Events, history and logs are never presented as Audit custody.

Target screens add `/configuration/operations`, catalogue search, preview before submission, rollback and migration from history, paging, import and export, and `help/` and `i18n/` resources for every state, reason and field.

## Target events, errors and permissions

- New events, emitted only when `settings.definitionEvents` is true: `configuration.definition-activated` and `configuration.definition-retired` (`owner, key, previousVersion, version`). Version 1 `configurationEventSchema` does not accept them.
- New codes, from new operations and options only: `capacity-exceeded` (429, reduce or back off) and `unconfigured` (503, fix the composition). Existing operations keep the six version 1 codes.
- Further reasons: `idempotency-conflict`, `policy-unavailable`, `procedure-required`, `procedure-invalid`, `hold-active`, `time-unavailable`, `evidence-unavailable`, `dependency-unavailable`, `incompatible-definition`, `limit-exceeded`.
- New permissions, exported separately as `CONFIGURATION_TARGET_PERMISSIONS`: `configuration.resource-settings:manage` (at least medium), `configuration.history:view`, `configuration.settings:export`, `configuration.settings:import`, `configuration.reports:view`, `configuration.operations:manage`, `configuration.lifecycle:manage`. Export needs view as well; import needs manage. None widens what a subject can see. Existing routes keep their version 1 permissions.

## Target limits and own settings

Limits for target operations and resource contexts: 10,000 declarations; 50 keys per change; 200 keys per resolve; 64 lineage levels; 64 KiB per value; 256 KiB per command; JSON depth 16; 100 results and 1 MiB per page; 10,000 pending changes per installation and 1,000 per tenant. A host may tighten them. Provider calls are bounded to 5 seconds.

```ts
interface ConfigurationOwnSettings {
  replayDays: number                   // default 30, 1–400
  requestExpiryDays: number            // default 30, 1–365; governed mode
  maintenanceIntervalSeconds: number   // default 60, 10–300; batches ≤100, backoff 5 s to 5 min
  definitionEvents: boolean            // default false
  limits: Partial<Record<string, number>>   // tighten only
}
```

# Part C: verification and integration

## Test doubles

A consumer or host test needs no database and no provider. A conforming double:

- implements the functions it uses with the types above, and resolves with `resolveConfiguration` over `buildConfigurationCatalogue(CONFIGURATION_SETTINGS, declarations)`;
- reproduces precedence, locked keys, visibility by viewer, `null` for unknown or closed contexts and `validation-failed` for account plus group or tenant;
- never lets one tenant, group or account see another's values, and answers unknown and refused alike with `forbidden`;
- reproduces the change table, digests, `values-changed`, `change-differs`, `own-request`, step-up, expiry and `scope-read-only`;
- can be told to fail: `unavailable` from any port, resolver or store, and `ConfigurationCompositionError` for a missing port;
- for Part B, reproduces the per-key statuses, atomic reads, idempotency and `unknown` receipts.

Doubles are for tests only: never composed in production, never a fallback, and never a way to skip a permission.

## Acceptance and verification

An implementation claims this contract only with evidence from a real scoped PostgreSQL store and a host that composes within 50 lines from this document alone.

- Catalogue and precedence: every native key, custom declarations, locks, four scopes and resource contexts, absent against `null`, lineage, account and group separation, cross-tenant isolation.
- Change: each route and state, step-up, self-approval and controlled identity refusal, 50-key atomicity, at most one commit among concurrent requests on one revision, rollback, migration, incompatible definition refusal.
- Surfaces: each server function and route agrees on permission, validation and outcome; strict bodies, origin checks, no enumeration, no value in errors, events or logs.
- Compatibility: a version 1 consumer and composition pass unchanged after every target addition.
- Failure and recovery: restart, interrupted commit and relay, overdue maintenance, clock failure, each missing provider, restore, retention, disposal.
- Capacity (target): with 1,000 declarations, 100 tenants, 10,000 active revisions and 20 concurrent callers, resolve 20 keys at p95 ≤250 ms and apply a 20-key change at p95 ≤1 s.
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
| Policy and Workflow | No published interface fits `ConfigurationPolicyPort` or `ConfigurationWorkflowPort`; the host adapts once theirs exist |
| Clock setting keys | Clock declares camel-case `clock.*` keys, which the key grammar refuses; the keys below are host examples only |
| Authorisation, Authentication, Identity | Their current contracts have moved on since the bundled adapters were typed; the host's type check is the proof, and service assertions have no human level |
| Booking | Target resource contexts above answer its proposal; Booking's own binding shape maps to them in the host |
| Attendance | Its `read({ tenantId, keys })` port maps to `getConfiguration` or `resolveScopeEffective`; narrowing-only validation needs the target `effective.inherited` |
| Audit | Producer source and event definitions must be registered with Audit before the `evidence` option is usable |
| Release | No tag or package version exists, although [the roadmap](docs/roadmap.md) records earlier version numbers |

## You will hit this

- Tenant, group and identity identifiers are Identity's UUIDv7s; `forbidden` also means "does not exist".
- Deployment values come only from `composeConfiguration` or `provideConfigurationDeployment`; no `app.config.ts` key or `NUXT_PUBLIC_CONFIGURATION_*` variable is read for them.
- A tenant's first host name is set from the platform's own host, with `?tenantId=`. A host name belongs to one tenant.
- Group values are never served anonymously, and `members` group values need membership of that group, not an ancestor.
- Service identities never request or approve.
- Account settings must not describe the person: names, contact details, locale, time zone and theme are Profile's.
