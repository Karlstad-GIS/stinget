const express = require('express');
const { setOptions } = require('./conf/loader');
const { authenticateToken, optionalAuthenticateToken } = require('./auth/ldapAuth');

const registrydata = require('./registrydata');
const serviceExport = require('./serviceexport');
const me = require('./me');
const { registerService, isAdapterEnabled, initDefaultServices } = require('./services/registry');
const { registerResolver } = require('./resolvers');
const { createGatedService } = require('./utils/gatingHelper');

let iipaxDownload = null;
let createIipaxArchiveService = null;
try {
  iipaxDownload = require('./services/iipax/download');
  createIipaxArchiveService = require('./services/iipax').createIipaxArchiveService;
} catch (err) {
  // iipax archive-adaptern är valfri
}

function buildRouter(options) {
  if (options && typeof options === 'object') {
    setOptions(options);
  }
  initDefaultServices({ force: true });

  const router = express.Router();

  router.all('/registrydata', optionalAuthenticateToken, registrydata);
  router.post('/serviceexport', authenticateToken, serviceExport);
  router.all('/serviceexport/befolkning', (req, res, next) => {
    req.exportService = 'befolkning';
    next();
  }, serviceExport);
  router.all('/serviceexport/fastighet', (req, res, next) => {
    req.exportService = 'fastighet';
    next();
  }, serviceExport);

  if (isAdapterEnabled('iipax') && iipaxDownload) {
    router.get('/iipax/fil/:token', iipaxDownload);
  }

  router.all('/me', authenticateToken, me);

  router.meHandler = [authenticateToken, me];
  return router;
}

let defaultRouter = null;
function getDefaultRouter() {
  if (!defaultRouter) {
    defaultRouter = buildRouter();
  }
  return defaultRouter;
}

function stinget(optionsOrReq, res, next) {
  if (optionsOrReq && optionsOrReq.method && res && typeof next === 'function') {
    return getDefaultRouter()(optionsOrReq, res, next);
  }
  return buildRouter(optionsOrReq);
}

stinget.create = buildRouter;
stinget.meHandler = [authenticateToken, me];
stinget.registerService = registerService;
stinget.registerResolver = registerResolver;
stinget.registerExport = serviceExport.registerExport;
stinget.createGatedService = createGatedService;
if (createIipaxArchiveService) {
  stinget.createIipaxArchiveService = createIipaxArchiveService;
}

module.exports = stinget;
