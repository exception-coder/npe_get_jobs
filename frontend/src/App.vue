<template>
  <v-app>
    <GlobalSnackbar />
    <router-view v-if="isImmersive" />
    <AppShell v-else />
  </v-app>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppShell from '@/app/AppShell.vue';
import GlobalSnackbar from '@/components/GlobalSnackbar.vue';

const route = useRoute();
const isImmersive = computed(() => Boolean(route.meta.immersive));
</script>
