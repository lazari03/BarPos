/* ===================================================================
   ProductController — HTTP handler for /products endpoints
   Single Responsibility: parse HTTP, delegate to ProductService
   =================================================================== */

class ProductController {
  /** @param {import('../services/ProductService')} service */
  constructor(service) {
    this._service = service;
  }

  /** GET /products */
  getAll(req, res) {
    const products = this._service.getAll();
    res.json(products);
  }

  /** GET /products/:id */
  getById(req, res) {
    const id = parseInt(req.params.id);
    const product = this._service.getById(id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  }

  /** POST /products */
  create(req, res) {
    const { name, cat, price, user } = req.body;
    if (!name || !price) return res.status(400).json({ error: 'name and price required' });
    const product = this._service.create({ name, cat, price, user });
    res.status(201).json(product);
  }

  /** PUT /products/:id */
  update(req, res) {
    const id = parseInt(req.params.id);
    const product = this._service.update(id, req.body);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  }

  /** DELETE /products/:id */
  delete(req, res) {
    const id = parseInt(req.params.id);
    const ok = this._service.delete(id, req.body.user);
    if (!ok) return res.status(404).json({ error: 'Product not found' });
    res.json({ ok: true });
  }

  /** POST /products/import — UPSERT logic */
  import(req, res) {
    const { products, user } = req.body;
    if (!Array.isArray(products)) return res.status(400).json({ error: 'products array required' });
    const result = this._service.importProducts(products, user);
    res.json(result);
  }

  /** DELETE /products/bulk */
  deleteBulk(req, res) {
    const { ids, user } = req.body;
    if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids array required' });
    const result = this._service.deleteBulk(ids.map(Number), user);
    res.json(result);
  }
}

module.exports = ProductController;
