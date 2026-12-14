import type { FeatureManifest } from '@/app/feature';

const manifest: FeatureManifest = {
  id: 'run-workspace',
  order: 5,
  routes: [{
    path: '/workspace',
    name: 'recruitment-workspace',
    component: () => import('./ui/RecruitmentRunPage.vue'),
    meta: { public: true, title: '获取岗位', subtitle: '按岗位目标和城市获取招聘信息' },
  }],
  navigation: [
    { title: '获取岗位', icon: 'mdi mdi-magnify', to: '/workspace', group: 'workspace' },
    { title: '筛选与投递', icon: 'mdi mdi-briefcase-outline', to: '/workspace?view=history', group: 'workspace' },
    { title: '求职策略', icon: 'mdi mdi-tune-variant', to: '/workspace?view=assets', group: 'workspace' },
  ],
};

export default manifest;
