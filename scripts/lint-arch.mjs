import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'src');
const MAX_LOC_PER_MODULE = 4200;

function walkJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJs(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const files = walkJs(SRC_DIR);
const rel = f => path.relative(ROOT, f).replace(/\\/g, '/');

const errors = [];
const warnings = [];
const graph = new Map();
let threeDirectCount = 0;
let threeWebgpuCount = 0;

const bannedApiRe = /\b(WebGLRenderer|ShaderMaterial|RawShaderMaterial|onBeforeCompile|requestPointerLock)\b/;
const importRe = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

for (const file of files) {
  const key = rel(file);
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split(/\r?\n/);

  if (lines.length > MAX_LOC_PER_MODULE) {
    errors.push(`[SIZE] ${key} has ${lines.length} LOC (limit ${MAX_LOC_PER_MODULE})`);
  }

  // Strip single-line comments for light static scans
  let hasThreePlain = false;
  let hasThreeWebgpu = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (bannedApiRe.test(line)) {
      errors.push(`[WEBGL_LEGACY] ${key}:${i + 1}: ${line.trim()}`);
    }
    const trimmed = line.trim();
    if (!trimmed.startsWith('//') && !trimmed.startsWith('*') && /\bconsole\.log\s*\(/.test(trimmed)) {
      warnings.push(`[CONSOLE_LOG] ${key}:${i + 1}: ${trimmed}`);
    }
  }

  const deps = [];
  let m;
  importRe.lastIndex = 0;
  while ((m = importRe.exec(src)) !== null) {
    const spec = m[1] || m[2];
    if (!spec) continue;
    if (spec === 'three') hasThreePlain = true;
    if (spec === 'three/webgpu') hasThreeWebgpu = true;
    if (spec.startsWith('.')) {
      const target = path.resolve(path.dirname(file), spec);
      if (!fs.existsSync(target)) {
        errors.push(`[BROKEN_IMPORT] ${key} -> ${spec}`);
      } else if (target.endsWith('.js') && target.startsWith(SRC_DIR)) {
        deps.push(rel(target));
      }
    }
  }
  if (hasThreePlain) {
    threeDirectCount++;
    errors.push(`[THREE_SPLIT] ${key} imports 'three' directly; unify to 'three/webgpu'`);
  }
  if (hasThreeWebgpu) threeWebgpuCount++;
  graph.set(key, deps);
}

// Cycle detection (DFS)
const state = new Map();
const stack = [];
const cycles = [];
function dfs(node) {
  state.set(node, 1);
  stack.push(node);
  for (const next of graph.get(node) || []) {
    if (!state.has(next)) {
      dfs(next);
    } else if (state.get(next) === 1) {
      const idx = stack.indexOf(next);
      cycles.push([...stack.slice(idx), next].join(' -> '));
    }
  }
  stack.pop();
  state.set(node, 2);
}
for (const k of graph.keys()) {
  if (!state.has(k)) dfs(k);
}
for (const cyc of cycles) {
  errors.push(`[CIRCULAR_DEP] ${cyc}`);
}

// Fast native Node syntax verification across all src/**/*.js
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`[SYNTAX] ${rel(file)}: ${err.stderr?.toString()?.trim() || err.message}`);
  }
}

console.log(
  `[lint-arch] Checked ${files.length} src modules | three/webgpu=${threeWebgpuCount} | three=${threeDirectCount} | cycles=${cycles.length} | warnings=${warnings.length} | errors=${errors.length}`,
);
for (const w of warnings) console.warn('  WARN:', w);
for (const e of errors) console.error('  ERR :', e);

if (errors.length > 0) {
  process.exit(1);
}
