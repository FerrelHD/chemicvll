/**
 * Local Daemon Bridge with Supabase Realtime Relay
 * Personal OS (chemicvll) - Remote Process Controller
 * Ponytail style: zero unnecessary dependencies, uses native Node.js + @supabase/supabase-js
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, exec } = require('node:child_process');
const { createClient } = require('@supabase/supabase-js');

// 1. Load .env.local if present
function loadEnv() {
  const candidates = [
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(__dirname, '..', '.env.local'),
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const idx = trimmed.indexOf('=');
          const k = trimmed.slice(0, idx).trim();
          const v = trimmed.slice(idx + 1).trim();
          if (!process.env[k]) {
            process.env[k] = v;
          }
        }
      }
      break;
    }
  }
}
loadEnv();

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL;

const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('[Daemon Error] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY / PUBLISHABLE_KEY.');
  console.error('Please configure .env.local with your Supabase project credentials.');
  process.exit(1);
}

// The daemon:control channel is private (owner-only via realtime.messages RLS), so the
// daemon signs in as the same owner account the web app uses.
const OWNER_EMAIL = (process.env.SUPABASE_OWNER_EMAIL || '').trim();
const OWNER_PASSWORD = process.env.SUPABASE_OWNER_PASSWORD || '';
if (!OWNER_EMAIL || !OWNER_PASSWORD) {
  console.error('[Daemon Error] Missing SUPABASE_OWNER_EMAIL / SUPABASE_OWNER_PASSWORD in .env.local.');
  console.error('The relay channel is owner-only; add the same owner credentials the web app uses.');
  process.exit(1);
}

const PORT = process.env.DAEMON_PORT || 9999;
const DAEMON_SECRET = (process.env.LOCAL_DAEMON_SECRET || '').trim();
const PLACEHOLDER_SECRETS = new Set(['', 'local-secret', 'change-this-to-a-secure-random-token']);
const HAS_VALID_SECRET = DAEMON_SECRET.length >= 12 && !PLACEHOLDER_SECRETS.has(DAEMON_SECRET);
const PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const SHELL_META_RE = /[;&|`$><\r\n]/;
const ALLOWED_DEV_BINARIES = new Set([
  'npm', 'pnpm', 'yarn', 'bun', 'npx', 'node', 'tsx', 'php',
  'python', 'python3', 'uvicorn', 'gunicorn', 'cargo', 'go',
  'ruby', 'rails', 'vite', 'next', 'docker', 'supabase',
]);

if (!HAS_VALID_SECRET) {
  console.warn('[Daemon Security] LOCAL_DAEMON_SECRET missing or insecure placeholder. Remote commands will be rejected until a >=12-char secret is configured in .env.local.');
}

function validateCommand(command) {
  if (typeof command !== 'string') return null;
  const clean = command.trim();
  if (!clean || clean.length > 200 || SHELL_META_RE.test(clean)) return null;
  const binary = (clean.split(/\s+/)[0] || '').toLowerCase().split(/[\\/]/).pop() || '';
  return ALLOWED_DEV_BINARIES.has(binary) ? clean : null;
}

function verifyRelayCommand(action, payload) {
  if (!HAS_VALID_SECRET) return false;
  if (!payload || !PROJECT_ID_RE.test(String(payload.projectId || ''))) return false;
  const ts = Number(payload.ts);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 60_000) return false;
  const sig = typeof payload.sig === 'string' ? payload.sig : '';
  if (!/^[a-f0-9]{64}$/i.test(sig)) return false;

  const command = action === 'start_process' ? String(payload.command || '').trim() : '';
  const cwd = typeof payload.cwd === 'string' ? payload.cwd.trim() : '';
  const signingStr = `${action}:${payload.projectId.trim()}:${command}:${cwd}:${ts}`;
  const expected = crypto.createHmac('sha256', DAEMON_SECRET).update(signingStr).digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(sig.toLowerCase()),
    Buffer.from(expected.toLowerCase())
  );
}

// In-memory process registry: projectId -> { child, pid, command, cwd, logs: [] }
const runningProcesses = new Map();

function log(msg) {
  const ts = new Date().toLocaleTimeString();
  console.log(`[Daemon ${ts}] ${msg}`);
}

// 2. Initialize Supabase Realtime Bridge
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

const channel = supabase.channel('daemon:control', { config: { private: true } });

function sendBroadcast(event, payload) {
  channel.send({
    type: 'broadcast',
    event,
    payload,
  }).catch(() => {
    // Silent fail on network blip
  });
}

// 3. Process Execution Helpers
function startProcess(projectId, command, cwd) {
  if (runningProcesses.has(projectId)) {
    const existing = runningProcesses.get(projectId);
    log(`Project ${projectId} is already running (PID: ${existing.pid})`);
    sendBroadcast('process_started', { projectId, pid: existing.pid });
    return existing.pid;
  }

  const isWin = process.platform === 'win32';
  const shell = isWin ? 'cmd.exe' : '/bin/sh';
  const shellFlag = isWin ? '/c' : '-c';
  const safeCommand = validateCommand(command);
  if (!safeCommand) {
    log(`Rejected invalid command for ${projectId}`);
    sendBroadcast('process_exited', { projectId, error: 'Invalid or disallowed dev command' });
    return null;
  }

  const resolvedCwd = cwd || path.resolve(__dirname, '..');
  if (!fs.existsSync(resolvedCwd) || !fs.statSync(resolvedCwd).isDirectory()) {
    log(`Rejected missing cwd for ${projectId}: ${resolvedCwd}`);
    sendBroadcast('process_exited', { projectId, error: 'Working directory does not exist' });
    return null;
  }

  log(`Launching: "${safeCommand}" in ${resolvedCwd}`);

  try {
    const child = spawn(shell, [shellFlag, safeCommand], {
      cwd: resolvedCwd,
      env: { ...process.env },
      detached: !isWin,
    });

    if (!child.pid) {
      log(`Failed to spawn process for ${projectId}`);
      return null;
    }

    const logs = [];
    const broadcastLog = (chunk) => {
      const text = chunk.toString().trimEnd();
      for (const line of text.split('\n')) {
        const clean = line.replace(/[\r]/g, '');
        if (clean.trim()) {
          logs.push(clean);
          if (logs.length > 200) logs.shift();
          sendBroadcast('log', { projectId, line: clean });
        }
      }
    };

    child.stdout?.on('data', broadcastLog);
    child.stderr?.on('data', broadcastLog);

    child.on('close', (code) => {
      log(`Project ${projectId} exited (code ${code})`);
      runningProcesses.delete(projectId);
      sendBroadcast('process_exited', { projectId, code });
    });

    child.on('error', (err) => {
      log(`Project ${projectId} error: ${err.message}`);
      runningProcesses.delete(projectId);
      sendBroadcast('process_exited', { projectId, error: err.message });
    });

    runningProcesses.set(projectId, {
      child,
      pid: child.pid,
      command,
      cwd: resolvedCwd,
      logs,
    });

    log(`Process started successfully. PID: ${child.pid}`);
    sendBroadcast('process_started', { projectId, pid: child.pid });
    return child.pid;
  } catch (err) {
    log(`Error spawning ${projectId}: ${err.message}`);
    sendBroadcast('process_exited', { projectId, error: err.message });
    return null;
  }
}

function stopProcess(projectId) {
  const rec = runningProcesses.get(projectId);
  if (!rec) {
    sendBroadcast('process_stopped', { projectId });
    return;
  }

  const { pid } = rec;
  log(`Stopping project ${projectId} (PID: ${pid})...`);

  if (process.platform === 'win32') {
    exec(`taskkill /pid ${pid} /T /F`, () => {
      runningProcesses.delete(projectId);
      log(`Project ${projectId} stopped.`);
      sendBroadcast('process_stopped', { projectId });
    });
  } else {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      process.kill(pid, 'SIGKILL');
    }
    runningProcesses.delete(projectId);
    log(`Project ${projectId} stopped.`);
    sendBroadcast('process_stopped', { projectId });
  }
}

// 4. Register Supabase Realtime Handlers
channel
  .on('broadcast', { event: 'start_process' }, ({ payload }) => {
    if (!verifyRelayCommand('start_process', payload)) {
      log('[Security] Rejected unauthorized or expired start_process command.');
      return;
    }
    if (!payload?.projectId || !payload?.command) return;
    log(`[Remote Command] Authenticated start request for "${payload.projectId}"`);
    startProcess(payload.projectId.trim(), payload.command.trim(), payload.cwd);
  })
  .on('broadcast', { event: 'stop_process' }, ({ payload }) => {
    if (!verifyRelayCommand('stop_process', payload)) {
      log('[Security] Rejected unauthorized or expired stop_process command.');
      return;
    }
    if (!payload?.projectId) return;
    log(`[Remote Command] Authenticated stop request for "${payload.projectId}"`);
    stopProcess(payload.projectId.trim());
  })
  .on('broadcast', { event: 'request_status' }, () => {
    emitHeartbeat();
  });

supabase.auth
  .signInWithPassword({ email: OWNER_EMAIL, password: OWNER_PASSWORD })
  .then(({ error }) => {
    if (error) {
      console.error(`[Daemon Error] Supabase owner sign-in failed: ${error.message}`);
      process.exit(1);
    }
    channel.subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        log(`Connected to Supabase Realtime Relay! Listening for commands from Vercel/Web.`);
        emitHeartbeat();
      } else if (status === 'CHANNEL_ERROR') {
        log(`[Relay] Channel error (is the realtime.messages owner policy applied?): ${err?.message || ''}`);
      }
    });
  });

// 5. Periodic Heartbeat & Metrics Telemetry
function emitHeartbeat() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;

  const runningList = Array.from(runningProcesses.entries()).map(([id, r]) => ({
    projectId: id,
    pid: r.pid,
    command: r.command,
  }));

  const platformLabel =
    process.platform === 'darwin'
      ? 'macOS'
      : process.platform === 'win32'
      ? 'Windows PC'
      : 'Linux';

  sendBroadcast('heartbeat', {
    machine: `${platformLabel} (${os.hostname()})`,
    platform: process.platform,
    totalGB: Number((totalBytes / 1024 ** 3).toFixed(1)),
    usedGB: Number((usedBytes / 1024 ** 3).toFixed(1)),
    freeGB: Number((freeBytes / 1024 ** 3).toFixed(1)),
    usedPercent: Math.round((usedBytes / totalBytes) * 100),
    running: runningList,
    timestamp: Date.now(),
  });
}

// Heartbeat every 3 seconds
setInterval(emitHeartbeat, 3000);

// 6. Fallback Local HTTP Server (for local-only pings)
const ALLOWED_ORIGINS = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '')] : []),
]);

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        machine: os.hostname(),
        runningCount: runningProcesses.size,
      })
    );
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, '127.0.0.1', () => {
  log(`Local HTTP fallback ready on http://127.0.0.1:${PORT}`);
  log(`Supabase Relay active: ${SUPABASE_URL}`);
  log(`Personal OS Daemon Bridge is ready.`);
});
