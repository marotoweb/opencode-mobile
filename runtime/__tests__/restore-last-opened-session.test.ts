// @vitest-environment happy-dom

import '../../tests/helpers/native-view-hosts';
import '../../tests/helpers/native-animation';
import '../../tests/helpers/cloud-link-platform';
import { describe, expect, it, vi } from 'vitest';

import { createAppCore } from '@/runtime/core/create-app-core';
import type { ChatPreferences } from '@/shared/preferences/opencode-preferences';
import { getConnectionScope } from '@/shared/contracts/connection-scope';
import { workspaceKey } from '@/shared/contracts/workspace';
import { projectSessionsKey } from '@/features/sessions/services/queries';
import type { ScopedOpencodeClient } from '@/shared/protocol/opencode/client';

vi.mock('expo-router', () => ({ usePathname: () => '/' }));
vi.mock('expo-clipboard', () => ({}));

const settings = { serverUrl: 'http://127.0.0.1:4096', username: '', password: '', directory: '' };

describe('last opened chat restoration', () => {
  it('restores the remembered session in the derived workspace scope on a cold start', async () => {
    const core = createAppCore({ settings, chatPreferences: {} as ChatPreferences, controlPlaneUrl: '' });
    const connectionId = 'server';
    const placeholder = workspaceKey({ connectionId, projectPath: '' });
    const actual = workspaceKey({ connectionId, projectPath: '/repo' });
    const identity = { connectionId, connectionScope: getConnectionScope(settings), authRevision: 0 };
    const client = { __opencode: { contract: 'v2', directory: '/repo' } } as ScopedOpencodeClient;
    const refreshSessions = vi.fn(async () => {
      core.queryClient.setQueryData(projectSessionsKey(identity, client), [
        { id: 'newest', directory: '/repo' }, { id: 'ses_last', directory: '/repo' },
      ]);
    });
    const sources = {
      workspaceKey: placeholder, projectPath: '/repo', binding: { revision: 0, suspend: vi.fn() },
      catalog: { isCurrent: () => true, actions: {
        loadProjectCatalog: vi.fn(async () => ({ currentProjectPath: '/repo', serverProjects: [] })),
        refreshProjectCatalog: vi.fn(async () => {}),
      } },
      refreshSessions, refreshSessionStatuses: vi.fn(async () => {}), refreshSessionSummary: vi.fn(async () => {}),
      refreshMessages: vi.fn(async () => []), refreshSessionDiff: vi.fn(async () => []),
      refreshSessionTodos: vi.fn(async () => []), refreshPendingInteractions: vi.fn(async () => {}),
    };
    const scope = { update: vi.fn(), dispose: vi.fn() };
    const manager = {
      getState: () => ({ connection: { status: 'connected', message: 'Connected' } }),
      getProjectClient: () => client, getCatalogClient: () => client,
      getProjectAccess: () => ({ identity, client, revision: 0, isCurrent: () => true }),
      realtime: { createScope: () => scope, getProjectSources: () => sources, subscribeProjects: () => () => {} },
      onInvalidated: () => () => {}, subscribe: () => () => {}, isDemanded: () => true,
    } as unknown as NonNullable<ReturnType<typeof core.connections.get>>;
    vi.spyOn(core.connections, 'get').mockReturnValue(manager);
    // The workspace holds the derived active project while the binding still
    // uses the placeholder key; persisted selection and lastOpenedSession use
    // the canonical project key.
    core.store.getState().setSelection(placeholder, { activeProjectPath: '/repo' });
    core.store.getState().setSelection(actual, { currentSessionId: 'ses_last', isBootstrappingChat: false, activeSessionsVisible: false });
    core.store.getState().setShellValue('lastOpenedSession', { scopeKey: actual, sessionId: 'ses_last' });
    core.commands.workspace.change(() => [{ id: connectionId, name: 'server', enabled: true, settings, preferences: {}, projects: [''] }]);
    core.store.getState().setRegistry({ ready: true, focus: { connectionId, projectPath: '' } });
    const stop = core.projects.start();
    await vi.waitFor(() => expect(core.store.getState().selection[placeholder]?.currentSessionId).toBe('ses_last'));
    expect(core.store.getState().shell.lastOpenedSession).toEqual({ scopeKey: actual, sessionId: 'ses_last' });
    expect(refreshSessions).toHaveBeenCalled();
    stop(); core.commands.workspace.dispose(); core.queryClient.clear();
  });
});
