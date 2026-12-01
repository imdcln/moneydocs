#!/usr/bin/env node
/**
 * build-desktop.mjs
 * ------------------
 * Full build pipeline for the Money Docs desktop app:
 *   1. Run `next build` (produces .next/standalone)
 *   2. Copy .next/static and public into standalone output
 *      (Next.js standalone doesn't copy these automatically)
 *   3. Run electron-builder to produce the .exe installer
 *
 * Usage:
 *   node scripts/build-desktop.mjs
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function run(cmd, label) {
  console.log(`\n▶ ${label}`);
  execSync(cmd, { cwd: root, stdio: 'inherit', shell: true });
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`  ⚠  Source not found, skipping: ${src}`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Step 1: Next.js build
run('npx next build', 'Building Next.js (standalone)…');

// Step 2: Copy static assets into standalone output
// Next.js standalone server doesn't serve these on its own;
// they must be in .next/standalone/.next/static and /public
const standaloneDir = path.join(root, '.next', 'standalone');
console.log('\n▶ Copying .next/static into standalone…');
copyDir(
  path.join(root, '.next', 'static'),
  path.join(standaloneDir, '.next', 'static')
);

console.log('▶ Copying public/ into standalone…');
copyDir(
  path.join(root, 'public'),
  path.join(standaloneDir, 'public')
);

// Step 3: Package with electron-builder
run('npx electron-builder --win', 'Packaging with electron-builder…');

console.log('\n✅  Build complete! Find your installer in dist-electron/');
