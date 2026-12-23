'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const babel = require('@babel/core');

const ROOT_DIR = __dirname;
const SRC_DIR = path.join(ROOT_DIR, 'src');
const OUT_DIR = path.join(ROOT_DIR, 'providers');

const FORBIDDEN_MODULES = new Set([
  'assert',
  'buffer',
  'child_process',
  'cluster',
  'crypto',
  'dgram',
  'dns',
  'domain',
  'events',
  'fs',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'stream',
  'string_decoder',
  'timers',
  'tls',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'worker_threads',
  'zlib',
  'node-forge',
  'jsdom',
  'puppeteer',
  'playwright',
]);

const forbidNodeBuiltinsPlugin = {
  name: 'forbid-node-builtins',
  setup(build) {
    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === 'entry-point') {
        return null;
      }
      const normalized = args.path.replace(/^node:/, '').split('/')[0];
      if (args.path.startsWith('node:') || FORBIDDEN_MODULES.has(normalized)) {
        return {
          errors: [
            {
              text: `Forbidden Node.js / non-Hermes module import: "${args.path}"`,
            },
          ],
        };
      }
      return null;
    });
  },
};

function discoverProviders(filterNames) {
  if (!fs.existsSync(SRC_DIR)) {
    throw new Error(`Missing source directory: ${SRC_DIR}`);
  }

  const entries = fs.readdirSync(SRC_DIR, { withFileTypes: true });
  const providers = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const entryFile = path.join(SRC_DIR, entry.name, 'index.js');
    if (!fs.existsSync(entryFile)) continue;
    if (filterNames.length > 0 && !filterNames.includes(entry.name)) continue;
    providers.push({
      name: entry.name,
      entryFile,
      outFile: path.join(OUT_DIR, `${entry.name}.js`),
    });
  }

  return providers;
}

function assertHermesSafe(code, providerName) {
  if (/\basync\s+(?:function\b|\(|[A-Za-z_$][\w$]*\s*=>)/.test(code) || /\basync\s/.test(code)) {
    throw new Error(`[${providerName}] Output still contains "async" syntax!`);
  }
  if (/\bawait\s/.test(code)) {
    throw new Error(`[${providerName}] Output still contains "await" syntax!`);
  }
  if (/\beval\s*\(/.test(code)) {
    throw new Error(`[${providerName}] Output contains forbidden "eval(" call!`);
  }
  const forbiddenReq = code.match(
    /require\s*\(\s*['"](?:node:)?(fs|crypto|path|http|https|url|zlib|buffer|node-forge|jsdom|puppeteer)['"]\s*\)/
  );
  if (forbiddenReq) {
    throw new Error(`[${providerName}] Output contains forbidden require: ${forbiddenReq[0]}`);
  }
}

async function buildProvider(provider) {
  const result = await esbuild.build({
    entryPoints: [provider.entryFile],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'neutral',
    mainFields: ['browser', 'module', 'main'],
    target: ['es2019'],
    minify: false,
    plugins: [forbidNodeBuiltinsPlugin],
  });

  if (!result.outputFiles || result.outputFiles.length === 0) {
    throw new Error(`[${provider.name}] esbuild produced no output.`);
  }

  const bundledCode = result.outputFiles[0].text;

  const transformed = babel.transformSync(bundledCode, {
    filename: provider.entryFile,
    babelrc: false,
    configFile: false,
    sourceType: 'script',
    comments: false,
    compact: false,
    presets: [
      [
        '@babel/preset-env',
        {
          // Chrome 54 supports ES6 generators, Promises, arrows, const/let,
          // but NOT async/await -> Babel compiles async/await via _asyncToGenerator + function*
          // without regeneratorRuntime or any Node.js polyfills.
          targets: { chrome: '54' },
          modules: false,
          useBuiltIns: false,
        },
      ],
    ],
  });

  if (!transformed || typeof transformed.code !== 'string') {
    throw new Error(`[${provider.name}] Babel transformation failed.`);
  }

  const finalCode = transformed.code.trimEnd() + '\n';
  assertHermesSafe(finalCode, provider.name);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(provider.outFile, finalCode, 'utf8');

  const sizeKb = (Buffer.byteLength(finalCode, 'utf8') / 1024).toFixed(2);
  console.log(`Built ${provider.name} -> providers/${provider.name}.js (${sizeKb} KB)`);
}

async function main() {
  const filterNames = process.argv.slice(2);
  const providers = discoverProviders(filterNames);

  if (providers.length === 0) {
    console.error('No providers found under src/<provider>/index.js');
    process.exit(1);
  }

  for (const provider of providers) {
    await buildProvider(provider);
  }
}

main().catch((err) => {
  console.error('Build failed:', err.message || err);
  process.exit(1);
});
