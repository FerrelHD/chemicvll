import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Project } from '@/types/database';
import { deleteFromCloud } from '@/lib/supabase-delete';
import { getProjectEnvRowId } from '@/lib/crypto-vault';

export interface DevProject extends Project {
  serverState: 'running' | 'stopped' | 'error';
  pid: number | null;
  logs: string[];
  encryptedEnv?: {
    encryptedPayload: string;
    iv: string;
    salt: string;
  };
}

export interface SystemMetrics {
  totalGB: number;
  usedGB: number;
  freeGB: number;
  usedPercent: number;
  platform: string;
  cpuCount: number;
}

interface DevState {
  projects: DevProject[];
  activeLogProjectId: string | null;
  systemMetrics: SystemMetrics | null;
  isLocal: boolean;
  setActiveLogProjectId: (id: string | null) => void;
  setSystemMetrics: (metrics: SystemMetrics | null) => void;
  setProjectState: (id: string, serverState: 'running' | 'stopped' | 'error', pid?: number | null) => void;
  startServer: (id: string) => Promise<void>;
  stopServer: (id: string) => Promise<void>;
  restartServer: (id: string) => Promise<void>;
  syncLocalRunner: () => Promise<void>;
  fetchProjectLogs: (id: string) => Promise<void>;
  appendLog: (id: string, logLine: string) => void;
  saveProjectEnv: (
    id: string,
    encrypted: { encryptedPayload: string; iv: string; salt: string }
  ) => void;
  addProject: (project: Omit<DevProject, 'id' | 'serverState' | 'pid' | 'logs'>) => void;
  deleteProject: (id: string) => void;
}

const INITIAL_PROJECTS: DevProject[] = [
  {
    id: 'proj-nexus-os',
    name: 'Personal OS (chemicvll)',
    description: 'Personal Command Center, Career Pipeline & Dev Runner',
    status: 'active',
    color_code: '#FF6B00',
    repo_url: 'https://github.com/FerrelHD/chemicvll',
    prod_url: null,
    local_path: '/Users/Ferrel/Finesser/Career/chemicvll',
    start_command: 'npm run dev',
    default_port: 3000,
    target_date: null,
    serverState: 'stopped',
    pid: null,
    logs: [
      '[Runner] System ready. Port 3000 mapped to Personal OS.',
    ],
  },
  {
    id: 'proj-fersya-shop-backend',
    name: 'Fersya Shop (Laravel Backend)',
    description: 'PHP Artisan API & E-Commerce Server',
    status: 'active',
    color_code: '#10B981',
    repo_url: null,
    prod_url: null,
    local_path: '/Users/Ferrel/Finesser/Career/Fersya/fersya-shop',
    start_command: 'php artisan serve',
    default_port: 8000,
    target_date: null,
    serverState: 'stopped',
    pid: null,
    logs: [
      '[Runner] Ready to run php artisan serve on port 8000.',
    ],
  },
  {
    id: 'proj-fersya-shop-vite',
    name: 'Fersya Shop (Vite Assets)',
    description: 'Vite Frontend Hot Module Reloading & Assets',
    status: 'active',
    color_code: '#646CFF',
    repo_url: null,
    prod_url: null,
    local_path: '/Users/Ferrel/Finesser/Career/Fersya/fersya-shop',
    start_command: 'npm run dev',
    default_port: 5173,
    target_date: null,
    serverState: 'stopped',
    pid: null,
    logs: [
      '[Runner] Ready to run npm run dev on port 5173.',
    ],
  },
  {
    id: 'proj-kopi-backend',
    name: 'Website Kopi (Laravel Backend)',
    description: 'PHP Artisan API & Backend Server',
    status: 'active',
    color_code: '#FF2D20',
    repo_url: null,
    prod_url: null,
    local_path: 'E:\\College Stuff\\Career\\Website Kopi',
    start_command: 'php artisan serve',
    default_port: 8000,
    target_date: null,
    serverState: 'stopped',
    pid: null,
    logs: [
      '[Runner] Ready to run php artisan serve on port 8000.',
    ],
  },
  {
    id: 'proj-kopi-vite',
    name: 'Website Kopi (Vite Assets)',
    description: 'Vite Frontend Hot Module Reloading',
    status: 'active',
    color_code: '#646CFF',
    repo_url: null,
    prod_url: null,
    local_path: 'E:\\College Stuff\\Career\\Website Kopi',
    start_command: 'npm run dev',
    default_port: 5173,
    target_date: null,
    serverState: 'stopped',
    pid: null,
    logs: [
      '[Runner] Ready to run npm run dev on port 5173.',
    ],
  },
];

export function reconcileRunningProjects(
  projects: DevProject[],
  runningMap: Map<string, number>,
  isLocal: boolean
): DevProject[] {
  let changed = false;
  const next = projects.map((p) => {
    const runningPid = runningMap.get(p.id);
    if (runningPid) {
      if (p.serverState === 'running' && p.pid === runningPid) return p;
      changed = true;
      return { ...p, serverState: 'running' as const, pid: runningPid };
    }
    if (p.serverState === 'running' && isLocal) {
      changed = true;
      return { ...p, serverState: 'stopped' as const, pid: null };
    }
    return p;
  });
  return changed ? next : projects;
}

export const useDevStore = create<DevState>()(
  persist(
    (set, get) => ({
      projects: INITIAL_PROJECTS,
      activeLogProjectId: null,
      systemMetrics: null,
      isLocal: true,

      setActiveLogProjectId: (id) => set({ activeLogProjectId: id }),
      setSystemMetrics: (metrics) => set({ systemMetrics: metrics }),
      setProjectState: (id, serverState, pid) =>
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id
              ? {
                  ...p,
                  serverState,
                  pid: pid !== undefined ? pid : p.pid,
                }
              : p
          ),
        })),

      syncLocalRunner: async () => {
        if (typeof window === 'undefined') return;

        try {
          const res = await fetch('/api/dev/status');
          if (!res.ok) return;
          const data = await res.json();
          const nextIsLocal = Boolean(data.isLocal);
          const nextMetrics: SystemMetrics | null = data.metrics || null;
          const runningMap = Array.isArray(data.running)
            ? new Map<string, number>(
                data.running.map((r: { projectId: string; pid: number }) => [r.projectId, r.pid])
              )
            : null;

          set((state) => {
            const prevM = state.systemMetrics;
            const metricsChanged =
              (prevM === null) !== (nextMetrics === null) ||
              (prevM !== null &&
                nextMetrics !== null &&
                (prevM.totalGB !== nextMetrics.totalGB ||
                  prevM.usedGB !== nextMetrics.usedGB ||
                  prevM.freeGB !== nextMetrics.freeGB ||
                  prevM.usedPercent !== nextMetrics.usedPercent));

            const nextProjects = runningMap
              ? reconcileRunningProjects(state.projects, runningMap, nextIsLocal)
              : state.projects;

            const isLocalChanged = state.isLocal !== nextIsLocal;
            const projectsChanged = nextProjects !== state.projects;

            if (!isLocalChanged && !metricsChanged && !projectsChanged) {
              return state;
            }

            return {
              ...(isLocalChanged ? { isLocal: nextIsLocal } : {}),
              ...(metricsChanged ? { systemMetrics: nextMetrics } : {}),
              ...(projectsChanged ? { projects: nextProjects } : {}),
            };
          });
        } catch {
          // Graceful offline fallback
        }
      },

      fetchProjectLogs: async (id: string) => {
        if (typeof window === 'undefined') return;
        try {
          const res = await fetch(`/api/dev/logs?projectId=${encodeURIComponent(id)}`);
          if (!res.ok) return;
          const data = await res.json();
          if (Array.isArray(data.logs) && data.logs.length > 0) {
            set((state) => {
              const target = state.projects.find((p) => p.id === id);
              if (
                target &&
                target.logs.length === data.logs.length &&
                target.logs[target.logs.length - 1] === data.logs[data.logs.length - 1]
              ) {
                return state;
              }
              return {
                projects: state.projects.map((p) =>
                  p.id === id ? { ...p, logs: data.logs } : p
                ),
              };
            });
          }
        } catch {
          // Ignore
        }
      },

      startServer: async (id) => {
        const project = get().projects.find((p) => p.id === id);
        if (!project) return;

        const timestamp = new Date().toLocaleTimeString();

        // Only works when the app itself runs on this machine (npm run dev)
        if (typeof window !== 'undefined') {
          get().appendLog(id, `[${timestamp}] Requesting start: "${project.start_command}"...`);
          try {
            const res = await fetch('/api/dev/start', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: project.id,
                command: project.start_command,
                cwd: project.local_path,
              }),
            });

            const data = await res.json();
            if (res.ok && data.success) {
              set((state) => ({
                projects: state.projects.map((p) =>
                  p.id === id
                    ? {
                        ...p,
                        serverState: 'running',
                        pid: data.pid,
                        logs: [
                          ...p.logs.slice(-98),
                          `[${new Date().toLocaleTimeString()}] Live process running (PID: ${data.pid})`,
                          `[${new Date().toLocaleTimeString()}] Listening on port :${p.default_port}`,
                        ],
                      }
                    : p
                ),
              }));
              get().fetchProjectLogs(id);
            } else {
              get().appendLog(
                id,
                `[${new Date().toLocaleTimeString()}] Start failed: ${data.error || 'Unknown error'}. Run the app locally (npm run dev) to start servers.`
              );
            }
          } catch (err: any) {
            get().appendLog(
              id,
              `[${new Date().toLocaleTimeString()}] Error: ${err.message}`
            );
          }
        }
      },

      stopServer: async (id) => {
        const project = get().projects.find((p) => p.id === id);
        if (!project) return;

        const timestamp = new Date().toLocaleTimeString();

        if (typeof window !== 'undefined') {
          try {
            await fetch('/api/dev/stop', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: project.id,
              }),
            });
          } catch {
            // Ignore
          }
        }

        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id
              ? {
                  ...p,
                  serverState: 'stopped',
                  pid: null,
                  logs: [
                    ...p.logs.slice(-98),
                    `[${timestamp}] Process terminated.`,
                  ],
                }
              : p
          ),
        }));
      },

      restartServer: async (id) => {
        await get().stopServer(id);
        setTimeout(() => get().startServer(id), 1000);
      },

      appendLog: (id, logLine) =>
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, logs: [...p.logs.slice(-99), logLine] } : p
          ),
        })),

      saveProjectEnv: (id, encrypted) =>
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, encryptedEnv: encrypted } : p
          ),
        })),

      addProject: (newProj) =>
        set((state) => ({
          projects: [
            {
              ...newProj,
              id: `proj-${Date.now()}`,
              serverState: 'stopped',
              pid: null,
              logs: ['[Runner] Project registered.'],
            },
            ...state.projects,
          ],
        })),

      deleteProject: (id) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          activeLogProjectId: state.activeLogProjectId === id ? null : state.activeLogProjectId,
        }));
        void deleteFromCloud('projects', id);
        void deleteFromCloud('project_envs', getProjectEnvRowId(id));
      },
    }),
    {
      name: 'chemicvll-dev-storage',
      version: 3,
      migrate: (persistedState: any) => {
        if (!persistedState || !Array.isArray(persistedState.projects)) {
          return persistedState;
        }
        const existingIds = new Set(persistedState.projects.map((p: any) => p.id));
        const missingProjects = INITIAL_PROJECTS.filter((p) => !existingIds.has(p.id));
        return {
          ...persistedState,
          projects: [...persistedState.projects, ...missingProjects],
        };
      },
    }
  )
);
