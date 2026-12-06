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
const category = ref('all')
const categoryInitialised = ref(false)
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
  set: value => { categoryInitialised.value = true; category.value = value; search.value = '' },
})
watch(categories, items => {
  if (!categoryInitialised.value && items.length > 1) {
    categoryInitialised.value = true
    category.value = items.some(item => item.key === 'general') ? 'general' : 'all'
  } else if (!items.some(item => item.key === category.value)) category.value = 'all'
}, { immediate: true })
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
      <p :class="configurationClasses.muted" class="hidden sm:block">{{ text('configuration.admin.description') }}</p>
      <ConfigurationAlert v-if="view.closed" tone="warning" :focus-on-mount="false">{{ text('configuration.admin.closed') }}</ConfigurationAlert>
      <UiWorkspace>
        <template #toolbar>
          <div class="grid min-w-0 items-start gap-step-sm @min-[64rem]/workspace:grid-cols-[minmax(0,1fr)_auto] @min-[64rem]/workspace:items-end">
            <div v-if="view.declarations.length" class="min-w-0">
              <label for="configuration-setting-search" class="sr-only">{{ text('configuration.admin.search') }}</label>
              <div class="relative min-w-0"><ConfigurationNavigationIcon name="search" class="pointer-events-none absolute start-step-sm top-1/2 -translate-y-1/2 text-pen-muted-default" /><UiInput id="configuration-setting-search" v-model="search" type="search" :placeholder="text('configuration.admin.search-placeholder')" class="mt-0! min-h-[44px]! ps-[2.75rem]!" aria-describedby="configuration-search-hint" /></div>
              <p id="configuration-search-hint" class="sr-only">{{ text('configuration.admin.search-hint') }}</p>
            </div>
            <div class="grid min-w-0 grid-cols-2 gap-step-xs">
              <NuxtLink v-if="routes.changes" :to="{ path: routes.changes, query: { ...scope } }" :aria-label="`${text('configuration.admin.pending-short', { count: view.openChanges.length })} — ${text('configuration.admin.view-changes')}`" :class="configurationClasses.toolbarAction">
                <ConfigurationNavigationIcon name="pending" /><span class="min-w-0 wrap-anywhere">{{ text('configuration.admin.pending-short', { count: view.openChanges.length }) }}</span>
              </NuxtLink>
              <NuxtLink v-if="routes.history" :to="{ path: routes.history, query: { ...scope } }" :aria-label="`${text('configuration.history.short-title')} — ${text('configuration.history.title')}`" :class="configurationClasses.toolbarAction">
                <ConfigurationNavigationIcon name="history" /><span class="min-w-0 wrap-anywhere">{{ text('configuration.history.short-title') }}</span>
              </NuxtLink>
            </div>
          </div>
        </template>
        <template v-if="declarations.length" #navigation>
          <nav v-if="declarations.length" :aria-label="text('configuration.admin.categories')">
            <div class="@min-[48rem]/workspace:hidden">
              <label for="configuration-category" :class="configurationClasses.label">{{ text('configuration.admin.categories') }}</label>
              <UiSelectMenu id="configuration-category" v-model="currentCategory" :items="categories.map(item => item.key)" :item-labels="categoryLabels" class="mt-1 block min-h-[44px] w-full" />
            </div>
            <div class="hidden @min-[48rem]/workspace:flex min-w-0 flex-col gap-step-2xs">
              <p :class="configurationClasses.label">{{ text('configuration.admin.categories') }}</p>
              <UiButton v-for="item in categories" :key="item.key" type="button" :variant="currentCategory === item.key ? 'primary' : 'secondary'" :aria-pressed="currentCategory === item.key" :aria-label="categoryLabels[item.key]" touch-target class="w-full min-w-0 justify-start! border-transparent! text-start" @click="currentCategory = item.key">
                <span class="flex w-full min-w-0 items-center gap-step-sm"><ConfigurationNavigationIcon :name="item.key" /><span class="min-w-0 flex-1 wrap-anywhere">{{ categoryLabel(item.key) }}</span><span class="shrink-0 tabular-nums">{{ item.count }}</span></span>
              </UiButton>
            </div>
          </nav>
        </template>
        <div class="min-w-0">
          <div class="flex flex-wrap items-baseline justify-between gap-step-xs">
            <p :class="configurationClasses.sectionTitle" class="mb-0!">{{ searching ? text('configuration.admin.search-all') : categoryLabel(currentCategory) }}</p>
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
