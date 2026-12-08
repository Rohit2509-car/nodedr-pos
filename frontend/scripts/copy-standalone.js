const fs = require('fs');
const path = require('path');

const frontendDir = path.resolve(__dirname, '..');
const standaloneRoot = path.join(frontendDir, '.next', 'standalone');
const targetBase = fs.existsSync(path.join(standaloneRoot, 'frontend', 'server.js'))
  ? path.join(standaloneRoot, 'frontend')
  : standaloneRoot;

if (fs.existsSync(targetBase)) {
  const pubSrc = path.join(frontendDir, 'public');
  const staticSrc = path.join(frontendDir, '.next', 'static');
  if (fs.existsSync(pubSrc)) {
    fs.cpSync(pubSrc, path.join(targetBase, 'public'), { recursive: true, force: true });
  }
  if (fs.existsSync(staticSrc)) {
    fs.mkdirSync(path.join(targetBase, '.next'), { recursive: true });
    fs.cpSync(staticSrc, path.join(targetBase, '.next', 'static'), { recursive: true, force: true });
  }
  console.log('Copied standalone assets to', targetBase);
}
