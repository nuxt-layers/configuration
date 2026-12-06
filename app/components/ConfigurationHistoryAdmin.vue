<script setup lang="ts">
import type { ConfigurationAdminScope, ConfigurationHistoryEntry, ConfigurationScopeView } from '../composables/useConfigurationAdministration'

const props = defineProps<{ scope: ConfigurationAdminScope }>()
const administration = useConfigurationAdministration()
const action = useConfigurationAction()
const text = action.text
const { data: entries, error, status, refresh } = await useAsyncData(
  () => `configuration-history:${JSON.stringify(props.scope)}`,
  () => administration.history(props.scope),
)
const failure = computed(() => error.value ? action.messageFor(configurationErrorOf(error.value)) : null)
const selected = ref<{ entry: ConfigurationHistoryEntry, view: ConfigurationScopeView, scope: ConfigurationAdminScope } | null>(null)
const reference = ref('')
const search = ref('')
const labelOf = (key: string) => hasConfigurationMessage(`configuration.setting.${key}`) ? text(`configuration.setting.${key}`) : key
const filteredEntries = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (entries.value ?? []).filter(entry => !term || entry.key.toLowerCase().includes(term) || labelOf(entry.key).toLowerCase().includes(term))
})
const reviewForm = ref<HTMLFormElement | null>(null)
const reviewTrigger = ref<HTMLElement | null>(null)
async function cancelReview() {
  if (action.pending.value) return
  selected.value = null
  await nextTick()
  reviewTrigger.value?.focus()
}
const notice = ref<string | null>(null)

watch(() => JSON.stringify(props.scope), () => { selected.value = null; notice.value = null; reference.value = '' })

async function review(entry: ConfigurationHistoryEntry, event: MouseEvent) {
  reviewTrigger.value = event.currentTarget as HTMLElement
  selected.value = null
  notice.value = null
  reference.value = ''
  const scope = { ...props.scope }
  const view = await action.run(() => administration.readScope(scope))
  if (!view || JSON.stringify(scope) !== JSON.stringify(props.scope)) return
  const declaration = view.declarations.find(item => item.key === entry.key)
  if (!declaration || view.closed || view.inForce?.unavailableKeys?.includes(entry.key)) {
    action.error.value = text('configuration.history.rollback-unavailable')
    return
  }
  selected.value = { entry, view, scope }
  await nextTick()
  reviewForm.value?.querySelector<HTMLElement>('input')?.focus()
}

async function rollback() {
  const snapshot = selected.value
  if (!snapshot || action.disabled.value || JSON.stringify(snapshot.scope) !== JSON.stringify(props.scope)) return
  const { entry, view, scope } = snapshot
  const target: Record<string, string> = { scope: scope.scope }
  if (scope.scope === 'group') target.groupId = scope.groupId
  if (scope.scope === 'tenant') {
    target.tenantId = view.tenantId ?? ''
    target.governingGroupId = scope.governingGroupId
  }
  const change = await action.run(() => administration.requestChange({
    target,
    set: { [entry.key]: entry.previous },
    expected: { [entry.key]: view.digests[entry.key] ?? null },
    transition: { kind: 'rollback', key: entry.key, expectedRevision: view.storedRevisions?.[entry.key] ?? null, historyChangeId: entry.changeId },
    justification: { reasonCode: 'correction', ...(reference.value.trim() ? { reference: reference.value.trim() } : {}) },
  }))
  if (!change) return
  selected.value = null
  if (change.status === 'rejected') {
    action.error.value = action.messageFor({ code: 'conflict', reason: change.reasonCode ?? 'setting-changed' })
    return
  }
  notice.value = text(change.status === 'applied' ? 'configuration.history.rollback-applied' : 'configuration.history.rollback-requested')
  await refresh()
  await nextTick()
  reviewTrigger.value?.focus()
}
</script>

<template>
  <div :class="configurationClasses.stack">
    <ConfigurationNavigation v-if="entries && !failure" :scope="scope" current="history" />
    <div v-if="entries && !failure" class="flex min-w-0 flex-wrap items-center justify-between gap-step-sm">
      <p :class="configurationClasses.muted">{{ text('configuration.history.limit') }}</p>
      <UiButton touch-target type="button" variant="secondary" :disabled="status === 'pending'" @click="refresh()"><span class="flex items-center gap-step-xs"><ConfigurationNavigationIcon name="refresh" />{{ text('configuration.history.refresh') }}</span></UiButton>
    </div>
    <ConfigurationAlert v-if="action.error.value" tone="error">{{ action.error.value }}</ConfigurationAlert>
    <ConfigurationAlert v-if="notice" tone="success" :focus-on-mount="false">{{ notice }}</ConfigurationAlert>
    <UiSurface v-if="selected" as="div" class="w-full max-w-[44rem]"><form ref="reviewForm" :class="configurationClasses.stack" @submit.prevent="rollback">
      <h2 :class="configurationClasses.legend">{{ text('configuration.history.rollback-review') }} — {{ labelOf(selected.entry.key) }}</h2>
      <dl :class="configurationClasses.definitions">
        <dt :class="configurationClasses.term">{{ text('configuration.history.rollback-current') }}</dt>
        <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(selected.view.values[selected.entry.key]) || text('configuration.admin.not-set') }}</dd>
        <dt :class="configurationClasses.term">{{ text('configuration.history.rollback-proposed') }}</dt>
        <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(selected.entry.previous) || text('configuration.admin.not-set') }}</dd>
      </dl>
      <p>{{ text('configuration.history.rollback-warning') }}</p>
      <label for="configuration-rollback-reference" :class="configurationClasses.label">{{ text('configuration.admin.reference') }}</label>
      <UiInput class="min-h-[44px]!" id="configuration-rollback-reference" v-model="reference" maxlength="200" />
      <div :class="configurationClasses.row">
        <UiButton touch-target type="submit" variant="primary" :disabled="action.disabled.value">{{ text('configuration.history.rollback-submit') }}</UiButton>
        <UiButton touch-target type="button" variant="secondary" :disabled="action.pending.value" @click="cancelReview">{{ text('configuration.common.cancel') }}</UiButton>
      </div>
    </form></UiSurface>
    <p v-if="status === 'pending'" role="status">{{ text('configuration.common.loading') }}</p>
    <ConfigurationAlert v-else-if="failure" tone="error">{{ failure }}</ConfigurationAlert>
    <template v-else-if="entries">
      <UiEmptyState v-if="entries.length === 0" :title="text('configuration.history.empty')" :description="text('configuration.history.empty-description')">
        <template #icon><ConfigurationNavigationIcon name="history" class="size-8!" /></template>
      </UiEmptyState>
      <div v-else>
        <label for="configuration-history-search" :class="configurationClasses.label">{{ text('configuration.history.search') }}</label>
        <UiInput id="configuration-history-search" v-model="search" type="search" class="min-h-[44px]!" />
        <p :class="configurationClasses.hint">{{ text('configuration.history.search-results', { count: filteredEntries.length, total: entries.length }) }}</p>
        <UiEmptyState v-if="!filteredEntries.length" :title="text('configuration.history.no-matches')">
          <template #icon><ConfigurationNavigationIcon name="search" class="size-8!" /></template>
        </UiEmptyState>
      </div>
      <ul v-if="filteredEntries.length" :class="configurationClasses.list">
        <li v-for="entry in filteredEntries" :key="`${entry.changeId}:${entry.key}`" :class="configurationClasses.listItem">
          <UiSurface as="article" :class="configurationClasses.stack" class="w-full min-w-0">
            <h2 :class="configurationClasses.legend">{{ labelOf(entry.key) }}</h2>
            <time :datetime="entry.appliedAt" :class="configurationClasses.muted">{{ text('configuration.common.utc', { time: formatConfigurationTime(entry.appliedAt) }) }}</time>
            <dl :class="configurationClasses.definitions">
              <dt :class="configurationClasses.term">{{ text('configuration.history.previous') }}</dt>
              <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(entry.previous) || text('configuration.admin.not-set') }}</dd>
              <dt :class="configurationClasses.term">{{ text('configuration.history.applied') }}</dt>
              <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(entry.next) || text('configuration.admin.not-set') }}</dd>
              <dt :class="configurationClasses.term">{{ text('configuration.history.definition') }}</dt>
              <dd :class="configurationClasses.definition">{{ entry.nextDefinition ? text('configuration.history.definition-owner-version', { owner: entry.nextDefinition.owner, version: entry.nextDefinition.version }) : text('configuration.admin.unknown-version') }}</dd>
              <dt :class="configurationClasses.term">{{ text('configuration.history.change-id') }}</dt>
              <dd :class="configurationClasses.definition">{{ entry.changeId }}</dd>
              <template v-if="entry.transition">
                <dt :class="configurationClasses.term">{{ text('configuration.history.transition') }}</dt>
                <dd :class="configurationClasses.definition">{{ text(`configuration.history.transition.${entry.transition.kind}`) }}</dd>
              </template>
            </dl>
            <UiButton touch-target type="button" variant="secondary" :disabled="action.disabled.value" @click="review(entry, $event)">{{ text('configuration.history.rollback-review') }}</UiButton>
          </UiSurface>
        </li>
      </ul>
    </template>
  </div>
</template>
