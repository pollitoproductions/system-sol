// Discovery-log persistence: server first, browser storage as the
// safety net.
//
// This game ships in two builds from the same client: the Muse
// artifact, whose server actions keep the log in the artifact's
// database, and the static live site (GitHub Pages), where there is
// no server at all — the action call simply fails. The first time a
// server call fails, this module latches into local mode for the
// session and the log lives in localStorage instead, so a discovery
// still saves, still shows in the log, and is still there on the
// next visit — and no error banner ever interrupts the moment a
// player finds something. In the artifact the server answers and
// nothing changes: the database stays the source of truth.

import { api } from "./api";

export interface LogEntry {
  bodyId: string;
  method: "landed" | "orbit";
  discoveredAt: string;
}

const LOCAL_KEY = "systemSolLog_v1";

/** null = not probed yet, true = server answers, false = local mode. */
let serverOk: boolean | null = null;

function readLocal(): LogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is LogEntry =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as LogEntry).bodyId === "string" &&
        ((e as LogEntry).method === "landed" || (e as LogEntry).method === "orbit") &&
        typeof (e as LogEntry).discoveredAt === "string",
    );
  } catch {
    return [];
  }
}

function writeLocal(entries: LogEntry[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(entries));
  } catch {
    // Storage unavailable (private mode, quota): the log just won't
    // persist — the game itself never breaks over a save.
  }
}

export async function loadLog(): Promise<{ discoveries: LogEntry[] }> {
  if (serverOk !== false) {
    try {
      const res = await api.getLog({});
      serverOk = true;
      return res;
    } catch {
      serverOk = false;
    }
  }
  return { discoveries: readLocal() };
}

export async function saveDiscovery(args: {
  bodyId: string;
  method: "landed" | "orbit";
}): Promise<void> {
  if (serverOk !== false) {
    try {
      await api.logDiscovery(args);
      serverOk = true;
      return;
    } catch {
      serverOk = false;
    }
  }
  const entries = readLocal();
  if (!entries.some((e) => e.bodyId === args.bodyId)) {
    entries.push({
      bodyId: args.bodyId,
      method: args.method,
      discoveredAt: new Date().toISOString(),
    });
    writeLocal(entries);
  }
}

export async function clearLog(): Promise<void> {
  if (serverOk !== false) {
    try {
      await api.resetLog({});
      serverOk = true;
      return;
    } catch {
      serverOk = false;
    }
  }
  writeLocal([]);
}
