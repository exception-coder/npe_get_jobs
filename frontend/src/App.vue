<template>
  <v-app>
    <GlobalSnackbar />
    <router-view />
  </v-app>
</template>

<script setup lang="ts">
import GlobalSnackbar from '@/components/GlobalSnackbar.vue';
</script>
