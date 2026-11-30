<script setup lang="ts">
import type { ConfigurationAdminScope } from '../composables/useConfigurationAdministration'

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
const labelOf = (key: string) => hasConfigurationMessage(`configuration.setting.${key}`) ? text(`configuration.setting.${key}`) : key
</script>

<template>
  <div :class="configurationClasses.stack">
    <div :class="configurationClasses.row">
      <NuxtLink v-if="routes.settings" :to="{ path: routes.settings, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.admin.view-settings') }}</NuxtLink>
      <NuxtLink v-if="routes.changes" :to="{ path: routes.changes, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.admin.view-changes') }}</NuxtLink>
      <button type="button" :class="configurationClasses.secondaryButton" :disabled="status === 'pending'" @click="refresh()">{{ text('configuration.history.refresh') }}</button>
    </div>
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
            </dl>
          </article>
        </li>
      </ul>
    </template>
  </div>
</template>
