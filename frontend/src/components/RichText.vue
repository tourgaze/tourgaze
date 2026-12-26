<script setup lang="ts">
/**
 * A translated text with **bold** and `code` in it. Builds elements instead of using
 * v-html, so a translation can never bring its own markup into the page.
 */
import { computed } from 'vue'

const props = defineProps<{ text: string }>()

const parts = computed(() => props.text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map(p => {
  if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return { tag: 'strong', text: p.slice(2, -2) }
  if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return { tag: 'code', text: p.slice(1, -1) }
  return { tag: null, text: p }
}))
</script>

<template>
  <template v-for="(p, i) in parts" :key="i"><component :is="p.tag" v-if="p.tag">{{ p.text }}</component><template v-else>{{ p.text }}</template></template>
</template>
