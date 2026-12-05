<script setup lang="ts">
import type { ConfigurationAdminScope } from '../composables/useConfigurationAdministration'

/** A scope's settings, each with its value in force and a form to change it. */
const props = defineProps<{ scope: ConfigurationAdminScope }>()
const administration = useConfigurationAdministration()
const action = useConfigurationAction()
const text = action.text
const routes = useConfigurationRoutes()
const { data: view, error, refresh } = await useAsyncData(
  () => `configuration-admin:${JSON.stringify(props.scope)}`,
  () => administration.readScope(props.scope),
)
const search = ref('')
const category = ref(view.value?.declarations.some(item => configurationCategory(item.key) === 'general') ? 'general' : 'all')
const declarations = computed(() => view.value?.declarations ?? [])
const labelOf = (key: string) => hasConfigurationMessage(`configuration.setting.${key}`) ? text(`configuration.setting.${key}`) : key
const categoryLabel = (key: string) => hasConfigurationMessage(`configuration.admin.category.${key}`) ? text(`configuration.admin.category.${key}`) : key
const categories = computed(() => {
  const counts = new Map<string, number>()
  for (const declaration of declarations.value) {
    const group = configurationCategory(declaration.key)
    counts.set(group, (counts.get(group) ?? 0) + 1)
  }
  const order = ['general', 'localisation', 'appearance', 'organisation', 'contact', 'social', 'legal', 'seo', 'clock', 'logging', 'message-queue']
  return [{ key: 'all', count: declarations.value.length }, ...[...counts].sort(([a], [b]) => {
    const rank = (key: string) => order.includes(key) ? order.indexOf(key) : order.length
    return rank(a) - rank(b) || categoryLabel(a).localeCompare(categoryLabel(b))
  }).map(([key, count]) => ({ key, count }))]
})
const categoryLabels = computed(() => Object.fromEntries(categories.value.map(item => [item.key, text('configuration.admin.category-count', { category: categoryLabel(item.key), count: item.count })])))
const searching = computed(() => !!search.value.trim())
const currentCategory = computed({
  get: () => searching.value ? 'all' : category.value,
  set: value => { category.value = value; search.value = '' },
})
watch(categories, items => { if (!items.some(item => item.key === category.value)) category.value = 'all' })
const filtered = computed(() => {
  const term = search.value.trim().toLowerCase()
  return (view.value?.declarations ?? []).filter((declaration) => {
    const key = declaration.key
    const label = labelOf(key)
    return term ? key.toLowerCase().includes(term) || label.toLowerCase().includes(term) : category.value === 'all' || configurationCategory(key) === category.value
  })
})
const visibleKeys = computed(() => new Set(filtered.value.map(item => item.key)))
const failure = computed(() => error.value ? action.messageFor(configurationErrorOf(error.value)) : null)
const unauthenticated = computed(() => configurationErrorOf(error.value)?.code === 'unauthenticated')
</script>

<template>
  <div :class="configurationClasses.stack">
    <ConfigurationAlert v-if="failure" tone="error">
      <p>{{ failure }}</p>
      <p v-if="unauthenticated && routes.signIn" class="mt-2"><NuxtLink :to="routes.signIn" :class="configurationClasses.link">{{ text('configuration.error.unauthenticated') }}</NuxtLink></p>
    </ConfigurationAlert>
    <template v-else-if="view">
      <p :class="configurationClasses.muted">{{ text('configuration.admin.description') }}</p>
      <ConfigurationAlert v-if="view.closed" tone="warning" :focus-on-mount="false">{{ text('configuration.admin.closed') }}</ConfigurationAlert>
      <UiWorkspace>
        <template #toolbar>
          <div class="flex min-w-0 flex-wrap items-end gap-step-md">
            <div v-if="view.declarations.length" class="min-w-0 flex-1 basis-[16rem]">
              <label for="configuration-setting-search" :class="configurationClasses.label">{{ text('configuration.admin.search') }}</label>
              <UiInput id="configuration-setting-search" v-model="search" type="search" class="min-h-[44px]!" aria-describedby="configuration-search-hint" />
              <p id="configuration-search-hint" :class="configurationClasses.hint">{{ text('configuration.admin.search-hint') }}</p>
            </div>
            <div :class="configurationClasses.row">
              <NuxtLink v-if="routes.changes" :to="{ path: routes.changes, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.admin.view-changes') }} ({{ view.openChanges.length }})</NuxtLink>
              <NuxtLink v-if="routes.history" :to="{ path: routes.history, query: { ...scope } }" :class="configurationClasses.actionLink">{{ text('configuration.history.title') }}</NuxtLink>
            </div>
          </div>
        </template>
        <template v-if="declarations.length" #navigation>
          <nav v-if="declarations.length" :aria-label="text('configuration.admin.categories')">
            <div class="@min-[48rem]/workspace:hidden">
              <label for="configuration-category" :class="configurationClasses.label">{{ text('configuration.admin.categories') }}</label>
              <UiSelectMenu id="configuration-category" v-model="currentCategory" :items="categories.map(item => item.key)" :item-labels="categoryLabels" class="mt-1 block min-h-[44px] w-full" />
            </div>
            <div class="hidden @min-[48rem]/workspace:flex flex-col gap-step-xs">
              <p :class="configurationClasses.label">{{ text('configuration.admin.categories') }}</p>
              <UiButton v-for="item in categories" :key="item.key" type="button" :variant="currentCategory === item.key ? 'primary' : 'secondary'" :aria-pressed="currentCategory === item.key" touch-target class="w-full justify-start! wrap-anywhere text-start" @click="currentCategory = item.key">{{ categoryLabels[item.key] }}</UiButton>
            </div>
          </nav>
        </template>
        <div class="min-w-0">
          <div class="mb-step-sm flex flex-wrap items-center justify-between gap-step-sm">
            <p :class="configurationClasses.sectionTitle">{{ searching ? text('configuration.admin.search-all') : categoryLabel(currentCategory) }}</p>
            <p role="status" :class="configurationClasses.hint">{{ text('configuration.admin.search-results', { count: filtered.length, total: view.declarations.length }) }}</p>
          </div>
          <p v-if="view.declarations.length === 0">{{ text('configuration.admin.no-settings') }}</p>
          <p v-else-if="filtered.length === 0">{{ text('configuration.admin.no-matching-settings') }}</p>
          <ul v-if="view.declarations.length" v-show="filtered.length" :class="configurationClasses.list">
            <ConfigurationSettingEditor v-for="declaration in declarations" v-show="visibleKeys.has(declaration.key)" :key="declaration.key" :declaration="declaration" :view="view" :scope="scope" @changed="refresh()" />
          </ul>
        </div>
      </UiWorkspace>
    </template>
  </div>
</template>
