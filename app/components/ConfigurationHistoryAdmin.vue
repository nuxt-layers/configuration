<script setup lang="ts">
import type { ConfigurationAdminScope, ConfigurationHistoryEntry, ConfigurationScopeView } from '../composables/useConfigurationAdministration'

const props = defineProps<{ scope: ConfigurationAdminScope }>()
const administration = useConfigurationAdministration()
const action = useConfigurationAction()
const text = action.text
const routes = useConfigurationRoutes()
const { data: entries, error, status, refresh } = await useAsyncData(
  () => `configuration-history:${JSON.stringify(props.scope)}`,
  () => administration.history(props.scope),
)
const failure = computed(() => error.value ? action.messageFor(configurationErrorOf(error.value)) : null)
const selected = ref<{ entry: ConfigurationHistoryEntry, view: ConfigurationScopeView, scope: ConfigurationAdminScope } | null>(null)
const reference = ref('')
const notice = ref<string | null>(null)
const labelOf = (key: string) => hasConfigurationMessage(`configuration.setting.${key}`) ? text(`configuration.setting.${key}`) : key

watch(() => JSON.stringify(props.scope), () => { selected.value = null; notice.value = null; reference.value = '' })

async function review(entry: ConfigurationHistoryEntry) {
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
}

async function rollback() {
  const snapshot = selected.value
  if (!snapshot || action.disabled.value || JSON.stringify(snapshot.scope) !== JSON.stringify(props.scope)) return
  const { entry, view, scope } = snapshot
  const target = scope.scope === 'group' ? { scope: scope.scope, groupId: scope.groupId }
    : scope.scope === 'tenant' ? { scope: scope.scope, tenantId: view.tenantId ?? '', governingGroupId: scope.governingGroupId }
      : { scope: scope.scope }
  const change = await action.run(() => administration.requestChange({
    target: target as Record<string, string>,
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
}
</script>

<template>
  <div :class="configurationClasses.stack">
    <div :class="configurationClasses.row">
      <NuxtLink v-if="routes.settings" :to="{ path: routes.settings, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.admin.view-settings') }}</NuxtLink>
      <NuxtLink v-if="routes.changes" :to="{ path: routes.changes, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.admin.view-changes') }}</NuxtLink>
      <button type="button" :class="configurationClasses.secondaryButton" :disabled="status === 'pending'" @click="refresh()">{{ text('configuration.history.refresh') }}</button>
    </div>
    <ConfigurationAlert v-if="action.error.value" tone="error">{{ action.error.value }}</ConfigurationAlert>
    <ConfigurationAlert v-if="notice" tone="success" :focus-on-mount="false">{{ notice }}</ConfigurationAlert>
    <form v-if="selected" :class="configurationClasses.stack" @submit.prevent="rollback">
      <h2 :class="configurationClasses.legend">{{ text('configuration.history.rollback-review') }} — {{ labelOf(selected.entry.key) }}</h2>
      <dl :class="configurationClasses.definitions">
        <dt :class="configurationClasses.term">{{ text('configuration.history.rollback-current') }}</dt>
        <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(selected.view.values[selected.entry.key]) || text('configuration.admin.not-set') }}</dd>
        <dt :class="configurationClasses.term">{{ text('configuration.history.rollback-proposed') }}</dt>
        <dd :class="configurationClasses.definition">{{ summariseConfigurationValue(selected.entry.previous) || text('configuration.admin.not-set') }}</dd>
      </dl>
      <p>{{ text('configuration.history.rollback-warning') }}</p>
      <label for="configuration-rollback-reference" :class="configurationClasses.label">{{ text('configuration.admin.reference') }}</label>
      <input id="configuration-rollback-reference" v-model="reference" :class="configurationClasses.input" maxlength="200">
      <div :class="configurationClasses.row">
        <button type="submit" :class="configurationClasses.primaryButton" :disabled="action.disabled.value">{{ text('configuration.history.rollback-submit') }}</button>
        <button type="button" :class="configurationClasses.secondaryButton" @click="selected = null">{{ text('configuration.common.cancel') }}</button>
      </div>
    </form>
    <p v-if="status === 'pending'" role="status">{{ text('configuration.common.loading') }}</p>
    <ConfigurationAlert v-else-if="failure" tone="error">{{ failure }}</ConfigurationAlert>
    <template v-else-if="entries">
      <p :class="configurationClasses.muted">{{ text('configuration.history.limit') }}</p>
      <p v-if="entries.length === 0">{{ text('configuration.history.empty') }}</p>
      <ul v-else :class="configurationClasses.list">
        <li v-for="entry in entries" :key="`${entry.changeId}:${entry.key}`" :class="configurationClasses.listItem">
          <article :class="configurationClasses.stack" class="w-full">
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
            <button type="button" :class="configurationClasses.secondaryButton" :disabled="action.disabled.value" @click="review(entry)">{{ text('configuration.history.rollback-review') }}</button>
          </article>
        </li>
      </ul>
    </template>
  </div>
</template>
