/* ===================================================================
   ProductController — HTTP handler for /products endpoints
   Single Responsibility: parse HTTP, delegate to ProductService
   =================================================================== */

const { hasPermission } = require('../models/Roles');

class ProductController {
  constructor(service) {
    this._service = service;
  }

  _actor(req) {
    if (req && req.auth && req.auth.username) return req.auth.username;
    return req && req.body && req.body.user ? req.body.user : '';
  }

  _requireManageProducts(req, res) {
    if (req && req.auth && hasPermission(req.auth.role, 'MANAGE_PRODUCTS')) return true;
    res.status(403).json({ error: 'Nuk ke leje për produktet.' });
    return false;
  }

  async getAll(req, res) {
    res.json(await this._service.getAll());
  }

  async getById(req, res) {
    const product = await this._service.getById(parseInt(req.params.id));
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  }

  async create(req, res) {
    const { name, cat, price, trackInventory } = req.body;
    if (!name || !price) return res.status(400).json({ error: 'name and price required' });
    if (!this._requireManageProducts(req, res)) return;
    const product = await this._service.create({ name, cat, price, trackInventory, user: this._actor(req) });
    res.status(201).json(product);
  }

  async update(req, res) {
    const id = parseInt(req.params.id);
    if (!this._requireManageProducts(req, res)) return;
    const product = await this._service.update(id, Object.assign({}, req.body, { user: this._actor(req) }));
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  }

  async delete(req, res) {
    const id = parseInt(req.params.id);
    if (!this._requireManageProducts(req, res)) return;
    const ok = await this._service.delete(id, this._actor(req));
    if (!ok) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true });
  }

  async import(req, res) {
    const { products } = req.body;
    if (!Array.isArray(products)) return res.status(400).json({ error: 'products array required' });
    if (!this._requireManageProducts(req, res)) return;
    const result = await this._service.importProducts(products, this._actor(req));
    res.json(result);
  }

  async deleteBulk(req, res) {
    const { ids } = req.body;
    if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids array required' });
    if (!this._requireManageProducts(req, res)) return;
    const result = await this._service.deleteBulk(ids.map(Number), this._actor(req));
    res.json(result);
  }
}

module.exports = ProductController;
