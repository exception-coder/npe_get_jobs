<template>
  <div class="app-frame">
    <button v-if="mobileNavOpen" class="nav-scrim" aria-label="关闭导航" @click="mobileNavOpen = false" />
    <aside class="app-nav" :class="{ open: mobileNavOpen, collapsed }">
      <div class="brand-row">
        <router-link :to="navigationTarget('/workspace')" class="brand-link" aria-label="Career Flow 首页" @click="mobileNavOpen = false"><span>CF</span><div v-if="!collapsed"><strong>Career Flow</strong><small>求职伙伴</small></div></router-link>
        <button ref="navCloseButton" class="nav-close" type="button" aria-label="关闭导航" @click="mobileNavOpen = false"><i class="mdi mdi-close" /></button>
      </div>

      <nav aria-label="主导航">
        <section v-for="group in groups" :key="group.id">
          <p v-if="!collapsed">{{ group.title }}</p>
          <router-link v-for="item in group.items" :key="item.title" :to="navigationTarget(item.to)" custom v-slot="{ href, navigate, isExactActive }">
            <a :href="href" :aria-label="item.title" :title="collapsed ? item.title : undefined"
              :aria-current="isExactActive && matchesView(item.to) ? 'page' : undefined" @click="selectNavigation($event, navigate)">
              <i :class="item.icon" aria-hidden="true" /><span v-if="!collapsed">{{ item.title }}</span>
            </a>
          </router-link>
        </section>
      </nav>

      <div class="nav-foot">
        <div v-if="!collapsed" class="engine-row">
          <span :class="browserState" aria-hidden="true" />
          <div><strong role="status">{{ browserStateText }}</strong><router-link :to="navigationTarget('/workspace?sources=open')" @click="mobileNavOpen = false">查看平台登录</router-link></div>
        </div>
        <button class="collapse-button" type="button" :aria-label="collapsed ? '展开导航' : '收起导航'" @click="desktopCollapsed = !desktopCollapsed"><i :class="collapsed ? 'mdi mdi-chevron-right' : 'mdi mdi-chevron-left'" /><span v-if="!collapsed">收起</span></button>
      </div>
    </aside>

    <div class="app-main" :class="{ 'nav-collapsed': collapsed }">
      <header class="app-topbar">
        <button ref="navOpenButton" class="mobile-menu" type="button" aria-label="打开导航" :aria-expanded="mobileNavOpen" @click="mobileNavOpen = true"><i class="mdi mdi-menu" /></button>
        <span class="topbar-spacer" />
        <details ref="accountMenu" class="account-menu" @keydown.esc.stop="closeAccountMenu(true)">
          <summary class="account-chip" aria-label="个人中心"><span><i class="mdi mdi-account-outline" aria-hidden="true" /></span><strong>个人中心</strong></summary>
          <div class="account-links">
            <router-link :to="navigationTarget('/workspace?view=profile')" @click="closeAccountMenu()"><i class="mdi mdi-account-cog-outline" aria-hidden="true" />个人配置</router-link>
            <router-link :to="navigationTarget('/workspace?view=resume')" @click="closeAccountMenu()"><i class="mdi mdi-file-document-outline" aria-hidden="true" />我的简历</router-link>
          </div>
        </details>
      </header>
      <main id="main-content" class="app-content">
        <router-view v-slot="{ Component }"><transition name="page" mode="out-in"><component :is="Component" /></transition></router-view>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { featureNavigation } from './featureRegistry';
import { workspaceView } from './workspaceView';
import { loadBrowserHealth } from '@/entities/recruitment-platform/model/platforms';

const route = useRoute();
const router = useRouter();
const desktopCollapsed = ref(false);
const mobileViewport = ref(false);
const collapsed = computed(() => desktopCollapsed.value && !mobileViewport.value);
const mobileNavOpen = ref(false);
const navCloseButton = ref<HTMLButtonElement | null>(null);
const navOpenButton = ref<HTMLButtonElement | null>(null);
const accountMenu = ref<HTMLDetailsElement | null>(null);
const browserState = ref<'checking' | 'ready' | 'offline'>('checking');
const browserStateText = computed(() => ({ checking: '正在检查浏览器服务', ready: '浏览器服务可用', offline: '浏览器服务暂不可用' })[browserState.value]);

const groups = computed(() => {
  const definitions = [
    { id: 'workspace', title: '求职' },
    { id: 'tools', title: '管理' },
  ] as const;
  return definitions.map((group) => ({ ...group, items: featureNavigation.filter((item) => (item.group ?? 'tools') === group.id) })).filter(({ items }) => items.length);
});

const media = window.matchMedia('(max-width: 760px)');
function syncViewport() {
  mobileViewport.value = media.matches;
  if (!mobileViewport.value) mobileNavOpen.value = false;
}

function navigationTarget(to = '/workspace') {
  const target = router.resolve(to);
  if (target.path !== '/workspace' || typeof route.query.platform !== 'string') return to;
  return { path: target.path, query: { ...target.query, platform: route.query.platform } };
}

function matchesView(to = '/workspace') {
  const target = router.resolve(to);
  if (target.path !== '/workspace') return true;
  return workspaceView(target.query) === workspaceView(route.query);
}

function selectNavigation(event: MouseEvent, navigate: (event: MouseEvent) => Promise<unknown>) {
  void navigate(event);
  if (event.defaultPrevented) mobileNavOpen.value = false;
}

function closeAccountMenu(restoreFocus = false) {
  const menu = accountMenu.value;
  if (!menu?.open) return;
  menu.open = false;
  if (restoreFocus) menu.querySelector('summary')?.focus();
}

function closeAccountOnOutsideClick(event: MouseEvent) {
  if (event.target instanceof Node && !accountMenu.value?.contains(event.target)) closeAccountMenu();
}

watch(() => route.fullPath, () => { mobileNavOpen.value = false; });
watch(mobileNavOpen, async (open) => {
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) {
    await nextTick();
    navCloseButton.value?.focus();
  }
});

function closeNavigationOnEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !mobileNavOpen.value) return;
  mobileNavOpen.value = false;
  navOpenButton.value?.focus();
}

onMounted(async () => {
  syncViewport(); media.addEventListener('change', syncViewport);
  window.addEventListener('keydown', closeNavigationOnEscape);
  document.addEventListener('click', closeAccountOnOutsideClick);
  try { browserState.value = (await loadBrowserHealth()).available ? 'ready' : 'offline'; } catch { browserState.value = 'offline'; }
});
onBeforeUnmount(() => {
  media.removeEventListener('change', syncViewport);
  window.removeEventListener('keydown', closeNavigationOnEscape);
  document.removeEventListener('click', closeAccountOnOutsideClick);
  document.body.style.overflow = '';
});
</script>

<style scoped lang="scss">
.app-frame { min-height: 100dvh; background: var(--canvas); color: var(--ink); }.app-nav { position: fixed; z-index: 1100; inset: 0 auto 0 0; display: flex; width: 224px; flex-direction: column; background: var(--nav-surface); border-right: 1px solid var(--line); transition: width var(--motion-normal), transform var(--motion-normal); }.app-nav.collapsed { width: 68px; }.brand-row { display: flex; min-height: 68px; align-items: center; justify-content: space-between; padding: 0 18px; }.brand-link { display: flex; min-width: 0; align-items: center; gap: 11px; color: var(--ink-strong); text-decoration: none; }.brand-link > span { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 10px; background: var(--accent); color: white; font: 650 11px var(--font-mono); }.brand-link div { display: grid; }.brand-link strong { font: 560 16px var(--font-display); letter-spacing: -.01em; }.brand-link small { margin-top: 2px; color: var(--ink-faint); font-size: var(--meta-size); letter-spacing: .08em; }.nav-close { display: none; }.app-nav nav { min-height: 0; flex: 1; overflow: auto; padding: 15px 12px; }.app-nav nav section + section { margin-top: 17px; }.app-nav nav p { margin: 0 10px 7px; color: var(--ink-faint); font-size: var(--meta-size); font-weight: 750; letter-spacing: .14em; text-transform: uppercase; }.app-nav nav a { display: flex; min-height: max(40px, var(--control-height)); align-items: center; gap: 11px; border-radius: 9px; padding: 0 11px; color: var(--ink-muted); font-size: var(--meta-size); text-decoration: none; }.app-nav nav a i { width: 20px; text-align: center; font-size: 17px; }.app-nav nav a:hover { background: var(--surface-subtle); color: var(--ink-strong); }.app-nav nav a[aria-current="page"] { background: var(--selection); color: var(--accent); font-weight: 600; }.app-nav.collapsed nav a { justify-content: center; padding-inline: 0; }.nav-foot { padding: 12px; }.engine-row { display: flex; align-items: center; gap: 9px; padding: 7px 6px 13px; }.engine-row > span { width: 7px; height: 7px; border-radius: 50%; background: var(--warning); }.engine-row > span.ready { background: var(--success); }.engine-row > span.offline { background: var(--danger); }.engine-row div { display: grid; }.engine-row strong { font-size: var(--meta-size); }.engine-row a { margin-top: 4px; color: var(--ink-muted); font-size: var(--meta-size); text-underline-offset: 3px; }.collapse-button { display: flex; width: 100%; min-height: 34px; align-items: center; justify-content: center; gap: 7px; border: 0; border-radius: 7px; background: transparent; color: var(--ink-faint); cursor: pointer; }.collapse-button:hover { background: var(--surface-subtle); color: var(--ink); }.app-main { min-height: 100dvh; margin-left: 224px; transition: margin-left var(--motion-normal); }.app-main.nav-collapsed { margin-left: 68px; }.app-topbar { display: flex; min-height: 64px; align-items: center; justify-content: space-between; gap: 20px; padding: 10px 34px; background: var(--canvas); }.topbar-spacer { flex: 1; }.account-chip { display: inline-flex; align-items: center; gap: 9px; color: var(--ink-muted); font-size: var(--meta-size); }.account-chip span { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 50%; background: var(--selection); color: var(--accent); font-weight: 750; }.account-chip strong { font-weight: 650; }.mobile-menu { display: none; }.app-content { min-height: calc(100dvh - 64px); }.nav-scrim { position: fixed; z-index: 1090; inset: 0; border: 0; background: rgb(31 28 24 / 38%); }.page-enter-active, .page-leave-active { transition: opacity var(--motion-fast); }.page-enter-from, .page-leave-to { opacity: 0; }
@media (max-width: 760px) { .app-nav, .app-nav.collapsed { width: min(290px, 86vw); visibility: hidden; transform: translateX(-100%); }.app-nav.open { visibility: visible; transform: translateX(0); }.app-main, .app-main.nav-collapsed { margin-left: 0; }.app-topbar { min-height: 64px; justify-content: flex-start; padding: 10px 16px; }.mobile-menu { display: grid; flex: 0 0 38px; width: 38px; height: 38px; place-items: center; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--surface); color: var(--ink); }.account-menu { margin-left: auto; }.account-chip strong { display: none; }.nav-close { display: grid; width: 34px; height: 34px; place-items: center; border: 0; background: transparent; color: var(--ink-muted); }.collapse-button { display: none; }.app-content { min-height: calc(100dvh - 64px); } }
.account-menu { position: relative; }
.account-chip { min-height: 38px; border-radius: 8px; cursor: pointer; list-style: none; }
.account-chip::-webkit-details-marker { display: none; }
.account-chip i { font-size: 19px; }
.account-links {
  position: absolute;
  z-index: 40;
  inset: calc(100% + 8px) 0 auto auto;
  display: grid;
  min-width: 152px;
  gap: 2px;
  padding: 5px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: var(--shadow-elevated);
}
.account-links a {
  display: flex;
  min-height: 40px;
  align-items: center;
  gap: 9px;
  padding: 0 9px;
  border-radius: 7px;
  color: var(--ink);
  font-size: var(--meta-size);
  text-decoration: none;
}
.account-links a:hover { background: var(--surface-subtle); }
.account-menu :focus-visible, .app-nav :focus-visible, .mobile-menu:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
</style>
