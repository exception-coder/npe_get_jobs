import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    immersive?: boolean;
    public?: boolean;
    title?: string;
    subtitle?: string;
  }
}

