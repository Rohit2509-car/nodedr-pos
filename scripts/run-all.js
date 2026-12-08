const { spawn } = require('child_process');
const path = require('path');

const mode = process.argv[2] === 'dev' ? 'dev' : 'start';
const rootDir = path.resolve(__dirname, '..');

function launch(name, cwd, args) {
  const proc = spawn('npm', args, {
    cwd,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proc.stdout.on('data', (d) => process.stdout.write(`[${name}] ${d}`));
  proc.stderr.on('data', (d) => process.stderr.write(`[${name}] ${d}`));
  proc.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

const backend = launch('backend', path.join(rootDir, 'backend'), ['run', mode === 'dev' ? 'dev' : 'start']);
const frontend = launch('frontend', path.join(rootDir, 'frontend'), ['run', mode === 'dev' ? 'dev' : 'start']);

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
