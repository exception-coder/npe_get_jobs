<template>
  <v-app>
    <GlobalSnackbar />
    <AppShell v-if="useSecondaryShell" />
    <router-view v-else />
  </v-app>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '@/app/AppShell.vue';
import GlobalSnackbar from '@/components/GlobalSnackbar.vue';

const route = useRoute();
// Default to the immersive NextMe AI space so the legacy sidebar NEVER flashes on refresh.
const useSecondaryShell = computed(() => route.matched.length > 0 && route.meta.immersive !== true);
</script>
