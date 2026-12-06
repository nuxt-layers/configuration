<script setup lang="ts">
import type { ConfigurationAdminScope } from '../composables/useConfigurationAdministration'

const props = defineProps<{ scope: ConfigurationAdminScope; current: 'settings' | 'changes' | 'history'; pendingCount?: number }>()
const text = useConfigurationText()
const routes = useConfigurationRoutes()
const items = computed(() => {
  const pendingLabel = props.pendingCount === undefined ? text('configuration.admin.pending-label') : text('configuration.admin.pending-short', { count: props.pendingCount })
  const candidates = [
    { key: 'settings', path: routes.settings, label: text('configuration.admin.settings-label'), accessibleLabel: text('configuration.admin.settings-label') },
    { key: 'changes', path: routes.changes, label: pendingLabel, accessibleLabel: `${pendingLabel} — ${text('configuration.admin.view-changes')}` },
    { key: 'history', path: routes.history, label: text('configuration.history.short-title'), accessibleLabel: `${text('configuration.history.short-title')} — ${text('configuration.history.title')}` },
  ]
  return candidates.flatMap(item => item.path ? [{
    key: item.key, to: { path: item.path, query: { ...props.scope } }, label: item.label,
    accessibleLabel: item.accessibleLabel, current: props.current === item.key,
  }] : [])
})
</script>

<template>
  <UiNavigation v-if="items.length" :label="text('configuration.admin.navigation')" :items="items">
    <template #icon="{ item }">
      <ConfigurationNavigationIcon :name="item.key === 'settings' ? 'general' : item.key === 'changes' ? 'pending' : 'history'" />
    </template>
  </UiNavigation>
</template>
