/* ===================================================================
   FiscalizationService — Backend proxy to easyPos Local API
   Docs: https://easypos.al/api/easypos
   =================================================================== */

const https   = require('https');
const http    = require('http');

// VAT rate (%) → easyPos vatCode
const VAT_CODE_MAP = { 0: 'A', 20: 'B', 10: 'D', 6: 'E' };

// BarPOS payMethod → easyPos payment type
const PAYMENT_TYPE_MAP = {
  cash:    'CASH',
  card:    'CARD',
  check:   'CHECK',
  account: 'ACCOUNT',
  other:   'OTHER'
};

class FiscalizationService {
  /**
   * @param {import('../repositories/SettingsRepository')} [settingsRepo]
   */
  constructor(settingsRepo) {
    this._settingsRepo = settingsRepo || null;
  }

  async getConfig() {
    // Env vars take priority over DB-stored config
    const envUrl  = process.env.EASYPOS_URL  ? String(process.env.EASYPOS_URL).trim()  : '';
    const envAuth = process.env.EASYPOS_AUTH ? String(process.env.EASYPOS_AUTH).trim() : '';
    if (envUrl && envAuth) {
      return { url: envUrl, auth: envAuth, configured: true, source: 'env' };
    }
    if (this._settingsRepo) {
      const cfg = await this._settingsRepo.getFiscalConfig();
      return { url: cfg.url || '', auth: cfg.auth || '', configured: !!(cfg.url && cfg.auth), source: 'db' };
    }
    const Settings = require('../models/Settings');
    const row = await Settings.findOne({ where: { id: 1 } });
    return {
      url:        row ? (row.fiscalUrl  || '') : '',
      auth:       row ? (row.fiscalAuth || '') : '',
      configured: !!(row && row.fiscalUrl && row.fiscalAuth),
      source: 'db'
    };
  }

  async saveConfig(url, auth) {
    const trimUrl = String(url || '').trim().replace(/\/$/, '');
    const trimAuth = String(auth || '').trim();
    if (this._settingsRepo) {
      await this._settingsRepo.ensureRow();
      const patch = { fiscalUrl: trimUrl };
      if (trimAuth) patch.fiscalAuth = trimAuth;
      await this._settingsRepo.patch(patch);
      return;
    }
    // Fallback: direct model access
    const Settings = require('../models/Settings');
    const crypto = require('crypto');
    const { hashPassword } = require('../utils/PasswordCrypto');
    let row = await Settings.findOne({ where: { id: 1 } });
    if (!row) {
      const envPass = String(process.env.BARPOS_INITIAL_ADMIN_PASSWORD || '').trim();
      const bootstrapPass = envPass.length >= 8
        ? envPass
        : crypto.randomBytes(12).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
      row = await Settings.create({ id: 1, adminPassHash: hashPassword(bootstrapPass) });
      console.warn('[SECURITY] Settings row created with secure admin hash. Rotate admin password after bootstrap.');
    }
    const updates = { fiscalUrl: trimUrl };
    if (trimAuth) updates.fiscalAuth = trimAuth;
    await row.update(updates);
  }

  async testConnection() {
    const cfg = await this.getConfig();
    if (!cfg.url) return { ok: false, error: 'URL not configured' };
    try {
      const result = await this._httpGet(cfg.url + '/v1', cfg.auth);
      return { ok: true, data: result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async proxyInvoice(invoicePayload) {
    const cfg = await this.getConfig();

    if (!cfg.url || !cfg.auth) {
      return { status: 1, notConfigured: true, error: 'easyPos URL/Auth not configured. Set them in Cilësimet → Fiskalizimi.' };
    }

    const articles = (invoicePayload.items || [])
      .map((item, i) => {
        const vatRate = Number(item.vatRate != null ? item.vatRate : 20);
        const vatCode = VAT_CODE_MAP[vatRate] || 'B';
        return {
          articleId: 'ITEM' + String(i + 1).padStart(3, '0'),
          vatCode,
          name:   String(item.name || 'Artikull').substring(0, 100),
          soldIn: 'cope',
          price:  Math.round(Number(item.unitPriceLek || 0)),
          units:  Math.max(1, Number(item.qty || 1))
        };
      })
      .filter(a => a.price > 0 && a.units > 0);

    if (articles.length === 0) {
      return { status: 1, error: 'No billable articles in the invoice.' };
    }

    const payMethod = String(invoicePayload.paymentMethod || 'cash').toLowerCase();
    const payType   = PAYMENT_TYPE_MAP[payMethod] || 'CASH';

    const body = JSON.stringify({
      app:      'BarPOS',
      articles,
      payment:  { type: payType }
    });

    try {
      const result = await this._httpPost(cfg.url + '/v1/invoices/new', cfg.auth, body);
      if (result && result.status === 0 && result.response) {
        return {
          status:             0,
          fiscalizationCode:  result.response.nslf,
          nslf:               result.response.nslf,
          nivf:               result.response.nivf,
          link:               result.response.link,
          text:               result.response.text
        };
      }
      const errText = (result && result.response && result.response.text) || 'easyPos returned an error.';
      return { status: 1, error: errText };
    } catch (err) {
      return { status: 1, error: err.message || 'Network error calling easyPos.' };
    }
  }

  /* ── HTTP helpers ──────────────────────────────────────────────── */

  _httpGet(url, auth) {
    return new Promise((resolve, reject) => {
      const parsed  = new URL(url);
      const isHttps = parsed.protocol === 'https:';
      const lib     = isHttps ? https : http;
      const options = {
        hostname: parsed.hostname,
        port:     parsed.port || (isHttps ? 443 : 80),
        path:     parsed.pathname + (parsed.search || ''),
        method:   'GET',
        headers:  { 'Authorization': auth }
      };
      const req = lib.request(options, res => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch (e) { resolve({ raw: data }); }
        });
      });
      req.on('error', reject);
      req.setTimeout(8000, () => { req.destroy(); reject(new Error('Connection timeout')); });
      req.end();
    });
  }

  _httpPost(url, auth, body) {
    return new Promise((resolve, reject) => {
      const parsed  = new URL(url);
      const isHttps = parsed.protocol === 'https:';
      const lib     = isHttps ? https : http;
      const options = {
        hostname: parsed.hostname,
        port:     parsed.port || (isHttps ? 443 : 80),
        path:     parsed.pathname,
        method:   'POST',
        headers:  {
          'Content-Type':   'application/json',
          'Authorization':  auth,
          'Content-Length': Buffer.byteLength(body)
        }
      };
      const req = lib.request(options, res => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch (e) { reject(new Error('Invalid JSON from easyPos: ' + data.substring(0, 200))); }
        });
      });
      req.on('error', reject);
      req.setTimeout(15000, () => { req.destroy(); reject(new Error('Connection timeout')); });
      req.write(body);
      req.end();
    });
  }
}

module.exports = FiscalizationService;
