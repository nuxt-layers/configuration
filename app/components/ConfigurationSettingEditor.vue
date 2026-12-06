<script setup lang="ts">
import type { ConfigurationProvenance } from '../../shared/contracts'
import type { ConfigurationAdminScope, ConfigurationDeclarationView, ConfigurationScopeView } from '../composables/useConfigurationAdministration'

/**
 * One setting of a scope: its value in force and where it comes from, and a
 * form to change or clear it. Saving requests a change, which applies at
 * once or waits for approval; the server decides which.
 */
const props = defineProps<{ declaration: ConfigurationDeclarationView, view: ConfigurationScopeView, scope: ConfigurationAdminScope }>()
const emit = defineEmits<{ changed: [] }>()
const administration = useConfigurationAdministration()
const action = useConfigurationAction()
const text = action.text

const REASONS = ['correction', 'update', 'rebrand', 'legal-requirement', 'new-domain', 'other'] as const
const reasonLabels = computed(() => Object.fromEntries(REASONS.map(reason => [reason, text(`configuration.reason-code.${reason}`)])))
const key = computed(() => props.declaration.key)
const domId = computed(() => `configuration-${key.value.replace(/\W/g, '-')}`)
const label = computed(() => hasConfigurationMessage(`configuration.setting.${key.value}`) ? text(`configuration.setting.${key.value}`) : key.value)
const setHere = computed(() => Object.hasOwn(props.view.values, key.value))
const inForce = computed(() => props.view.inForce?.values[key.value])
const provenance = computed(() => props.view.inForce?.provenance[key.value] as ConfigurationProvenance | undefined)
const pending = computed(() => props.view.openChanges.some(change => change.keys.includes(key.value)))
const where = computed(() => {
  if (setHere.value) return text('configuration.admin.set-here')
  if (!provenance.value) return text('configuration.admin.not-set')
  return text(`configuration.admin.inherited.${provenance.value.source}`)
})

const editing = ref(false)
const reviewedDigest = ref<string | null>(null)
const reviewedRevision = ref<string | null>(null)
const migrationRequired = computed(() => setHere.value && props.view.inForce?.unavailableKeys?.includes(key.value))
const reviewedMigration = ref(false)
const draft = ref<unknown>(undefined)
const reasonCode = ref<string>('update')
const reference = ref('')
const notice = ref<string | null>(null)

const form = ref<HTMLFormElement | null>(null)
const editButtonId = computed(() => `${domId.value}-edit`)
async function restoreEditFocus() {
  await nextTick()
  document.getElementById(editButtonId.value)?.focus()
}
async function cancelEdit() {
  if (action.pending.value) return
  editing.value = false
  action.error.value = null
  await restoreEditFocus()
}

async function edit() {
  reviewedDigest.value = props.view.digests[key.value] ?? null
  reviewedRevision.value = props.view.storedRevisions?.[key.value] ?? null
  reviewedMigration.value = !!migrationRequired.value
  draft.value = structuredClone(toRaw(props.view.values[key.value] ?? inForce.value))
  notice.value = null
  reasonCode.value = 'update'
  reference.value = ''
  action.error.value = null
  editing.value = true
  await nextTick()
  form.value?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button')?.focus()
}

function target(): Record<string, string> {
  if (props.scope.scope === 'platform' || props.scope.scope === 'account') return { scope: props.scope.scope }
  if (props.scope.scope === 'group') return { scope: 'group', groupId: props.scope.groupId }
  return { scope: 'tenant', tenantId: props.view.tenantId ?? '', governingGroupId: props.scope.governingGroupId }
}

async function send(value: unknown) {
  if (action.disabled.value || props.view.closed) return
  notice.value = null
  const change = await action.run(() => administration.requestChange({
    target: target(),
    set: { [key.value]: value },
    expected: { [key.value]: reviewedDigest.value },
    ...(reviewedMigration.value ? { transition: { kind: 'definition-migration' as const, key: key.value, expectedRevision: reviewedRevision.value } } : {}),
    justification: { reasonCode: reasonCode.value, ...(reference.value.trim() ? { reference: reference.value.trim() } : {}) },
  }))
  if (!change) {
    if (action.code.value === 'conflict') {
      editing.value = false
      emit('changed')
    }
    return
  }
  const time = text('configuration.common.utc', { time: formatConfigurationTime(change.expiresAt ?? change.appliesAt) })
  if (change.status === 'rejected') {
    action.error.value = action.messageFor({ code: 'conflict', reason: change.reasonCode ?? 'setting-changed' })
    editing.value = false
    emit('changed')
    return
  }
  notice.value = change.status === 'applied'
    ? text('configuration.admin.saved')
    : change.route === 'published-delay'
      ? text('configuration.admin.delayed', { time })
      : change.route === 'approvers'
        ? text('configuration.admin.awaiting', { count: change.requiredApprovals, time })
        : text('configuration.admin.awaiting-owner', { time })
  editing.value = false
  emit('changed')
  await restoreEditFocus()
}

const save = () => send(pruneConfigurationValue(draft.value) ?? null)
const clear = () => send(null)
</script>

<template>
  <li :class="configurationClasses.listItem">
    <UiAdaptiveRow>
      <div class="min-w-0 space-y-step-xs">
        <div :class="configurationClasses.row">
          <h2 :id="`${domId}-label`" :class="configurationClasses.legend">{{ label }}</h2>
          <UiBadge class="wrap-anywhere" :tone="declaration.risk === 'critical' ? 'error' : declaration.risk === 'high' ? 'warning' : 'neutral'">{{ text(scope.scope === 'account' ? `configuration.admin.account-risk.${declaration.risk}` : `configuration.admin.risk.${declaration.risk}`) }}</UiBadge>
          <UiBadge v-if="pending" class="wrap-anywhere" tone="warning">{{ text('configuration.admin.pending') }}</UiBadge>
        </div>
        <p v-if="label !== key && declaration.owner !== 'configuration'" :class="configurationClasses.muted" class="break-all">{{ key }}</p>
        <p :class="configurationClasses.text" class="font-medium">{{ summariseConfigurationValue(inForce) || text('configuration.admin.not-set') }}</p>
        <div v-if="setHere || provenance || view.inForce?.revisions?.[key]" :class="configurationClasses.muted" class="flex flex-wrap gap-x-step-sm gap-y-step-xs">
          <span v-if="setHere || provenance">{{ where }}</span>
          <span v-if="view.inForce?.revisions?.[key]">
            {{ text('configuration.admin.definition-version', { version: view.inForce.revisions[key]?.definitionVersion ?? text('configuration.admin.unknown-version') }) }}
            · {{ text(`configuration.admin.qualification.${view.inForce.revisions[key]?.qualification}`) }}
          </span>
        </div>
      </div>
      <template v-if="!editing && !view.closed" #actions>
        <UiButton class="w-full @min-[34rem]/row:w-auto" :id="editButtonId" type="button" variant="secondary" touch-target :aria-describedby="`${domId}-label`" :disabled="action.disabled.value" @click="edit"><span class="flex items-center gap-step-xs"><ConfigurationNavigationIcon name="edit" />{{ text(migrationRequired ? 'configuration.admin.migrate' : 'configuration.common.edit') }}</span></UiButton>
      </template>
      <template v-if="migrationRequired || action.error.value || notice || editing" #details>
        <div :class="configurationClasses.stack">
          <ConfigurationAlert v-if="migrationRequired" tone="error" :focus-on-mount="false">{{ text('configuration.admin.migration-required') }}</ConfigurationAlert>
          <ConfigurationAlert v-if="action.error.value" tone="error">{{ action.error.value }}</ConfigurationAlert>
          <ConfigurationAlert v-if="notice" tone="success" :focus-on-mount="false">{{ notice }}</ConfigurationAlert>
          <UiSurface v-if="editing" as="div" class="w-full max-w-[44rem]">
            <form ref="form" :class="configurationClasses.stack" :aria-label="text('configuration.admin.edit-title', { setting: label })" novalidate @submit.prevent="save">
              <ConfigurationValueField :id="`${domId}-value`" v-model="draft" :schema="declaration.schema" :label="label" />
              <div>
                <label :for="`${domId}-reason`" :class="configurationClasses.label">{{ text('configuration.admin.reason') }}</label>
                <UiSelectMenu :id="`${domId}-reason`" v-model="reasonCode" :items="REASONS" :item-labels="reasonLabels" class="mt-1 block min-h-[44px] w-full" />
              </div>
              <div>
                <label :for="`${domId}-reference`" :class="configurationClasses.label">{{ text('configuration.admin.reference') }}</label>
                <UiInput :id="`${domId}-reference`" v-model="reference" type="text" class="min-h-[44px]!" :aria-describedby="`${domId}-reference-hint`" />
                <p :id="`${domId}-reference-hint`" :class="configurationClasses.hint">{{ text('configuration.admin.reference-hint') }}</p>
              </div>
              <div :class="configurationClasses.row">
                <UiButton type="submit" variant="primary" touch-target :disabled="action.disabled.value">{{ text('configuration.common.save') }}</UiButton>
                <UiButton v-if="setHere" type="button" variant="danger" touch-target :disabled="action.disabled.value" @click="clear">{{ text('configuration.admin.clear') }}</UiButton>
                <UiButton type="button" variant="secondary" touch-target :disabled="action.pending.value" @click="cancelEdit">{{ text('configuration.common.cancel') }}</UiButton>
              </div>
            </form>
          </UiSurface>
        </div>
      </template>
    </UiAdaptiveRow>
  </li>
</template>
