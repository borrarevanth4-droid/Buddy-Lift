// Lets plain Node scripts import app code that uses the "@/..." path alias (as Next.js and Vitest do).
// Usage: node --import ./scripts/alias-loader.mjs some-script.mjs
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const root = pathToFileURL(path.resolve(import.meta.dirname, '..', 'src') + path.sep).href;

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    let rel = specifier.slice(2);
    if (!/\.[cm]?js$/.test(rel)) rel += '.js';
    return next(new URL(rel, root).href, context);
  }
  return next(specifier, context);
}

// Register from the --import entry only; Node loads this same file again on its hooks thread.
if (isMainThread) register(import.meta.url);
