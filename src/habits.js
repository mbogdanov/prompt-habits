import { posix, win32 } from 'node:path';
import { meaningOf } from './languages.js';

/** @typedef {import('./history.js').Entry} Entry */

const DAY = 24 * 60 * 60 * 1000;
const HALF_LIFE = 30 * DAY;
const SAME_SITTING = 30 * 60 * 1000;
export const DEFAULT_MIN_USES = 3;
export const formatUses = (count) => (count === 1 ? 'once' : `${count} times`);

// The parts of a prompt that change between uses. Order matters: a URL contains slashes and digits.
const VARIABLES = [
  ['url', /https?:\/\/[^\s"'<>)]+/gu],
  // Single quotes must start and end outside words: contractions and suffixes are not delimiters.
  ['text', /"[^"\n]+"|`[^`\n]+`|“[^”\n]+”|(?<![\p{L}\p{M}\p{N}_'])'(?:[^'\n]|(?<=[\p{L}\p{M}\p{N}])'(?=[\p{L}\p{M}\p{N}]))+'(?![\p{L}\p{M}\p{N}_'])/gu],
  // Match a drive or UNC path before the filename alone can become a placeholder.
  ['path', /(?<![\p{L}\p{N}_/\\])(?:[A-Za-z]:[\\/]|\\\\[\p{L}\p{N}_.-]+\\)[\p{L}\p{M}\p{N}_.@/\\-]+(?<![.@])/gu],
  // Needs a leading slash, two slashes or a file extension, so that "and/or" stays text.
  ['path', /(?<![\p{L}\p{N}/])(?:(?:~|\.{1,2})?\/(?:[\w.@-]+\/)*[\w.@-]*\w|(?:[\w.@-]+\/){2,}[\w.@-]*\w|(?:[\w.@-]+\/)?[\w-]+\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|rb|php|cs|cpp|c|h|css|html|json|ya?ml|toml|md|sql|sh|vue|txt|csv|ipynb|swift|dart)\b)/gu],
  // Dockerfile is conventionally named without an extension.
  ['path', /(?<![\p{L}\p{N}_/\-])(?:[\w.@-]+\/)?Dockerfile(?![\p{L}\p{N}_-]|\.[\p{L}\p{N}])/gu],
  // IPv4 addresses: four numbers 0-255. Versions such as 1.2.3 have three parts.
  ['ip', /(?<![\p{L}\p{N}])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\p{L}\p{N}])/gu],
  // Match whole versions before numbers, but leave four-part addresses alone.
  ['version', /(?<![\p{L}\p{N}]|\d\.)\d+\.\d+\.\d+(?![\p{L}\p{N}]|\.\d)/gu],
  ['date', /(?<![\p{L}\p{N}])\d{4}-\d{2}-\d{2}(?![\p{L}\p{N}])/gu],
  // A Git object name is 7–40 hex characters, with at least one digit.
  ['commit', /(?<![\p{L}\p{M}\p{N}_])(?=[a-fA-F0-9]{0,39}\d)[a-fA-F0-9]{7,40}(?![\p{L}\p{M}\p{N}_])/gu],
  ['number', /(?<![\p{L}\p{N}])\d+(?![\p{L}\p{N}])/gu],
];

// Words that don't change what is asked. English and Turkish.
const FILLER = new Set([
  'please', 'pls', 'hey', 'hi', 'ok', 'okay', 'now', 'just', 'can', 'could', 'you', 'the', 'a', 'an',
  'lütfen', 'şimdi', 'tamam', 'hadi', 'knk', 'kanka', 'bi', 'bir',
]);

// Double a literal brace, so it cannot be mistaken for an inferred argument.
function makeTemplate(text, escapeBraces) {
  let template = text.trim();
  if (escapeBraces) template = template.replace(/[{}]/g, (brace) => brace.repeat(2));
  for (const [name, pattern] of VARIABLES) {
    // Most prompts contain no candidate hash; avoid an additional replacement pass for them.
    if (name === 'commit' && !/[a-fA-F0-9]{7}/.test(template)) continue;
    // Skip literal braces and what an earlier pattern already replaced.
    template = template.replace(/\{\{\w+\}\}|\{\{|\}\}|\{\w+\}|[^{}]+|[{}]/g, (part) =>
      /^[{}]/.test(part) ? part : part.replace(pattern, `{${name}}`),
    );
  }
  const seen = {};
  return template.replace(/\{\{|\}\}|\{(url|text|path|ip|version|date|commit|number)\}/g, (whole, name) => {
    if (name === undefined) return whole;
    seen[name] = (seen[name] ?? 0) + 1;
    return seen[name] === 1 ? `{${name}}` : `{${name}${seen[name]}}`;
  });
}

/** Replaces the changing parts with {placeholders}: "review PR 12" → "review PR {number}" */
export function toTemplate(text) {
  return makeTemplate(text, true);
}

/** Names of the placeholders in a template. Ignore escaped literal braces. */
export function variablesOf(template) {
  return [...new Set([...template.matchAll(/\{\{|\}\}|\{([a-z]+\d*)\}/g)]
    .map((match) => match[1]).filter((name) => name !== undefined))];
}

/** Fills placeholders and restores literal braces; one without a value stays visible. */
export function fillTemplate(template, values = {}) {
  return template.replace(/\{\{|\}\}|\{([a-z]+\d*)\}/g, (whole, name) => {
    if (name === undefined) return whole[0];
    return Object.hasOwn(values, name) && values[name] !== undefined ? values[name] : whole;
  });
}

// Lowercasing Turkish capital İ adds a combining dot; fold it without changing dotless ı.
const foldCase = (text) => text.normalize('NFKC').toLowerCase().replace(/i\u0307/g, 'i');
const tokenize = (text) => text.match(/\{+\w+\}+|[\p{L}\p{M}\p{N}]+/gu) ?? [];
const wordsOf = (text) => tokenize(foldCase(text));

/** Two prompts with the same key are the same habit. Empty when the prompt is too short to be one. */
export function keyOf(text) {
  return keyForTemplate(toTemplate(text));
}

// Store operations also accept already-templated prompt text from the suggestion menu.
export function keyOfTemplate(text) {
  return keyForTemplate(makeTemplate(text, false));
}

function keyForTemplate(template) {
  const literal = literalKeyForTemplate(template);
  return literal && (meaningOf(foldCase(template), FILLER) ?? literal);
}

/** The key from the words as written, which doesn't match across languages. */
export function literalKeyOf(text) {
  return literalKeyForTemplate(makeTemplate(text, false));
}

function literalKeyForTemplate(template) {
  // The Turkish accusative ending depends on the number (12'yi, 15'i).
  // Ignore it only in the grouping key, keeping the displayed template intact.
  template = foldCase(template);
  const words = tokenize(template.replace(/(\{number\d*\})['’]y?[ıiuü](?![\p{L}\p{M}\p{N}_])/gu, '$1'));
  // One-word replies such as "yes" or "continue" aren't worth suggesting.
  if (words.length < 2) return '';
  return words
    .filter((word) => !FILLER.has(word))
    .map((word) => (word.length >= 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word))
    .join(' ');
}

/** All wordings of a habit, most used first. */
function describe(counts) {
  const wordings = [...counts].sort((a, b) => b[1] - a[1]).map(([wording]) => wording);
  return { text: wordings[0], wordings };
}
const increment = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/**
 * Finds the prompts a person keeps repeating.
 * @param {Entry[]} entries
 */
export function findHabits(entries, { minUses = DEFAULT_MIN_USES, now = Date.now() } = {}) {
  const groups = new Map();
  const lastIn = new Map();
  for (const entry of [...entries].sort((a, b) => a.time - b.time)) {
    const id = keyOf(entry.text);
    const place = entry.session ?? entry.project ?? '';
    const previous = lastIn.get(place);
    lastIn.set(place, { id, time: entry.time });
    if (!id) continue;

    let group = groups.get(id);
    if (!group) {
      group = { templates: new Map(), projects: new Map(), after: new Map(), uses: 0, lastUsed: 0, strength: 0 };
      groups.set(id, group);
    }
    group.uses += 1;
    group.lastUsed = entry.time;
    // A use counts half as much after a month.
    group.strength += 0.5 ** (Math.max(0, now - entry.time) / HALF_LIFE);
    increment(group.templates, toTemplate(entry.text));
    if (entry.project) increment(group.projects, entry.project);
    if (previous?.id && previous.id !== id && entry.time - previous.time <= SAME_SITTING) {
      increment(group.after, previous.id);
    }
  }

  return [...groups]
    .filter(([, group]) => group.uses >= minUses)
    .map(([id, { templates, ...group }]) => ({ id, ...describe(templates), ...group }))
    .sort((a, b) => b.strength - a.strength);
}

// Compare path components rather than prefixes. Histories may contain Windows
// paths even when they are read on another OS; do not consult the filesystem.
const pathStyle = (path) => /^(?:[a-z]:[\\/]|\\\\|\/\/[^/]+\/[^/]+)/i.test(path) ? win32 : posix;
function relatedProjects(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a === b) return true;
  const style = pathStyle(a);
  if (style !== pathStyle(b) || !style.isAbsolute(a) || !style.isAbsolute(b)) return false;
  const inside = (parent, child) => {
    const relative = style.relative(parent, child);
    return relative === '' || (!style.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${style.sep}`));
  };
  return inside(a, b) || inside(b, a);
}

/**
 * Picks the habits that fit the moment.
 * @param {ReturnType<typeof findHabits>} habits
 * @param {{ draft?: string, after?: string, project?: string, limit?: number, saved?: readonly string[] }} [context]
 */
export function suggest(habits, { draft = '', after = '', project, limit = 5, saved = [] } = {}) {
  const typed = wordsOf(draft).filter((word) => !FILLER.has(word));
  const previous = after ? keyOf(after) : '';
  const usesOf = new Map(habits.map((habit) => [habit.id, habit.uses]));
  const matchesDraft = (wording) => {
    const words = wordsOf(wording);
    return typed.every((part) => words.some((word) => word.startsWith(part)));
  };
  const savedTexts = [...new Set(saved)].filter((text) =>
    matchesDraft(text) && text !== after && (!previous || keyOfTemplate(text) !== previous),
  );
  const savedKeys = new Set(savedTexts.map(keyOfTemplate).filter(Boolean));

  const found = habits
    .filter((habit) => habit.id !== previous && !savedKeys.has(habit.id))
    .flatMap((habit) => {
      // Complete a draft in the wording, and so the language, that it was started in.
      const text = (habit.wordings ?? [habit.text]).find(matchesDraft);
      return text === undefined ? [] : [{ habit, text }];
    })
    .map(({ habit, text }) => {
      const followed = previous ? (habit.after.get(previous) ?? 0) : 0;
      const here = project
        ? [...habit.projects].reduce((total, [path, uses]) => total + (relatedProjects(project, path) ? uses : 0), 0)
        : 0;
      // One coincidence shouldn't outrank an established habit.
      const followRate = followed >= 2 ? Math.min(1, followed / (usesOf.get(previous) ?? followed)) : 0;
      return {
        text,
        uses: habit.uses,
        score: habit.strength * (1 + here / habit.uses) * (1 + 9 * followRate),
        reason: followRate
          ? `followed that prompt ${followed} times`
          : here
            ? `used ${formatUses(habit.uses)}, ${here} in this project`
            : `used ${formatUses(habit.uses)}`,
      };
    })
    .filter((entry) => !savedTexts.includes(entry.text))
    .sort((a, b) => b.score - a.score);

  // Explicitly saved prompts take precedence, but don't invent history uses for them.
  const savedScore = (found[0]?.score ?? 0) + 1;
  return [
    ...savedTexts.map((text) => ({ text, uses: 0, score: savedScore, reason: 'saved' })),
    ...found,
  ].slice(0, limit);
}
