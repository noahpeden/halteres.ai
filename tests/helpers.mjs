import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

// Runs a real module from app/ with every import replaced, so tests stay offline.
export async function loadModule(path, imports = {}, logs = []) {
  const capture = (...args) => logs.push(args.map(String).join(' '));
  const context = createContext({
    URL,
    Response,
    process: { env: {} },
    console: { log: capture, error: capture, warn: capture },
  });
  const source = readFileSync(new URL(`../app/${path}`, import.meta.url), 'utf8');
  const module = new SourceTextModule(source, { context });
  await module.link((name) => {
    const exports = imports[name];
    assert.ok(exports, `Unexpected import: ${name}`);
    return new SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
      },
      { context }
    );
  });
  await module.evaluate();
  return module.namespace;
}
