import React from 'react';

export interface RenderedNode {
  type: unknown;
  key: string | null;
  props: Record<string, unknown>;
  children: RenderedChild[];
}

export type RenderedChild = RenderedNode | string | number | null;

type EffectCleanup = (() => void) | void;

interface HookSlot {
  kind: string;
  value: unknown;
  deps?: readonly unknown[] | null;
  cleanup?: EffectCleanup;
}

interface ComponentInstance {
  hooks: HookSlot[];
}

interface PendingEffect {
  slot: HookSlot;
  create: () => EffectCleanup;
}

interface ReactInternalsLike {
  H: HookDispatcherLike | null;
}

interface HookDispatcherLike {
  useState<S>(init: S | (() => S)): [S, (next: S | ((prev: S) => S)) => void];
  useReducer<S, A>(reducer: (s: S, a: A) => S, init: S, initFn?: (i: S) => S): [S, (a: A) => void];
  useRef<T>(init: T): { current: T };
  useMemo<T>(create: () => T, deps: readonly unknown[] | undefined): T;
  useCallback<T extends (...args: never[]) => unknown>(cb: T, deps: readonly unknown[] | undefined): T;
  useEffect(create: () => EffectCleanup, deps?: readonly unknown[]): void;
  useLayoutEffect(create: () => EffectCleanup, deps?: readonly unknown[]): void;
  useInsertionEffect(create: () => EffectCleanup, deps?: readonly unknown[]): void;
  useContext<T>(ctx: React.Context<T>): T;
  useId(): string;
  useDebugValue(): void;
  useDeferredValue<T>(v: T): T;
  useTransition(): [boolean, (fn: () => void) => void];
  useSyncExternalStore<T>(_sub: () => () => void, snap: () => T): T;
  useImperativeHandle(): void;
  useEffectEvent<T extends (...args: never[]) => unknown>(cb: T): T;
  useOptimistic<T>(v: T): [T, (u: T) => void];
  readContext<T>(ctx: React.Context<T>): T;
}

const REACT_CONTEXT_TYPE = Symbol.for('react.context');
const REACT_MEMO_TYPE = Symbol.for('react.memo');
const REACT_FORWARD_REF_TYPE = Symbol.for('react.forward_ref');
const REACT_PROVIDER_TYPE = Symbol.for('react.provider');

function getInternals(): ReactInternalsLike {
  const rec = React as unknown as Record<string, unknown>;
  const key = Object.keys(rec).find((k) => k.includes('INTERNALS'));
  if (!key || typeof rec[key] !== 'object' || rec[key] === null) {
    throw new Error('React internals dispatcher unavailable');
  }
  return rec[key] as ReactInternalsLike;
}

function depsEqual(prev: readonly unknown[] | null | undefined, next: readonly unknown[] | undefined): boolean {
  if (!prev || !next || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return false;
  }
  return true;
}

export interface MountedTree {
  readonly root: RenderedNode;
  rerender(el: React.ReactElement): void;
  unmount(): void;
  flush(): void;
}

export function mountReactTree(initialElement: React.ReactElement): MountedTree {
  let currentElement = initialElement;
  let rootTree: RenderedNode = { type: null, key: null, props: {}, children: [] };
  const instances = new Map<string, ComponentInstance>();
  let visitedPaths = new Set<string>();
  let pendingEffects: PendingEffect[] = [];
  let isRendering = false;
  let needsRerender = false;
  let idCounter = 0;
  let mounted = true;

  const scheduleUpdate = () => {
    if (!mounted) return;
    if (isRendering) {
      needsRerender = true;
      return;
    }
    renderCycle();
  };

  function runComponent(fn: (props: Record<string, unknown>) => React.ReactNode, props: Record<string, unknown>, path: string): React.ReactNode {
    visitedPaths.add(path);
    let inst = instances.get(path);
    if (!inst) {
      inst = { hooks: [] };
      instances.set(path, inst);
    }
    let hookIdx = 0;
    const nextSlot = (kind: string, init: () => unknown): HookSlot => {
      const idx = hookIdx++;
      let slot = inst!.hooks[idx];
      if (!slot) {
        slot = { kind, value: init() };
        inst!.hooks[idx] = slot;
      }
      return slot;
    };

    const dispatcher: HookDispatcherLike = {
      useState<S>(init: S | (() => S)) {
        const slot = nextSlot('state', () => (typeof init === 'function' ? (init as () => S)() : init));
        const setter = (next: S | ((prev: S) => S)) => {
          const nextVal = typeof next === 'function' ? (next as (prev: S) => S)(slot.value as S) : next;
          if (!Object.is(slot.value, nextVal)) {
            slot.value = nextVal;
            scheduleUpdate();
          }
        };
        return [slot.value as S, setter];
      },
      useReducer<S, A>(reducer: (s: S, a: A) => S, init: S, initFn?: (i: S) => S) {
        const slot = nextSlot('reducer', () => (initFn ? initFn(init) : init));
        const dispatch = (action: A) => {
          const nextVal = reducer(slot.value as S, action);
          if (!Object.is(slot.value, nextVal)) {
            slot.value = nextVal;
            scheduleUpdate();
          }
        };
        return [slot.value as S, dispatch];
      },
      useRef<T>(init: T) {
        const slot = nextSlot('ref', () => ({ current: init }));
        return slot.value as { current: T };
      },
      useMemo<T>(create: () => T, deps: readonly unknown[] | undefined) {
        const idx = hookIdx++;
        let slot = inst!.hooks[idx];
        if (!slot || !depsEqual(slot.deps, deps)) {
          slot = { kind: 'memo', value: create(), deps: deps ?? null };
          inst!.hooks[idx] = slot;
        }
        return slot.value as T;
      },
      useCallback<T extends (...args: never[]) => unknown>(cb: T, deps: readonly unknown[] | undefined) {
        return dispatcher.useMemo(() => cb, deps);
      },
      useEffect(create: () => EffectCleanup, deps?: readonly unknown[]) {
        const idx = hookIdx++;
        let slot = inst!.hooks[idx];
        if (!slot) {
          slot = { kind: 'effect', value: null, deps: deps ?? null };
          inst!.hooks[idx] = slot;
          pendingEffects.push({ slot, create });
        } else if (!depsEqual(slot.deps, deps)) {
          slot.deps = deps ?? null;
          pendingEffects.push({ slot, create });
        }
      },
      useLayoutEffect(create, deps) {
        dispatcher.useEffect(create, deps);
      },
      useInsertionEffect(create, deps) {
        dispatcher.useEffect(create, deps);
      },
      useContext<T>(ctx: React.Context<T>) {
        return (ctx as unknown as { _currentValue: T })._currentValue;
      },
      readContext<T>(ctx: React.Context<T>) {
        return (ctx as unknown as { _currentValue: T })._currentValue;
      },
      useId() {
        const slot = nextSlot('id', () => `:t${++idCounter}:`);
        return slot.value as string;
      },
      useDebugValue() { /* noop */ },
      useDeferredValue<T>(v: T) { return v; },
      useTransition() { return [false, (fn: () => void) => fn()]; },
      useSyncExternalStore<T>(_sub: () => () => void, snap: () => T) { return snap(); },
      useImperativeHandle() { /* noop */ },
      useEffectEvent<T extends (...args: never[]) => unknown>(cb: T) { return cb; },
      useOptimistic<T>(v: T) { return [v, () => undefined]; },
    };

    const internals = getInternals();
    const prev = internals.H;
    internals.H = dispatcher;
    try {
      return fn(props);
    } finally {
      internals.H = prev;
    }
  }

  function renderNode(node: React.ReactNode, path: string): RenderedChild {
    if (node === null || node === undefined || typeof node === 'boolean') return null;
    if (typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) {
      const children = node.map((child, idx) => {
        const keySeg = React.isValidElement(child) && child.key !== null ? `k:${String(child.key)}` : `i:${idx}`;
        return renderNode(child, `${path}/${keySeg}`);
      });
      return { type: React.Fragment, key: null, props: {}, children };
    }
    if (!React.isValidElement(node)) return null;

    const rawProps = (node.props ?? {}) as Record<string, unknown>;
    const elType = node.type;
    const key = node.key !== null ? String(node.key) : null;

    if (typeof elType === 'string') {
      const children = renderChildren(rawProps.children as React.ReactNode, `${path}/${elType}`);
      return { type: elType, key, props: rawProps, children };
    }
    if (elType === React.Fragment) {
      const children = renderChildren(rawProps.children as React.ReactNode, `${path}/frag`);
      return { type: elType, key, props: rawProps, children };
    }
    const typeObj = elType as unknown as { $$typeof?: symbol; _context?: unknown; type?: unknown; render?: unknown };
    if (typeObj && (typeObj.$$typeof === REACT_CONTEXT_TYPE || typeObj.$$typeof === REACT_PROVIDER_TYPE)) {
      const ctx = (typeObj._context ?? elType) as unknown as { _currentValue: unknown };
      const prevVal = ctx._currentValue;
      ctx._currentValue = rawProps.value;
      try {
        const children = renderChildren(rawProps.children as React.ReactNode, `${path}/ctx`);
        return { type: elType, key, props: rawProps, children };
      } finally {
        ctx._currentValue = prevVal;
      }
    }
    if (typeObj && typeObj.$$typeof === REACT_MEMO_TYPE && typeof typeObj.type === 'function') {
      const out = runComponent(typeObj.type as (p: Record<string, unknown>) => React.ReactNode, rawProps, `${path}/memo`);
      return { type: elType, key, props: rawProps, children: [renderNode(out, `${path}/memo`)] };
    }
    if (typeObj && typeObj.$$typeof === REACT_FORWARD_REF_TYPE && typeof typeObj.render === 'function') {
      const fn = (p: Record<string, unknown>) => (typeObj.render as (p: Record<string, unknown>, r: null) => React.ReactNode)(p, null);
      const out = runComponent(fn, rawProps, `${path}/fwd`);
      return { type: elType, key, props: rawProps, children: [renderNode(out, `${path}/fwd`)] };
    }
    if (typeof elType === 'function') {
      const name = elType.name || 'Comp';
      const out = runComponent(elType as (p: Record<string, unknown>) => React.ReactNode, rawProps, `${path}/${name}`);
      return { type: elType, key, props: rawProps, children: [renderNode(out, `${path}/${name}`)] };
    }
    return null;
  }

  function renderChildren(children: React.ReactNode, basePath: string): RenderedChild[] {
    if (children === undefined || children === null || typeof children === 'boolean') return [];
    if (!Array.isArray(children)) return [renderNode(children, `${basePath}/0`)];
    return children.map((child, idx) => {
      const keySeg = React.isValidElement(child) && child.key !== null ? `k:${String(child.key)}` : `i:${idx}`;
      return renderNode(child, `${basePath}/${keySeg}`);
    });
  }

  function cleanupRemovedPaths(prevPaths: Set<string>) {
    for (const p of prevPaths) {
      if (!visitedPaths.has(p)) {
        const inst = instances.get(p);
        if (inst) {
          for (const slot of inst.hooks) {
            if (typeof slot.cleanup === 'function') slot.cleanup();
          }
          instances.delete(p);
        }
      }
    }
  }

  function renderCycle() {
    for (let pass = 0; pass < 25; pass += 1) {
      isRendering = true;
      needsRerender = false;
      const prevPaths = new Set(instances.keys());
      visitedPaths = new Set();
      pendingEffects = [];
      try {
        const next = renderNode(currentElement, 'root');
        rootTree = (next && typeof next === 'object' ? next : { type: null, key: null, props: {}, children: [] }) as RenderedNode;
        cleanupRemovedPaths(prevPaths);
      } finally {
        isRendering = false;
      }
      const effectsToRun = pendingEffects;
      pendingEffects = [];
      for (const eff of effectsToRun) {
        if (typeof eff.slot.cleanup === 'function') eff.slot.cleanup();
        eff.slot.cleanup = eff.create();
      }
      if (!needsRerender && pendingEffects.length === 0) return;
    }
  }

  renderCycle();

  return {
    get root() { return rootTree; },
    rerender(el: React.ReactElement) {
      currentElement = el;
      renderCycle();
    },
    flush() {
      renderCycle();
    },
    unmount() {
      mounted = false;
      for (const inst of instances.values()) {
        for (const slot of inst.hooks) {
          if (typeof slot.cleanup === 'function') slot.cleanup();
        }
      }
      instances.clear();
    },
  };
}

export function getTreeText(node: RenderedChild): string {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return node.children.map(getTreeText).join('');
}

export function findNodes(node: RenderedChild, pred: (n: RenderedNode) => boolean, out: RenderedNode[] = []): RenderedNode[] {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const child of node.children) findNodes(child, pred, out);
  return out;
}

export function findButton(root: RenderedNode, labelMatch: string | RegExp): RenderedNode {
  const hits = findNodes(root, (n) => {
    if (n.type !== 'button') return false;
    const text = `${getTreeText(n)} ${String(n.props['aria-label'] ?? '')}`;
    return typeof labelMatch === 'string' ? text.includes(labelMatch) : labelMatch.test(text);
  });
  if (hits.length === 0) throw new Error(`Button not found: ${String(labelMatch)}`);
  return hits[0];
}

export function fireClick(node: RenderedNode): void {
  const onClick = node.props.onClick as ((e: { preventDefault: () => void; stopPropagation: () => void }) => void) | undefined;
  if (!onClick) throw new Error('Node has no onClick handler');
  onClick({ preventDefault: () => undefined, stopPropagation: () => undefined });
}

export function fireChange(node: RenderedNode, value: string): void {
  const onChange = node.props.onChange as ((e: { target: { value: string; selectionStart: number }; currentTarget: { value: string } }) => void) | undefined;
  if (!onChange) throw new Error('Node has no onChange handler');
  onChange({ target: { value, selectionStart: value.length }, currentTarget: { value } });
}

export function fireSubmit(node: RenderedNode): void {
  const onSubmit = node.props.onSubmit as ((e: { preventDefault: () => void; stopPropagation: () => void }) => void) | undefined;
  if (!onSubmit) throw new Error('Node has no onSubmit handler');
  onSubmit({ preventDefault: () => undefined, stopPropagation: () => undefined });
}

export function makeMemoryWindow(initial: Record<string, string>) {
  const mem = new Map<string, string>(Object.entries(initial));
  const storage = {
    get length() { return mem.size; },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
  };
  return {
    localStorage: storage,
    sessionStorage: storage,
    scrollTo: () => undefined,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    requestAnimationFrame: (cb: () => void) => { cb(); return 1; },
    cancelAnimationFrame: () => undefined,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
}

export function setMockWindow(winVal: unknown): void {
  if (winVal === undefined) delete (globalThis as { window?: unknown }).window;
  else Object.defineProperty(globalThis, 'window', { configurable: true, value: winVal });
}
