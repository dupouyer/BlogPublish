import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const scope = process.argv[2] ?? 'all';
if (!['docs', 'content', 'all'].includes(scope) || process.argv.length > 3) {
  throw new Error('Usage: pnpm verify [docs|content|all]');
}
const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
const pnpm = (...args) => run(process.execPath, [process.env.npm_execpath, ...args]);
const base = process.env.VERIFY_BASE;
run('git', ['diff', '--check', ...(base ? [base, 'HEAD'] : ['HEAD']), '--', '../..']);
if (scope !== 'docs') {
  pnpm('run', 'lint-md');
  pnpm('run', 'check');
  if (scope === 'all') pnpm('run', 'lint');
  const tests = ['src', 'tests'].flatMap((dir) =>
    readdirSync(dir, { recursive: true })
      .filter((path) => path.endsWith('.test.ts'))
      .map((path) => dir + '/' + path),
  );
  if (!tests.length) throw new Error('No tests discovered');
  pnpm('exec', 'tsx', '--test', ...tests.sort());
  pnpm('run', 'build');
}
