<script setup lang="ts">
/**
 * Chooses which settings to administer. The tenant is always the one this
 * host name belongs to; a tenant's settings are governed from one of its
 * root groups, a group's from the group itself, and your account's by you alone.
 */
const props = defineProps<{ scope?: string, groupId?: string, governingGroupId?: string, tenantId?: string }>()
const text = useConfigurationText()
const route = useRoute()
const scope = ref(props.scope ?? 'group')
const groupId = ref(props.groupId ?? '')
const governingGroupId = ref(props.governingGroupId ?? '')
const tenantId = ref(props.tenantId ?? '')
function show() {
  const query: Record<string, string> = { scope: scope.value }
  if (scope.value === 'group') query.groupId = groupId.value.trim()
  if (scope.value === 'tenant') {
    query.governingGroupId = governingGroupId.value.trim()
    if (tenantId.value.trim()) query.tenantId = tenantId.value.trim()
  }
  return navigateTo({ path: route.path, query })
}
</script>

<template>
  <form :class="configurationClasses.stack" @submit.prevent="show">
    <fieldset :class="configurationClasses.fieldset">
      <legend :class="configurationClasses.legend">{{ text('configuration.admin.choose-scope') }}</legend>
      <div v-for="option in ['account', 'group', 'tenant', 'platform']" :key="option" :class="configurationClasses.row">
        <input :id="`configuration-scope-${option}`" v-model="scope" type="radio" name="scope" :value="option" :class="configurationClasses.radio">
        <label :for="`configuration-scope-${option}`" :class="configurationClasses.label" class="inline-flex min-h-[44px] items-center">{{ text(`configuration.admin.scope.${option}`) }}</label>
      </div>
    </fieldset>
    <div v-if="scope === 'group'">
      <label for="configuration-group-id" :class="configurationClasses.label">{{ text('configuration.admin.group-id') }}</label>
      <UiInput class="min-h-[44px]!" id="configuration-group-id" v-model="groupId" type="text" required />
    </div>
    <div v-if="scope === 'tenant'">
      <label for="configuration-governing-group-id" :class="configurationClasses.label">{{ text('configuration.admin.governing-group-id') }}</label>
      <UiInput class="min-h-[44px]!" id="configuration-governing-group-id" v-model="governingGroupId" type="text" required />
      <label for="configuration-tenant-id" :class="configurationClasses.label">{{ text('configuration.admin.tenant-id') }}</label>
      <UiInput class="min-h-[44px]!" id="configuration-tenant-id" v-model="tenantId" type="text" aria-describedby="configuration-tenant-hint" />
      <p id="configuration-tenant-hint" :class="configurationClasses.hint">{{ text('configuration.admin.tenant-id-hint') }}</p>
    </div>
    <div :class="configurationClasses.row">
      <UiButton touch-target type="submit" variant="primary">{{ text('configuration.admin.show') }}</UiButton>
    </div>
  </form>
</template>
