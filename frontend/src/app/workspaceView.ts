import type { LocationQuery } from 'vue-router';

export type WorkspaceView = 'operate' | 'history' | 'assets' | 'profile' | 'resume';

export function workspaceView(query: LocationQuery): WorkspaceView {
  if (query.view === 'history' || query.view === 'profile' || query.view === 'resume') return query.view;
  if (query.view === 'assets') {
    if (query.capability === 'settings') return 'profile';
    if (query.capability === 'resume') return 'resume';
    return 'assets';
  }
  return 'operate';
}
