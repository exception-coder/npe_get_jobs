import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { featureRoutes } from '@/app/featureRegistry';
import CareerWorkspace from '@/views/CareerWorkspace.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'nextme-home',
    component: CareerWorkspace,
    meta: {
      immersive: true,
      public: true,
      title: 'NextMe AI · 智能求职空间',
    },
  },
  ...featureRoutes,
  {
    path: '/:pathMatch(.*)*',
    component: () => import('@/views/NotFound.vue'),
  },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});
