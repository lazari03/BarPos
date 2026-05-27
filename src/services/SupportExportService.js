const fs = require('fs');
const os = require('os');
const path = require('path');

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return null;
  }
}

function readText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return '';
  }
}

function tailText(filePath, maxBytes, maxLines) {
  const raw = readText(filePath);
  if (!raw) return '';
  const clipped = raw.slice(-Math.max(1024, Number(maxBytes || 65536)));
  return clipped.split(/\r?\n/)
    .slice(-Math.max(20, Number(maxLines || 120)))
    .join('\n');
}

function fileState(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return {
      exists: true,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString()
    };
  } catch (err) {
    return { exists: false };
  }
}

const Product = require('../models/Product');
const User = require('../models/User');
const Order = require('../models/Order');
const EodReport = require('../models/EodReport');

class SupportExportService {
  constructor(options) {
    const opts = options || {};
    this._root = opts.rootPath;
    this._sync = opts.syncService;
    this._runtimeDir = path.join(this._root, 'runtime');
    this._logDir = path.join(this._runtimeDir, 'logs');
    this._pkgFile = path.join(this._root, 'package.json');
  }

  _packageMeta() {
    const pkg = readJson(this._pkgFile) || {};
    return {
      name: pkg.name || 'barpos',
      version: pkg.version || '0.0.0'
    };
  }

  async _dataSummary() {
    const { Op } = require('sequelize');
    const [products, users, orders, eodReports] = await Promise.all([
      Product.count(),
      User.count({ where: { role: { [Op.ne]: 'admin' } } }),
      Order.count(),
      EodReport.count()
    ]);
    return {
      products,
      staff: users,
      orders,
      eodReports
    };
  }

  _runtimeMeta() {
    const ngrokUrlFile = path.join(this._runtimeDir, 'ngrok-url.txt');
    return {
      files: {
        runtime: fileState(this._runtimeDir),
        serverOut: fileState(path.join(this._logDir, 'server.out.log')),
        serverErr: fileState(path.join(this._logDir, 'server.err.log')),
        ngrokOut: fileState(path.join(this._logDir, 'ngrok.out.log')),
        ngrokErr: fileState(path.join(this._logDir, 'ngrok.err.log')),
        supervisor: fileState(path.join(this._logDir, 'supervisor.log')),
        serverPid: fileState(path.join(this._runtimeDir, 'barpos-server.pid')),
        ngrokPid: fileState(path.join(this._runtimeDir, 'ngrok.pid')),
        supervisorPid: fileState(path.join(this._runtimeDir, 'supervisor.pid'))
      },
      ngrokUrl: readText(ngrokUrlFile).trim() || '',
      logs: {
        serverOut: tailText(path.join(this._logDir, 'server.out.log')),
        serverErr: tailText(path.join(this._logDir, 'server.err.log')),
        ngrokOut: tailText(path.join(this._logDir, 'ngrok.out.log')),
        ngrokErr: tailText(path.join(this._logDir, 'ngrok.err.log')),
        supervisor: tailText(path.join(this._logDir, 'supervisor.log'))
      }
    };
  }

  async createExport() {
    const pkg = this._packageMeta();
    const now = new Date();
    const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return {
      filename: 'Bar_POS_Diagnostics_' + stamp + '.json',
      payload: {
        meta: {
          format: 'barpos-support-export',
          createdAt: now.toISOString(),
          appName: pkg.name,
          appVersion: pkg.version
        },
        system: {
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          hostname: os.hostname(),
          pid: process.pid,
          uptimeSeconds: Math.round(process.uptime()),
          cwd: this._root
        },
        data: await this._dataSummary(),
        runtime: this._runtimeMeta()
      }
    };
  }
}

module.exports = SupportExportService;
