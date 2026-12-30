import { open, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * @typedef {object} Entry
 * @property {string} text
 * @property {number} time Milliseconds since the epoch
 * @property {string} [project]
 * @property {string} [session]
 */

const SOURCES = [
  {
    env: 'CLAUDE_CONFIG_DIR',
    directory: '.claude',
    read: (line) => ({ text: line.display, time: line.timestamp, project: line.project, session: line.sessionId }),
  },
  {
    env: 'CODEX_HOME',
    directory: '.codex',
    read: (line) => ({ text: line.text, time: line.ts * 1000, session: line.session_id }),
  },
];

// Common shapes of credentials. A prompt containing one is never read into memory for suggestions.
const SECRET = new RegExp(
  [
    /\b(?:sk|pk|rk)[-_][\w-]{16,}/,
    /\bgh[pousr]_\w{20,}|\bgithub_pat_\w{20,}|\bglpat-[\w-]{16,}/,
    /\bhf_\w{20,}|\bnpm_\w{20,}/,
    /\bxox[abprs]-[\w-]{10,}/,
    /\bAKIA[A-Z0-9]{16}\b|\bAIza[\w-]{30,}/,
    /\beyJ[\w-]{10,}\.[\w-]{10,}/,
    /-----BEGIN [A-Z ]*PRIVATE KEY/,
    // postgres://user:pass@host
    /\b[a-z][a-z\d+.-]*:\/\/[^\s/:@]*:[^\s/@]+@/,
    // The digit keeps "bearer authentication-middleware" out.
    /\bbearer\s+(?=\S*\d)[\w.~+/=-]{16,}/,
    /\b[\w-]*(?:password|passwd|secret|token|api[_ -]?key|şifre|parola)[\w-]*\s*[:=]\s*\S+/
  ]
    .map((pattern) => pattern.source)
    .join('|'),
  'i',
);

// What Claude Code leaves in place of pasted content: [Pasted text #1 +20 lines], [Image #2]
const ATTACHMENT = /\[(?:Pasted text|Image|\.\.\.Truncated text) #\d+[^\]]*\]/g;

/** Turns history lines into entries, skipping commands, secrets and lines it can't read. */
export function parseHistory(content, read) {
  const entries = [];
  for (const line of content.split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = read(JSON.parse(line));
    } catch {
      continue;
    }
    if (typeof entry.text !== 'string' || !Number.isFinite(entry.time)) continue;
    const text = entry.text.replace(ATTACHMENT, ' ').trim();
    // Slash commands and ! shell commands are already one keystroke away.
    if (!text || /^[/!]/.test(text) || SECRET.test(text)) continue;
    entries.push({ ...entry, text });
  }
  return entries;
}

// Include the file's identity and change time so a replacement with the same
// size and modification time isn't mistaken for the previous file.
const stamp = ({ dev, ino, size, mtimeMs, ctimeMs }) => [dev, ino, size, mtimeMs, ctimeMs].join(':');

async function readCached(file, read, cache) {
  // Open even on a cache hit: a file that is no longer readable must be skipped.
  const handle = await open(file, 'r');
  try {
    const before = stamp(await handle.stat());
    const previous = cache.get(read);
    if (previous?.file === file && previous.stamp === before) return previous.entries;
    cache.delete(read);
    const entries = parseHistory(await handle.readFile('utf8'), read);
    // Don't cache a read from a history being written at the same time.
    if (stamp(await handle.stat()) === before) cache.set(read, { file, stamp: before, entries });
    return entries;
  } finally {
    await handle.close();
  }
}

/** One cache per running server, containing only parsed and filtered entries. */
export function createHistoryLoader(options) {
  const cache = new Map();
  return () => readHistories(options, cache);
}

/** Reads every history file that exists on this computer. One that can't be read is skipped with a warning. */
export function loadHistory(options) {
  return readHistories(options);
}

async function readHistories({ home } = {}, cache) {
  // An explicit home keeps callers isolated from the machine's configured directories.
  const base = home ?? homedir();
  const lists = await Promise.all(
    SOURCES.map(async ({ env, directory, read }) => {
      const configured = home === undefined ? process.env[env] : undefined;
      const file = join(configured || join(base, directory), 'history.jsonl');
      try {
        return cache ? await readCached(file, read, cache) : parseHistory(await readFile(file, 'utf8'), read);
      } catch (error) {
        cache?.delete(read);
        // On stderr, because stdout carries the MCP messages.
        if (error.code !== 'ENOENT') console.error(`prompt-habits: skipped ${file} (${error.message})`);
        return [];
      }
    }),
  );
  return lists.flat();
}
