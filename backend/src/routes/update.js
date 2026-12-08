const express = require('express');
const { version } = require('../../package.json');

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    currentVersion: version || '1.7.0',
    latestVersion: version || '1.7.0',
    updateAvailable: false,
    releaseNotesUrl: '',
  });
});

module.exports = router;
