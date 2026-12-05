const PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const SHELL_META_RE = /[;&|`$><\r\n]/;

const ALLOWED_DEV_BINARIES = new Set([
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'npx',
  'node',
  'tsx',
  'php',
  'python',
  'python3',
  'uvicorn',
  'gunicorn',
  'cargo',
  'go',
  'ruby',
  'rails',
  'vite',
  'next',
  'docker',
  'supabase',
]);

export function isValidProjectId(projectId: unknown): projectId is string {
  return typeof projectId === 'string' && PROJECT_ID_RE.test(projectId.trim());
}

export function validateDevCommand(
  command: unknown
): { ok: true; command: string } | { ok: false; error: string } {
  if (typeof command !== 'string') {
    return { ok: false, error: 'Command must be a string' };
  }
  const clean = command.trim();
  if (!clean || clean.length > 200) {
    return { ok: false, error: 'Invalid command length' };
  }
  if (SHELL_META_RE.test(clean)) {
    return { ok: false, error: 'Command contains disallowed shell operators' };
  }

  const firstToken = clean.split(/\s+/)[0].toLowerCase();
  const binaryName = firstToken.split(/[\\/]/).pop() || '';
  if (!ALLOWED_DEV_BINARIES.has(binaryName)) {
    return { ok: false, error: 'Command binary is not in the allowed dev runner list' };
  }

  return { ok: true, command: clean };
}
