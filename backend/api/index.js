const prisma = require('../src/lib/prisma');
const { app } = require('../src/server');

module.exports = async (req, res) => {
  await prisma.initDatabase();
  return app(req, res);
};
