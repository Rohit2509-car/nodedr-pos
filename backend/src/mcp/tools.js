const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { performCheckout } = require('../lib/checkout');
const { emitStockWebhooks } = require('../lib/webhooks');

const ALL_MCP_TOOLS = [
  {
    name: 'search_products',
    scope: 'products:read',
    description: 'Search active catalog products by name, barcode, SKU, or category.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        limit: { type: 'number' },
      },
    },
    async execute(args) {
      const q = String(args?.query || '').trim();
      const limit = Math.min(50, Math.max(1, Number(args?.limit) || 20));
      return prisma.product.findMany({
        where: {
          active: true,
          ...(q
            ? {
                OR: [
                  { name: { contains: q } },
                  { barcode: { contains: q } },
                  { sku: { contains: q } },
                  { category: { contains: q } },
                ],
              }
            : {}),
        },
        take: limit,
        orderBy: { name: 'asc' },
      });
    },
  },
  {
    name: 'get_stock',
    scope: 'products:read',
    description: 'Get stock and pricing details for a product by SKU or barcode.',
    inputSchema: {
      type: 'object',
      required: ['code'],
      properties: { code: { type: 'string' } },
    },
    async execute(args) {
      const code = String(args?.code || '').trim();
      const product = await prisma.product.findFirst({
        where: { active: true, OR: [{ sku: code }, { barcode: code }, { id: code }] },
      });
      if (!product) throw new Error(`Product not found: ${code}`);
      return product;
    },
  },
  {
    name: 'adjust_stock',
    scope: 'stock:write',
    description: 'Set absolute stock or apply a stock delta for a product by SKU or barcode.',
    inputSchema: {
      type: 'object',
      required: ['code'],
      properties: {
        code: { type: 'string' },
        stock: { type: 'number' },
        delta: { type: 'number' },
      },
    },
    async execute(args) {
      const code = String(args?.code || '').trim();
      const product = await prisma.product.findFirst({
        where: { OR: [{ sku: code }, { barcode: code }, { id: code }] },
      });
      if (!product) throw new Error(`Product not found: ${code}`);
      const nextStock =
        args.stock !== undefined
          ? Math.max(0, Number(args.stock))
          : Math.max(0, product.stock + Number(args.delta || 0));
      const updated = await prisma.product.update({
        where: { id: product.id },
        data: { stock: nextStock },
      });
      emitStockWebhooks([updated]);
      return updated;
    },
  },
  {
    name: 'create_bill',
    scope: 'bills:write',
    description: 'Create an authoritative POS invoice through the checkout transaction pipeline.',
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: { type: 'array' },
        customerPhone: { type: 'string' },
        customerName: { type: 'string' },
        paymentMethod: { type: 'string' },
        paidAmount: { type: 'number' },
        externalRef: { type: 'string' },
      },
    },
    async execute(args, ctx) {
      return performCheckout(args, { apiKeyId: ctx.apiKey.id });
    },
  },
  {
    name: 'get_bill',
    scope: 'bills:read',
    description: 'Fetch an invoice by ID, invoiceNumber, or externalRef.',
    inputSchema: {
      type: 'object',
      required: ['ref'],
      properties: { ref: { type: 'string' } },
    },
    async execute(args) {
      const ref = String(args?.ref || '').trim();
      const invoice = await prisma.invoice.findFirst({
        where: { OR: [{ id: ref }, { invoiceNumber: ref }, { externalRef: ref }] },
        include: { items: true, customer: true },
      });
      if (!invoice) throw new Error(`Invoice not found: ${ref}`);
      return invoice;
    },
  },
  {
    name: 'create_order',
    scope: 'orders:write',
    description: 'Create a pickup/online order for fulfillment in /orders.',
    inputSchema: {
      type: 'object',
      required: ['customerName', 'items'],
      properties: {
        customerName: { type: 'string' },
        customerPhone: { type: 'string' },
        items: { type: 'array' },
        externalRef: { type: 'string' },
      },
    },
    async execute(args, ctx) {
      const itemsInput = Array.isArray(args?.items) ? args.items : [];
      if (itemsInput.length === 0) throw new Error('Order items required');
      let subtotal = 0;
      const orderItems = [];
      for (const it of itemsInput) {
        const prod = await prisma.product.findFirst({
          where: {
            active: true,
            OR: [
              it.sku ? { sku: it.sku } : undefined,
              it.barcode ? { barcode: it.barcode } : undefined,
              it.productId ? { id: it.productId } : undefined,
            ].filter(Boolean),
          },
        });
        const qty = Number(it.quantity) || 1;
        const unitPrice = Number(it.unitPrice ?? prod?.sellingPrice ?? 0);
        const lineTotal = qty * unitPrice;
        subtotal += lineTotal;
        orderItems.push({
          productId: prod?.id || null,
          name: String(it.name || prod?.name || 'Item'),
          sku: it.sku || prod?.sku || null,
          barcode: it.barcode || prod?.barcode || '',
          quantity: qty,
          unitPrice,
          taxRate: prod?.taxRate || 0,
          lineTotal,
        });
      }
      const orderNumber = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const pickupCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      return prisma.order.create({
        data: {
          orderNumber,
          pickupCode,
          source: 'MCP',
          externalRef: args.externalRef ? String(args.externalRef) : null,
          apiKeyId: ctx.apiKey.id,
          status: 'NEW',
          customerName: String(args.customerName),
          customerPhone: String(args.customerPhone || ''),
          subtotal,
          total: subtotal,
          items: { create: orderItems },
        },
        include: { items: true },
      });
    },
  },
  {
    name: 'get_order',
    scope: 'orders:write',
    description: 'Fetch an order by ID, orderNumber, pickupCode, or externalRef.',
    inputSchema: {
      type: 'object',
      required: ['ref'],
      properties: { ref: { type: 'string' } },
    },
    async execute(args) {
      const ref = String(args?.ref || '').trim();
      const order = await prisma.order.findFirst({
        where: { OR: [{ id: ref }, { orderNumber: ref }, { pickupCode: ref }, { externalRef: ref }] },
        include: { items: true },
      });
      if (!order) throw new Error(`Order not found: ${ref}`);
      return order;
    },
  },
  {
    name: 'check_warranty',
    scope: 'warranty:read',
    description: 'Look up warranty status and events by serial/IMEI.',
    inputSchema: {
      type: 'object',
      required: ['serial'],
      properties: { serial: { type: 'string' } },
    },
    async execute(args) {
      const unit = await prisma.serialUnit.findUnique({
        where: { serial: String(args?.serial || '').trim() },
        include: { product: true, customer: true, events: true },
      });
      if (!unit) throw new Error(`Serial not found: ${args?.serial}`);
      const inWarranty = unit.warrantyExpiresAt ? new Date(unit.warrantyExpiresAt) >= new Date() : false;
      return { unit, inWarranty };
    },
  },
];

function getAuthorizedTools(apiKey) {
  const scopes = apiKey?.parsedScopes || [];
  if (scopes.includes('*')) return ALL_MCP_TOOLS;
  return ALL_MCP_TOOLS.filter((t) => scopes.includes(t.scope));
}

module.exports = { ALL_MCP_TOOLS, getAuthorizedTools };
