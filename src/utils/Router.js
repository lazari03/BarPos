/* ===================================================================
   Router — Lightweight HTTP router for Node.js http module
   Maps METHOD + URL pattern → handler function
   =================================================================== */

class Router {
  constructor() {
    this._routes = [];
  }

  /** Register a route: router.add('GET', '/products/:id', handler) */
  add(method, pattern, handler) {
    const { regex, paramNames } = this._compilePattern(pattern);
    this._routes.push({ method: method.toUpperCase(), regex, paramNames, handler });
    return this;
  }

  get(pattern, handler) { return this.add('GET', pattern, handler); }
  post(pattern, handler) { return this.add('POST', pattern, handler); }
  put(pattern, handler) { return this.add('PUT', pattern, handler); }
  delete(pattern, handler) { return this.add('DELETE', pattern, handler); }

  /** Match a request → { handler, params } or null */
  match(method, url) {
    // Strip query string
    const path = url.split('?')[0];
    for (const route of this._routes) {
      if (route.method !== method.toUpperCase()) continue;
      const m = path.match(route.regex);
      if (m) {
        const params = {};
        route.paramNames.forEach((name, i) => {
          params[name] = decodeURIComponent(m[i + 1]);
        });
        return { handler: route.handler, params };
      }
    }
    return null;
  }

  /** Compile '/products/:id' → { regex, paramNames } */
  _compilePattern(pattern) {
    const paramNames = [];
    const parts = pattern.split('/').map(part => {
      if (part.startsWith(':')) {
        paramNames.push(part.slice(1));
        return '([^/]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
    return {
      regex: new RegExp('^' + parts.join('/') + '$'),
      paramNames
    };
  }
}

module.exports = Router;
