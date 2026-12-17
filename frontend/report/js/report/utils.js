import { valuemap, translationDict } from './configService.js';

const formatters = {
  makeLink: (value, fullPath, extraStuff = {}) => {
    const a = document.createElement('a');
    const url = (extraStuff.prefix || '') + value + (extraStuff.suffix || '');
    const finalHref = extraStuff.href
      ? interpolateString(extraStuff.href, { thisVal: value, PREFIX: extraStuff.prefix || '', SUFFIX: extraStuff.suffix || '' })
      : url;
    a.href = finalHref;
    a.target = '_blank';
    a.textContent = extraStuff.text || value;
    return a;
  },

  round: (value, fullPath, extraStuff = {}) => {
    const span = document.createElement('span');
    const digits = extraStuff.digits ?? 0;
    span.textContent = Number(value).toFixed(digits);
    return span;
  },

  formatDate: (value) => {
    const span = document.createElement('span');
    const d = new Date(value);
    span.textContent = isNaN(d) ? value : d.toLocaleDateString('sv-SE');
    return span;
  },

  formatDateTime: (value) => {
    const span = document.createElement('span');
    const d = new Date(value);
    span.textContent = isNaN(d) ? value : d.toLocaleString('sv-SE');
    return span;
  },

  currency: (value, fullPath, extraStuff = {}) => {
    const span = document.createElement('span');
    span.className = 'content-value currency-value';
    if (value === null || value === undefined || value === '' || isNaN(Number(value))) {
      span.textContent = value ?? '';
      return span;
    }
    const unit = extraStuff.unit || 'kr';
    span.textContent = `${Number(value).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} ${unit}`;
    return span;
  },

  area: (value, fullPath, extraStuff = {}) => {
    const span = document.createElement('span');
    span.className = 'content-value area-value';
    if (value === null || value === undefined || value === '' || isNaN(Number(value))) {
      span.textContent = value ?? '';
      return span;
    }
    const num = Number(value);
    const unit = extraStuff.unit || 'm²';
    if (unit === 'm²' && num >= 10000) {
      const ha = (num / 10000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
      span.textContent = `${num.toLocaleString('sv-SE')} m² (${ha} ha)`;
    } else {
      span.textContent = `${num.toLocaleString('sv-SE')} ${unit}`;
    }
    return span;
  },

  concat: (value, fullPath, cfg = {}, context = {}) => {
    const sourceObj = context.sourceObj || {};
    const rootData = context.rootData || {};
    const serviceName = context.serviceName || '';
    const sep = cfg.separator ?? ' ';
    const base = (cfg.key || fullPath || '').split('.').slice(0, -1).join('.');

    const tryGet = (f) => {
      if (!f) return undefined;
      let v = getValueByPath(sourceObj, f);
      if (v !== undefined && v !== null) return v;
      if (base) v = getValueByPath(sourceObj, `${base}.${f}`);
      if (v !== undefined && v !== null) return v;
      if (rootData) {
        const absBase = base ? ((serviceName ? serviceName + '.' : '') + base) : '';
        if (absBase) v = getValueByPath(rootData, `${absBase}.${f}`);
        if (v !== undefined && v !== null) return v;
        v = getValueByPath(rootData, f);
        if (v !== undefined && v !== null) return v;
      }
      return undefined;
    };

    const parts = (cfg.fields || []).map(f => tryGet(f)).filter(v => v !== undefined && v !== null && v !== '');
    const span = document.createElement('span');
    span.textContent = parts.join(sep);
    return span;
  },

  template: (value, fullPath, cfg, context = {}) => {
    const span = document.createElement('span');
    span.textContent = interpolateTemplate(cfg.template || '', context);
    return span;
  }
};

function createEl(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') el.className = attrs[k];
    else if (k === 'text') el.textContent = attrs[k];
    else if (k === 'html') el.innerHTML = attrs[k];
    else el.setAttribute(k, attrs[k]);
  }
  for (const c of children) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

const HTML_ALLOWED = new Set(['A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'DIV', 'EM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'I', 'LI', 'OL', 'P', 'PRE', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR', 'U', 'UL']);
const HTML_DROPPED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH']);
const HTML_ATTRS = new Set(['colspan', 'rowspan']);
// Klasser får aldrig kunna träffa rapportens layout (.section, .card, .kpi-card ...): bara html-* och de få som befintliga mallar använder.
const HTML_CLASS = /^(html-[a-z0-9-]+|fullwidth-text-block|content-value|inline-label|inline-value)$/;

function sanitizeHtml(html) {
  if (typeof html !== 'string') return '';
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const clean = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) continue;
      if (child.nodeType !== 1 || HTML_DROPPED.has(child.tagName.toUpperCase())) { child.remove(); continue; }
      clean(child);
      if (!HTML_ALLOWED.has(child.tagName)) { child.replaceWith(...child.childNodes); continue; }
      for (const a of [...child.attributes]) {
        if (a.name === 'class') {
          const kept = [...child.classList].filter(c => HTML_CLASS.test(c));
          if (kept.length) child.className = kept.join(' '); else child.removeAttribute('class');
        } else if (!HTML_ATTRS.has(a.name) && !(child.tagName === 'A' && a.name === 'href')) {
          child.removeAttribute(a.name);
        }
      }
      if (child.tagName === 'A') {
        if (/^(https?:|mailto:|tel:)/i.test(child.getAttribute('href') || '')) {
          child.target = '_blank';
          child.rel = 'noopener noreferrer';
        } else {
          child.removeAttribute('href');
        }
      }
    }
  };
  clean(body);
  return body.innerHTML;
}

function isRestrictedValue(v) {
  if (typeof v !== 'string') return false;
  const s = v.toLowerCase();
  return s.includes('åtkomst begränsad') || s.includes('dolda historiska') || s.includes('restricted');
}

function getContentEl(inputVal, fullPath, cfg = {}, context = {}) {
  let value = inputVal;
  if (cfg && cfg.formatter && formatters[cfg.formatter]) return formatters[cfg.formatter](value, fullPath, cfg, context);
  if (cfg && cfg.type === 'currency') return formatters.currency(value, fullPath, cfg, context);
  if (cfg && cfg.type === 'area') return formatters.area(value, fullPath, cfg, context);

  let extraStuff = matchKeyWithWildcard(fullPath, valuemap);
  if (extraStuff && extraStuff.formatter && formatters[extraStuff.formatter]) return formatters[extraStuff.formatter](value, fullPath, extraStuff, context);

  if (value === null || value === undefined || value === '') return document.createElement('span');

  if (extraStuff) {
    if ((value || value === 0) && extraStuff.unit && !isRestrictedValue(value)) value = `${value} ${extraStuff.unit}`;
    if (extraStuff.href) {
      const result = interpolateString(extraStuff.href, { CONSTANTS: valuemap.CONSTANTS, thisVal: value });
      const a = document.createElement('a');
      a.target = "_blank";
      a.href = result;
      a.textContent = value;
      return a;
    }
  }

  const span = document.createElement('span');
  span.className = 'content-value';
  if (typeof value === 'boolean') span.textContent = value ? 'Ja' : 'Nej';
  else if (typeof value === 'number') {
    span.textContent = (cfg && (cfg.type === 'text' || cfg.type === 'string'))
      ? String(value)
      : (isNumeric(value) ? value.toLocaleString('sv-SE') : String(value));
  } else if (typeof value === 'string') {
    if (value.includes('\n')) span.style.whiteSpace = 'pre-line';
    span.textContent = value;
  } else if (Array.isArray(value)) {
    const ul = document.createElement('ul');
    value.forEach(v => ul.appendChild(createEl('li', {}, getContentEl(v, fullPath, cfg, context))));
    return ul;
  } else if (typeof value === 'object') {
    const dl = createEl('dl');
    for (const [k, v] of Object.entries(value)) {
      dl.appendChild(createEl('dt', { text: translate(k) }));
      dl.appendChild(createEl('dd', {}, getContentEl(v, `${fullPath}.${k}`, cfg, context)));
    }
    return dl;
  }

  if (cfg && cfg.unit && (value || value === 0) && !isRestrictedValue(value)) {
    const unitSpan = document.createElement('span');
    unitSpan.className = 'field-unit';
    unitSpan.textContent = ` ${cfg.unit}`;
    span.appendChild(unitSpan);
  }

  return span;
}

function getValueByPath(obj, path) {
  if (!path) return undefined;
  if (path.includes('__proto__') || path.includes('constructor') || path.includes('prototype')) {
    return undefined;
  }
  return path.split('.').reduce((acc, key) => {
    if (acc === null || acc === undefined || typeof acc !== 'object') {
      return undefined;
    }
    return Object.prototype.hasOwnProperty.call(acc, key) ? acc[key] : undefined;
  }, obj);
}

function resolveScopeValue(path, context = {}) {
  if (!path) return undefined;
  path = path.trim();
  const { sourceObj = {}, rootData = {}, serviceName = '' } = context;

  let val = getValueByPath(sourceObj, path);
  if (val !== undefined && val !== null) return val;

  if (path.includes('.')) {
    const parts = path.split('.');
    for (let i = 1; i < parts.length; i++) {
      const sub = parts.slice(i).join('.');
      val = getValueByPath(sourceObj, sub);
      if (val !== undefined && val !== null) return val;
    }
  }

  if (serviceName && rootData && rootData[serviceName]) {
    val = getValueByPath(rootData[serviceName], path);
    if (val !== undefined && val !== null) return val;
  }

  if (rootData) {
    val = getValueByPath(rootData, path);
    if (val !== undefined && val !== null) return val;
  }

  return undefined;
}

function evaluateExpression(exprStr, context = {}) {
  if (!exprStr) return '';
  exprStr = exprStr.trim();

  const pipeSegments = exprStr.split(/\s*(?<!\|)\|(?!\|)\s*/);
  const mainExpr = pipeSegments[0].trim();
  const pipes = pipeSegments.slice(1);

  let result;

  try {
    if (/constructor|prototype|__proto__|import|process|window|document/i.test(mainExpr)) {
      throw new Error('Disallowed identifier in expression');
    }

    const { sourceObj = {}, rootData = {}, serviceName = '' } = context;
    const currentServiceData = (serviceName && rootData && rootData[serviceName]) ? rootData[serviceName] : {};

    const sandbox = new Proxy({}, {
      has: (target, prop) => {
        if (typeof prop === 'symbol') return false;
        return true;
      },
      get: (target, prop) => {
        if (typeof prop === 'symbol') return undefined;
        if (['Math', 'Number', 'String', 'Boolean', 'Date', 'Array', 'JSON', 'parseInt', 'parseFloat'].includes(prop)) {
          return globalThis[prop] ?? (typeof window !== 'undefined' ? window[prop] : undefined);
        }
        if (prop === 'undefined') return undefined;
        if (prop === 'null') return null;
        if (prop === 'true') return true;
        if (prop === 'false') return false;

        if (sourceObj && prop in sourceObj && sourceObj[prop] !== undefined) return sourceObj[prop];
        if (currentServiceData && prop in currentServiceData && currentServiceData[prop] !== undefined) return currentServiceData[prop];
        if (rootData && prop in rootData && rootData[prop] !== undefined) return rootData[prop];

        return undefined;
      }
    });

    const evaluator = new Function('sandbox', `with(sandbox) { return (${mainExpr}); }`);
    result = evaluator(sandbox);
  } catch (e) {
    if (mainExpr.includes('||') || mainExpr.includes('??')) {
      const parts = mainExpr.split(/\|\||\?\?/).map(p => p.trim());
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if ((part.startsWith('"') && part.endsWith('"')) || (part.startsWith("'") && part.endsWith("'"))) {
          result = part.slice(1, -1);
          break;
        }
        if (isNumeric(part)) {
          result = Number(part);
          break;
        }
        if (part === 'true') { result = true; break; }
        if (part === 'false') { result = false; break; }

        const val = resolveScopeValue(part, context);
        if (val !== undefined && val !== null && val !== '') {
          result = val;
          break;
        }
        if (i === parts.length - 1) {
          result = val ?? '';
        }
      }
    } else {
      const cmpMatch = mainExpr.match(/^(.+?)\s*(===|==|!==|!=|>=|<=|>|<)\s*(.+)$/);
      if (cmpMatch) {
        const leftVal = evaluateExpression(cmpMatch[1], context);
        const op = cmpMatch[2];
        const rawRight = cmpMatch[3].trim();
        let rightVal = rawRight;
        if (isNumeric(rawRight)) rightVal = Number(rawRight);
        else if (rawRight === 'true') rightVal = true;
        else if (rawRight === 'false') rightVal = false;
        else if (rawRight === 'null') rightVal = null;
        else if ((rawRight.startsWith('"') && rawRight.endsWith('"')) || (rawRight.startsWith("'") && rawRight.endsWith("'"))) {
          rightVal = rawRight.slice(1, -1);
        } else {
          rightVal = resolveScopeValue(rawRight, context);
        }

        const numLeft = isNumeric(leftVal) ? Number(leftVal) : leftVal;
        const numRight = isNumeric(rightVal) ? Number(rightVal) : rightVal;

        switch (op) {
          case '>': result = numLeft > numRight; break;
          case '<': result = numLeft < numRight; break;
          case '>=': result = numLeft >= numRight; break;
          case '<=': result = numLeft <= numRight; break;
          case '==':
          case '===': result = numLeft === numRight; break;
          case '!=':
          case '!==': result = numLeft !== numRight; break;
          default: result = false;
        }
      } else {
        result = resolveScopeValue(mainExpr, context);
      }
    }
  }

  if (result === undefined || result === null) {
    result = '';
  }

  for (const pipe of pipes) {
    const trimmedPipe = pipe.trim();
    if (!trimmedPipe) continue;
    const [pipeName, ...args] = trimmedPipe.split(/[:\s]+/);
    if (pipeName === 'formatDate') {
      const d = new Date(result);
      result = isNaN(d) ? result : d.toLocaleDateString('sv-SE');
    } else if (pipeName === 'formatDateTime') {
      const d = new Date(result);
      result = isNaN(d) ? result : d.toLocaleString('sv-SE');
    } else if (pipeName === 'round') {
      const digits = args[0] ? parseInt(args[0], 10) : 0;
      result = isNumeric(result) ? Number(result).toFixed(digits) : result;
    } else if (pipeName === 'number') {
      result = isNumeric(result) ? Number(result).toLocaleString('sv-SE') : result;
    } else if (pipeName === 'currency') {
      result = isNumeric(result) ? `${Number(result).toLocaleString('sv-SE', { maximumFractionDigits: 0 })} kr` : result;
    } else if (pipeName === 'area') {
      const num = Number(result);
      if (isNumeric(result) && num >= 10000) {
        const ha = (num / 10000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
        result = `${num.toLocaleString('sv-SE')} m² (${ha} ha)`;
      } else {
        result = isNumeric(result) ? `${num.toLocaleString('sv-SE')} m²` : result;
      }
    } else if (pipeName === 'upper') {
      result = String(result).toUpperCase();
    } else if (pipeName === 'lower') {
      result = String(result).toLowerCase();
    }
  }

  return result;
}

function interpolateTemplate(templateStr, context = {}) {
  if (typeof templateStr !== 'string') return '';
  return templateStr
    .replace(/\{\{\s*([\s\S]*?)\s*\}\}/g, (_, expr) => {
      return evaluateExpression(expr, context);
    })
    .replace(/\{([^{}]+)\}/g, (_, expr) => {
      return evaluateExpression(expr, context);
    });
}

function interpolateString(template, context = {}) {
  return interpolateTemplate(template, context);
}

function isNumeric(n) {
  return !isNaN(parseFloat(n)) && isFinite(n);
}

function matchKeyWithWildcard(inputString, object) {
  for (const key in object) {
    const regexPattern = '^' + key.split('.').map(part => part === '*' ? '[^.]+' : part).join('\\.') + '$';
    const regex = new RegExp(regexPattern);
    if (regex.test(inputString)) return object[key];
  }
  return null;
}

function translate(key) {
  if (!key) return '';
  return translationDict[key.split('.').pop()] || key;
}

function evaluateCondition(conditionStr, context = {}) {
  if (!conditionStr || typeof conditionStr !== 'string') return true;
  const trimmed = conditionStr.trim();
  if (!trimmed) return true;

  try {
    const val = evaluateExpression(trimmed, context);
    return Boolean(val);
  } catch (e) {
    console.warn(`Could not evaluate condition: ${conditionStr}`, e);
    return true;
  }
}

export { formatters, interpolateString, interpolateTemplate, evaluateExpression, evaluateCondition, isNumeric, isRestrictedValue, matchKeyWithWildcard, translate, createEl, getContentEl, getValueByPath, resolveScopeValue, sanitizeHtml };

