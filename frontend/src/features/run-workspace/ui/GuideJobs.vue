<template>
  <ul>
    <li v-for="job in jobs" :key="job.id">
      <a v-if="job.jobUrl && /^https?:\/\//i.test(job.jobUrl)" :href="job.jobUrl" target="_blank" rel="noopener noreferrer">{{ job.jobTitle }}</a>
      <strong v-else>{{ job.jobTitle }}</strong>
      · {{ job.companyName }} · {{ job.workCity }} · {{ job.salaryDesc || job.salaryRange || '薪资待核实' }} · {{ job.jobExperience || '经验待核实' }}
    </li>
  </ul>
</template>
<script setup lang="ts">
import type { JobRecord } from '@/modules/intelligent-job-search/api/jobRecordsApi';
defineProps<{ jobs: JobRecord[] }>();
</script>
<style scoped>
ul { padding-left:18px; font-size:var(--meta-size); }
li { margin:10px 0; }
</style>
