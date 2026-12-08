const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const SIGNATURE_FILE = path.resolve(__dirname, '../../data/signatures/shop-signature.png');

router.get('/shop', (req, res) => {
  if (!fs.existsSync(SIGNATURE_FILE)) {
    return res.status(404).json({ error: 'Signature not uploaded' });
  }
  res.sendFile(SIGNATURE_FILE);
});

module.exports = router;
