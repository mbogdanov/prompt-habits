/** Makes a short command name: "Testleri çalıştır ve düzelt" → "testleri-calistir-ve-duzelt" */
export function toName(text, taken = new Set(), id) {
  // Keep the existing Latin spellings. In other scripts marks can be part of a word.
  const words = text
    .replace(/[ıİ]/g, 'i')
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu);
  const slug = words?.slice(0, 5).join('-') ?? 'prompt';
  const base = [...slug].slice(0, 48).join('');
  let name = base;
  if (taken.has(name) && id !== undefined) {
    // The ending comes from the habit, not its place in the list, so it stays the same when the order changes.
    const ending = idEnding(id);
    name = `${base}-${ending}`;
    for (let n = 2; taken.has(name); n += 1) name = `${base}-${ending}-${n}`;
  } else {
    for (let n = 2; taken.has(name); n += 1) name = `${base}-${n}`;
  }
  taken.add(name);
  return name;
}

function idEnding(id) {
  let hash = 2166136261;
  for (const char of String(id)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  return hash.toString(36);
}
