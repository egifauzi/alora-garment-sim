import { describe, expect, it } from 'vitest';

interface NodeDirent {
  name: string;
  isDirectory(): boolean;
}
interface NodeFs {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: 'utf8'): string;
  readdirSync(p: string, opts?: { withFileTypes: true }): NodeDirent[];
}
interface NodePath {
  dirname(p: string): string;
  resolve(...parts: string[]): string;
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
}
interface NodeUrl {
  fileURLToPath(u: string): string;
}

const importNode = async <T,>(spec: string): Promise<T> => (await import(/* @vite-ignore */ spec)) as T;

async function getNodeTools() {
  const [fs, path, url] = await Promise.all([
    importNode<NodeFs>('node:fs'),
    importNode<NodePath>('node:path'),
    importNode<NodeUrl>('node:url'),
  ]);
  const here = path.dirname(url.fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, '../../..');
  return { fs, path, repoRoot };
}

function collectSourceFiles(fs: NodeFs, path: NodePath, dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(fs, path, full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function findDirectedCycles(graph: Map<string, string[]>): string[][] {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const dfs = (node: string) => {
    state.set(node, 1);
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        cycles.push([...stack.slice(stack.indexOf(next)), next]);
      } else if (nextState === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };

  for (const node of graph.keys()) {
    if ((state.get(node) ?? 0) === 0) dfs(node);
  }
  return cycles;
}

describe('Production bundle chunk acyclicity & manualChunks guard', () => {
  it('keeps vite.config.ts manualChunks restricted to node_modules vendor chunks', async () => {
    const { fs, path, repoRoot } = await getNodeTools();
    const cfg = fs.readFileSync(path.join(repoRoot, 'vite.config.ts'), 'utf8');
    expect(cfg).not.toMatch(/\/src\/domain\//);
    expect(cfg).not.toMatch(/\/src\/data\/seedRich/);
    expect(cfg).not.toMatch(/\/src\/utils\//);
    expect(cfg).toContain("'**/*.tsbuildinfo'");
  });

  it('forbids runtime barrel imports from ../components/shared inside src/domain and src/utils', async () => {
    const { fs, path, repoRoot } = await getNodeTools();
    const offenders: string[] = [];
    const runtimeBarrelRe = /^\s*import\s+(?!type\b)[^;\n]+from\s+['"]\.\.\/components\/shared['"]/gm;
    for (const rel of ['src/domain', 'src/utils']) {
      for (const file of collectSourceFiles(fs, path, path.join(repoRoot, rel))) {
        const content = fs.readFileSync(file, 'utf8');
        if (runtimeBarrelRe.test(content)) offenders.push(path.relative(repoRoot, file));
        runtimeBarrelRe.lastIndex = 0;
      }
    }
    expect(offenders).toEqual([]);
  });

  it('has zero circular static import cycles across built dist/assets/*.js chunks when present', async () => {
    const { fs, path, repoRoot } = await getNodeTools();
    const assetsDir = path.join(repoRoot, 'dist', 'assets');
    if (!fs.existsSync(assetsDir)) return;
    const files = fs
      .readdirSync(assetsDir, { withFileTypes: true })
      .map((e) => e.name)
      .filter((name) => name.endsWith('.js'))
      .sort();
    const graph = new Map<string, string[]>();
    const staticImportRe = /(?:from|import)\s*["']\.\/([^"']+\.js)["']/g;
    for (const file of files) {
      const code = fs.readFileSync(path.join(assetsDir, file), 'utf8');
      const deps = new Set<string>();
      for (const match of code.matchAll(staticImportRe)) deps.add(match[1]);
      graph.set(file, Array.from(deps));
    }
    expect(findDirectedCycles(graph)).toEqual([]);
  });
});
