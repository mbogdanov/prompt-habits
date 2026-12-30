import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { DEFAULT_MIN_USES, fillTemplate, findHabits, formatUses, keyOf, keyOfTemplate, suggest, variablesOf } from './habits.js';
import { createHistoryLoader } from './history.js';
import { toName } from './names.js';
import { openStore } from './store.js';

const MAX_COMMANDS = 20;

const reply = (text) => ({ content: [{ type: 'text', text }] });

/** Builds the MCP server. Checks for history changes on every suggestion, so new prompts count right away. */
export async function createServer({
  home, storePath, project = process.cwd(), version = '0.0.0', minUses = DEFAULT_MIN_USES,
} = {}) {
  const store = await openStore(storePath);
  const loadHistory = createHistoryLoader({ home });
  const habits = async () =>
    findHabits(await loadHistory(), { minUses }).filter((habit) => !store.isHidden(habit.text));

  const server = new McpServer(
    { name: 'prompt-habits', version },
    {
      instructions:
        'Knows which prompts this person repeats. Call suggest_prompts when they ask what to ask or do next, ' +
        'want their usual prompt, or want prompt ideas. Show the suggestions and let them choose; never run one unasked.',
    },
  );

  const commands = new Map();
  const commandText = new Map();
  const taken = new Set();
  const addCommand = (name, text, description) => {
    commands.get(name)?.remove();
    commandText.set(name, text);
    const variables = variablesOf(text);
    const message = (values) => ({
      messages: [{ role: 'user', content: { type: 'text', text: fillTemplate(text, values) } }],
    });
    const config = { title: text.slice(0, 60), description };
    commands.set(
      name,
      variables.length
        ? server.registerPrompt(
            name,
            { ...config, argsSchema: z.object(Object.fromEntries(variables.map((v) => [v, z.string()]))) },
            (values) => message(values),
          )
        : server.registerPrompt(name, config, () => message()),
    );
  };

  for (const { name, text } of store.saved) {
    taken.add(name);
    addCommand(name, text, `Saved: ${text}`);
  }
  const initial = (await habits()).slice(0, MAX_COMMANDS);
  const bases = new Map();
  for (const { text } of initial) {
    const base = toName(text, new Set());
    bases.set(base, (bases.get(base) ?? 0) + 1);
  }
  for (const { id, text, uses } of initial) {
    // Two habits with the same base name both get a stable ending from their id.
    const base = toName(text, new Set());
    if (bases.get(base) > 1 || taken.has(base)) taken.add(base);
    addCommand(toName(text, taken, id), text, `Used ${formatUses(uses)}: ${text}`);
  }

  server.registerTool(
    'suggest_prompts',
    {
      title: 'Suggest prompts',
      description:
        "Suggests prompts this person uses often, best first. Based on their own prompt history on this computer.",
      inputSchema: z.object({
        draft: z.string().optional().describe('What they have typed so far, to complete it'),
        after: z.string().optional().describe('Their previous prompt, to find what they usually ask next'),
        limit: z.number().int().min(1).max(20).default(5),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ draft, after, limit }) => {
      const saved = store.saved.filter(({ text }) => !store.isHidden(text)).map(({ text }) => text);
      const found = suggest(await habits(), { draft, after, project, limit, saved });
      if (!found.length) {
        return reply(`No repeated prompts found yet. A prompt counts after being used ${formatUses(minUses)}.`);
      }
      return reply(found.map(({ text, reason }, index) => `${index + 1}. ${text} (${reason})`).join('\n'));
    },
  );

  server.registerTool(
    'save_prompt',
    {
      title: 'Save prompt',
      description: 'Saves a prompt as a command. Only when the person asks. {placeholders} become arguments. Use double braces for literal braces.',
      inputSchema: z.object({
        text: z.string().trim().min(1),
        name: z.string().optional().describe('Short command name. Made from the text by default'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ text, name }) => {
      const command = toName(name ?? text);
      // The name may belong to a saved prompt or to a command made from history.
      const previous =
        (await store.save(command, text)) ?? (commands.has(command) ? commandText.get(command) : undefined);
      taken.add(command);
      addCommand(command, text, `Saved: ${text}`);
      const replaced = previous === undefined || previous === text ? '' : ` It replaced: ${previous}`;
      return reply(`Saved as "${command}".${replaced}`);
    },
  );

  server.registerTool(
    'hide_prompt',
    {
      title: 'Hide prompt',
      description: 'Stops suggesting a prompt, and forgets it if it was saved. Only when the person asks.',
      inputSchema: z.object({ text: z.string().min(1).describe('The prompt as suggested, or a saved command name') }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ text }) => {
      const visible = await habits();
      const id = keyOfTemplate(text);
      const saved = store.saved.some((prompt) => prompt.name === text || prompt.text === text);
      const match = visible.find((habit) => habit.id === id) ?? visible.find((habit) => habit.id === keyOf(text));
      if (!saved && !match) return reply('No matching prompt found.');

      await store.hide(saved ? text : match.text);
      const remaining = new Set(store.saved.map((prompt) => prompt.text));
      for (const habit of visible) {
        if (!store.isHidden(habit.text)) remaining.add(habit.text);
      }
      for (const [name, command] of commands) {
        if (name === text || !remaining.has(commandText.get(name))) {
          command.remove();
          commands.delete(name);
        }
      }
      return reply('Hidden.');
    },
  );

  return server;
}
