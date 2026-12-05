<script setup lang="ts">
const text = useConfigurationText()
const scope = useConfigurationAdminScope()
useHead({ title: text('configuration.admin.changes-title') })
</script>

<template>
  <main :class="configurationClasses.page">
    <UiSurface as="div" :class="configurationClasses.card" class="@container/workspace">
      <h1 :class="configurationClasses.title">{{ text('configuration.admin.changes-title') }}</h1>
      <ConfigurationChangesAdmin v-if="scope" :key="JSON.stringify(scope)" :scope="scope" />
      <ConfigurationScopeChooser v-else class="max-w-[40rem]" />
    </UiSurface>
  </main>
</template>
