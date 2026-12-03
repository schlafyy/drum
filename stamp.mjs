// Stamps sw.js with a hash of the app files, so phones download a new version as one set.
// Run `node stamp.mjs` before each commit; route.test.js fails if the stamp is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export function appVersion(sw) {
  const files = JSON.parse(sw.match(/const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  const hash = createHash('sha1');
  for (const f of files) if (f !== './') hash.update(f).update(readFileSync(new URL(f, import.meta.url)));
  return hash.digest('hex').slice(0, 10);
}

if (process.argv[1]?.endsWith('stamp.mjs')) { // run directly, not imported by the test
  const sw = readFileSync(new URL('sw.js', import.meta.url), 'utf8');
  const out = sw.replace(/const VERSION = '[^']*'/, `const VERSION = '${appVersion(sw)}'`);
  if (out !== sw) writeFileSync(new URL('sw.js', import.meta.url), out);
  console.log(out.match(/const VERSION = '([^']*)'/)[1]);
}
