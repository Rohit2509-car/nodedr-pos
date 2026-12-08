const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticateApiKey } = require('../lib/auth');
const { getAuthorizedTools } = require('./tools');

const router = express.Router();

const mcpLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { jsonrpc: '2.0', error: { code: -32000, message: 'MCP rate limit exceeded (120 req/min)' } },
});

router.post('/', mcpLimiter, async (req, res) => {
  const apiKey = await authenticateApiKey(req);
  if (!apiKey) {
    return res.status(401).json({
      jsonrpc: '2.0',
      id: req.body?.id ?? null,
      error: { code: -32001, message: 'Valid Bearer API key required' },
    });
  }

  const { jsonrpc = '2.0', id = null, method, params = {} } = req.body || {};
  const tools = getAuthorizedTools(apiKey);

  if (method === 'initialize') {
    return res.json({
      jsonrpc,
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'nodedr-pos-mcp', version: '1.7.0' },
        capabilities: { tools: {} },
      },
    });
  }

  if (method === 'tools/list') {
    return res.json({
      jsonrpc,
      id,
      result: {
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      },
    });
  }

  if (method === 'tools/call') {
    const tool = tools.find((t) => t.name === params?.name);
    if (!tool) {
      return res.status(403).json({
        jsonrpc,
        id,
        error: { code: -32601, message: `Tool not found or not permitted: ${params?.name}` },
      });
    }

    try {
      const output = await tool.execute(params?.arguments || {}, { apiKey });
      return res.json({
        jsonrpc,
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
        },
      });
    } catch (err) {
      return res.json({
        jsonrpc,
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err.message || 'Tool execution error' }],
        },
      });
    }
  }

  return res.status(400).json({
    jsonrpc,
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  });
});

module.exports = router;
