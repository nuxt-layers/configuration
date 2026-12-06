<script setup lang="ts">
const text = useConfigurationText()
const scope = useConfigurationAdminScope()
const route = useRoute()
useHead({ title: text('configuration.admin.title') })
</script>

<template>
  <main :class="configurationClasses.page">
    <UiSurface as="div" :bordered="false" :class="configurationClasses.card">
      <h1 :class="configurationClasses.title">{{ text('configuration.admin.title') }}</h1>
      <ConfigurationSettingsAdmin v-if="scope" :key="JSON.stringify(scope)" :scope="scope" />
      <ConfigurationScopeChooser v-else class="max-w-[40rem]" :scope="route.query.scope as string | undefined" />
    </UiSurface>
  </main>
</template>
