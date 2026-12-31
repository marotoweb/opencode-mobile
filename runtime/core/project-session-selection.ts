import { workspaceKey } from '@/shared/contracts/workspace';
import type { Session } from '@/shared/protocol/opencode/types';
import type { ShellState } from './store';

export function rememberOpenedSession({ scopeKey, currentSessionId, lastOpenedSession, setLastOpenedSession }: {
  scopeKey: string;
  currentSessionId?: string;
  lastOpenedSession?: ShellState['lastOpenedSession'];
  setLastOpenedSession: (value: NonNullable<ShellState['lastOpenedSession']>) => void;
}) {
  if (!currentSessionId || (lastOpenedSession?.scopeKey === scopeKey && lastOpenedSession.sessionId === currentSessionId)) return;
  setLastOpenedSession({ scopeKey, sessionId: currentSessionId });
}

export function canonicalWorkspaceScopeKey(scopeKey: string, connectionId: string, directory?: string) {
  if (!directory) return scopeKey;
  const [, registeredDirectory] = JSON.parse(scopeKey) as [string, string];
  return directory === registeredDirectory ? scopeKey : workspaceKey({ connectionId, projectPath: directory });
}

export function rememberedSessionForWorkspace({ connectionId, directory, currentSessionId, lastOpenedSession }: {
  connectionId: string;
  directory?: string;
  currentSessionId?: string;
  lastOpenedSession?: ShellState['lastOpenedSession'];
}) {
  if (currentSessionId || !directory || !lastOpenedSession) return undefined;
  return lastOpenedSession.scopeKey === workspaceKey({ connectionId, projectPath: directory })
    ? lastOpenedSession.sessionId
    : undefined;
}

export function reconcileProjectSessionSelection({ sessions, currentSessionId, explicitSessionId, keepCurrentSession = false, setCurrentSessionId, clearExplicitSessionId }: {
  sessions: (Pick<Session, 'id'> & { time?: Session['time'] })[];
  currentSessionId?: string;
  explicitSessionId?: string;
  // A restored last-opened selection is validated by the bootstrap refresh,
  // not by a possibly empty or stale cached session list.
  keepCurrentSession?: boolean;
  setCurrentSessionId: (id?: string) => void;
  clearExplicitSessionId: () => void;
}) {
  // An explicit selection can arrive before the project catalog catches up.
  if (currentSessionId && explicitSessionId !== currentSessionId && !keepCurrentSession && !sessions.some(({ id }) => id === currentSessionId)) {
    setCurrentSessionId(sessions.find((session) => !session.time?.archived)?.id);
  }
  if (explicitSessionId && sessions.some(({ id }) => id === explicitSessionId)) clearExplicitSessionId();
}
