// Discovery-log persistence: server first, browser storage as the
// safety net.
//
// This game ships in two builds from the same client: the Muse
// artifact, whose server actions keep the log in the artifact's
// database, and the static live site (GitHub Pages) / offline app,
// where there may be no server at all — the action call simply
// fails. The log then lives in localStorage, so a discovery still
// saves, still shows in the log, and is still there on the next
// visit — and no error banner ever interrupts the moment a player
// finds something.
//
// Sync rules (offline-app readiness):
//  - Every server probe has a timeout, so a hung connection can
//    never stall the log (or the game waiting on it).
//  - Entries saved while offline are kept as PENDING and uploaded
//    on the next successful server contact; they are never lost.
//  - Clearing the log clears the local mirror and pending set at
//    once and leaves a tombstone if the server could not be told,
//    so cleared entries never resurrect on reconnect. Entries
//    earned after an offline clear are pending and survive it.
//  - A body first scanned from orbit and later landed on upgrades
//    from "orbit" to "landed" in both stores.
//  - A failed probe is retried after a minute rather than latching
//    into local mode for the whole session: a phone that was
//    offline at launch syncs when the network returns, while the
//    static site (no server ever) is not hammered every save.

import { api } from "./api";

export interface LogEntry {
  bodyId: string;
  method: "landed" | "orbit";
  discoveredAt: string;
}

const LOCAL_KEY = "systemSolLog_v1"; // mirror of the known log
const PENDING_KEY = "systemSolLogPending_v1"; // saved offline, not yet uploaded
const CLEARED_KEY = "systemSolLogCleared_v1"; // offline clear not yet told to server
const PROBE_TIMEOUT_MS = 4000;
const RETRY_AFTER_MS = 60000;

/** When the server may be probed again (0 = probe now). */
let serverRetryAt = 0;

function readList(key: string): LogEntry[] {
  try {
    const raw = localStorage.getItem(key);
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

function writeList(key: string, entries: LogEntry[]) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Storage unavailable (private mode, quota): the log just won't
    // persist — the game itself never breaks over a save.
  }
}

function readCleared(): boolean {
  try {
    return localStorage.getItem(CLEARED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCleared(on: boolean) {
  try {
    if (on) localStorage.setItem(CLEARED_KEY, "1");
    else localStorage.removeItem(CLEARED_KEY);
  } catch {
    // storage unavailable
  }
}

/** Merge entry lists, "landed" always winning over "orbit" for the
 *  same body (scan-then-land upgrades the badge). */
function merge(...lists: LogEntry[][]): LogEntry[] {
  const byId = new Map<string, LogEntry>();
  for (const list of lists) {
    for (const entry of list) {
      const prev = byId.get(entry.bodyId);
      if (!prev || (prev.method === "orbit" && entry.method === "landed")) {
        byId.set(entry.bodyId, entry);
      }
    }
  }
  return [...byId.values()];
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("log probe timed out")), PROBE_TIMEOUT_MS),
    ),
  ]);
}

function serverDue(): boolean {
  return Date.now() >= serverRetryAt;
}

function noteServerOk() {
  serverRetryAt = 0;
}

function noteServerFail() {
  serverRetryAt = Date.now() + RETRY_AFTER_MS;
}

/** Upload pending offline entries; returns true when all landed. */
async function flushPending(): Promise<boolean> {
  const pending = readList(PENDING_KEY);
  if (pending.length === 0) return true;
  try {
    for (const entry of pending) {
      await withTimeout(
        api.logDiscovery({ bodyId: entry.bodyId, method: entry.method }),
      );
    }
    writeList(PENDING_KEY, []);
    return true;
  } catch {
    return false;
  }
}

export async function loadLog(): Promise<{ discoveries: LogEntry[] }> {
  if (serverDue()) {
    try {
      // An offline clear is told to the server before anything is
      // read back, so cleared entries cannot resurrect; pending
      // entries earned after the clear upload right after.
      if (readCleared()) {
        await withTimeout(api.resetLog({}));
        writeCleared(false);
      }
      await flushPending();
      const res = await withTimeout(api.getLog({}));
      noteServerOk();
      const merged = merge(res.discoveries, readList(PENDING_KEY));
      writeList(LOCAL_KEY, merged);
      return { discoveries: merged };
    } catch {
      noteServerFail();
    }
  }
  // Offline / static site: mirror plus anything pending, minus a
  // clear that has not reached the server yet (the mirror was
  // already emptied when the clear happened).
  return { discoveries: merge(readList(LOCAL_KEY), readList(PENDING_KEY)) };
}

export async function saveDiscovery(args: {
  bodyId: string;
  method: "landed" | "orbit";
}): Promise<void> {
  const entry: LogEntry = { ...args, discoveredAt: new Date().toISOString() };
  if (serverDue()) {
    try {
      if (readCleared()) {
        await withTimeout(api.resetLog({}));
        writeCleared(false);
      }
      await withTimeout(api.logDiscovery(args));
      noteServerOk();
      await flushPending();
      writeList(LOCAL_KEY, merge(readList(LOCAL_KEY), [entry]));
      return;
    } catch {
      noteServerFail();
    }
  }
  // Offline: keep it pending for upload and in the mirror for show.
  writeList(PENDING_KEY, merge(readList(PENDING_KEY), [entry]));
  writeList(LOCAL_KEY, merge(readList(LOCAL_KEY), [entry]));
}

export async function clearLog(): Promise<void> {
  writeList(LOCAL_KEY, []);
  writeList(PENDING_KEY, []);
  writeCleared(true);
  if (serverDue()) {
    try {
      await withTimeout(api.resetLog({}));
      writeCleared(false);
      noteServerOk();
      return;
    } catch {
      noteServerFail();
    }
  }
}
