const fs = require('fs');
const path = require('path');

const RETRYABLE_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function ensureParentDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function isRetryable(err) {
  return !!(err && RETRYABLE_CODES.has(err.code));
}

function sleepSync(ms) {
  if (!ms || ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function delay(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function cleanupTmpSync(tmpPath) {
  try {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  } catch (err) {
    if (!isRetryable(err)) throw err;
  }
}

async function cleanupTmp(tmpPath) {
  try {
    await fs.promises.unlink(tmpPath);
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }
}

function renameWithRetrySync(tmpPath, finalPath, options) {
  var retries = options && typeof options.retries === 'number' ? options.retries : 8;
  var retryDelayMs = options && typeof options.retryDelayMs === 'number' ? options.retryDelayMs : 35;
  var lastErr = null;
  for (var attempt = 0; attempt <= retries; attempt++) {
    try {
      fs.renameSync(tmpPath, finalPath);
      return;
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err) || attempt === retries) throw err;
      sleepSync(retryDelayMs * (attempt + 1));
    }
  }
  throw lastErr;
}

async function renameWithRetry(tmpPath, finalPath, options) {
  var retries = options && typeof options.retries === 'number' ? options.retries : 8;
  var retryDelayMs = options && typeof options.retryDelayMs === 'number' ? options.retryDelayMs : 35;
  for (var attempt = 0; attempt <= retries; attempt++) {
    try {
      await fs.promises.rename(tmpPath, finalPath);
      return;
    } catch (err) {
      if (!isRetryable(err) || attempt === retries) throw err;
      await delay(retryDelayMs * (attempt + 1));
    }
  }
}

function writeTextAtomicSync(filePath, content, options) {
  var opts = options || {};
  var tmpPath = opts.tmpPath || (filePath + '.tmp');
  ensureParentDir(filePath);
  cleanupTmpSync(tmpPath);

  var fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeFileSync(fd, content, { encoding: opts.encoding || 'utf8' });
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }

  renameWithRetrySync(tmpPath, filePath, opts);
}

async function writeTextAtomic(filePath, content, options) {
  var opts = options || {};
  var tmpPath = opts.tmpPath || (filePath + '.tmp');
  ensureParentDir(filePath);
  await cleanupTmp(tmpPath);

  var handle = await fs.promises.open(tmpPath, 'w');
  try {
    await handle.writeFile(content, { encoding: opts.encoding || 'utf8' });
    await handle.sync();
  } finally {
    await handle.close();
  }

  await renameWithRetry(tmpPath, filePath, opts);
}

function writeJsonAtomicSync(filePath, value, options) {
  writeTextAtomicSync(filePath, JSON.stringify(value, null, 2), options);
}

async function writeJsonAtomic(filePath, value, options) {
  await writeTextAtomic(filePath, JSON.stringify(value, null, 2), options);
}

module.exports = {
  writeTextAtomicSync: writeTextAtomicSync,
  writeTextAtomic: writeTextAtomic,
  writeJsonAtomicSync: writeJsonAtomicSync,
  writeJsonAtomic: writeJsonAtomic
};
