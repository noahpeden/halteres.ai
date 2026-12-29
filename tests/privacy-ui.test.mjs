import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const tick = () => new Promise(setImmediate);
const jsx = (type, props, key) => ({ type, props, key });
const own = { notes: 'SYNTH_SAVED', rating: 'thumbs_up' };
const stats = { thumbs_up: 1, thumbs_down: 0, total: 1 };
const fail = () => Response.json({ error: 'Unavailable' }, { status: 500 });

// Exercise handlers and effects without a browser or a live API.
function harness(path) {
  let index, deps, cleanup, pending;
  const state = [];
  const requests = [];
  const react = {
    useState(initial) {
      const slot = index++;
      if (!(slot in state)) state[slot] = initial;
      return [
        state[slot],
        (value) => {
          state[slot] = typeof value === 'function' ? value(state[slot]) : value;
        },
      ];
    },
    useEffect(effect, next) {
      if (deps?.every((value, i) => value === next[i])) return;
      cleanup?.();
      deps = next;
      pending = effect;
    },
  };
  const source = readFileSync(new URL(`../app/components/${path}.jsx`, import.meta.url), 'utf8');
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: 'component.jsx',
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  assert.equal(diagnostics.length, 0);
  const exports = {};
  runInNewContext(outputText, {
    exports,
    fetch: (url, options) => new Promise((resolve) => requests.push({ url, options, resolve })),
    require(name) {
      if (name === 'react') return react;
      assert.equal(name, 'react/jsx-runtime');
      return { jsx, jsxs: jsx };
    },
  });
  return {
    requests,
    component: exports.default,
    render(component, props) {
      index = 0;
      const nodes = [];
      function visit(node) {
        if (Array.isArray(node)) return node.forEach(visit);
        if (!node?.props) return;
        nodes.push(node);
        visit(node.props.children);
      }
      visit(component(props));
      if (pending) cleanup = pending();
      pending = null;
      return nodes;
    },
  };
}

test('web reload distinguishes failure from null, protects notes, and handles partial save', async () => {
  const { render, component, requests } = harness('feedback/TemplateFeedbackButton');
  const button = component({ workoutId: 'A' });
  assert.notEqual(button.key, component({ workoutId: 'B' }).key);
  const view = () => render(button.type, button.props);
  const rating = () => view().find((n) => n.props.title?.startsWith('Rate negatively')).props;
  const notes = () => view().find((n) => n.type === 'textarea').props;
  const reload = () =>
    view()
      .find((n) => n.props.children === 'Reload')
      .props.onClick();
  assert.equal(rating().disabled, true);
  requests.shift().resolve(fail());
  await tick();
  assert.equal(rating().disabled, true);
  reload();
  view();
  requests.shift().resolve(Response.json({ userFeedback: own, stats }));
  await tick();
  assert.equal(notes().value, own.notes);
  notes().onChange({ target: { value: 'SYNTH_DRAFT' } });
  const save = rating().onClick();
  const request = requests.shift();
  assert.equal(JSON.parse(request.options.body).notes, own.notes);
  request.resolve(Response.json({ success: true, feedback: own, stats: { total: null } }));
  await save;
  assert.ok(
    view().some((n) => n.props.role === 'alert' && String(n.props.children).includes('saved'))
  );
  reload();
  view();
  requests.shift().resolve(Response.json({ userFeedback: null, stats }));
  await tick();
  assert.equal(notes().value, '');
  assert.equal(rating().disabled, false);
  assert.equal(requests.length, 0);
});

test('web search shows only the error on failure and permits a genuine empty retry', async () => {
  const { render, component, requests } = harness('AIProgramWriter/ReferenceWorkoutSearchModal');
  const view = () => render(component, { isOpen: true, initialSearchText: 'synthetic' });
  const empty = () => view().some((n) => String(n.props.children).startsWith('No workouts found'));
  view();
  requests.shift().resolve(fail());
  await tick();
  assert.ok(view().some((n) => n.props.children === 'Failed to search workouts'));
  assert.equal(empty(), false);
  const retry = view()
    .find((n) => n.props.children === 'Search')
    .props.onClick();
  requests.shift().resolve(Response.json({ workouts: [] }));
  await retry;
  assert.equal(empty(), true);
});

test('web note editor stays open on failed save and permits retry', async () => {
  const { render, component, requests } = harness('feedback/TemplateFeedbackButton');
  const button = component({ workoutId: 'A' });
  const view = () => render(button.type, button.props);
  const field = () => view().find((n) => n.type === 'textarea').props;
  const submit = () =>
    view()
      .find((n) => n.props.children === 'Submit')
      .props.onClick();
  const dialog = () => view().find((n) => n.type === 'dialog').props.className;
  view();
  requests.shift().resolve(Response.json({ userFeedback: own, stats }));
  await tick();
  await view()
    .find((n) => n.props.title?.startsWith('Rate positively'))
    .props.onClick();
  field().onChange({ target: { value: 'SYNTH_EDIT' } });
  submit();
  requests.shift().resolve(fail());
  await tick();
  assert.match(dialog(), /modal-open/);
  assert.equal(field().value, 'SYNTH_EDIT');
  submit();
  const retry = requests.shift();
  assert.equal(JSON.parse(retry.options.body).notes, 'SYNTH_EDIT');
  retry.resolve(Response.json({ success: true, feedback: { ...own, notes: 'SYNTH_EDIT' }, stats }));
  await tick();
  assert.doesNotMatch(dialog(), /modal-open/);
  assert.equal(field().value, 'SYNTH_EDIT');
});
