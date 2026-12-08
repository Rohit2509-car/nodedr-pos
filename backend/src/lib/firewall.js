const { execFile } = require('child_process');

function ensureFirewallRules() {
  if (process.platform !== 'win32' || process.env.MANAGE_FIREWALL !== '1') {
    return;
  }
  const port = process.env.PORT || '4000';
  execFile(
    'netsh',
    ['advfirewall', 'firewall', 'add', 'rule', `name=NodeDR-POS-${port}`, 'dir=in', 'action=allow', 'protocol=TCP', `localport=${port}`],
    () => {}
  );
}

module.exports = { ensureFirewallRules };
