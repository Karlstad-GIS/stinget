const fs = require('fs');
const path = require('path');

// Läs in lokal .env-fil om dotenv finns installerat
try {
  const dotenvPath = path.resolve(__dirname, '../.env');
  if (fs.existsSync(dotenvPath)) {
    require('dotenv').config({ path: dotenvPath });
  } else {
    require('dotenv').config();
  }
} catch (e) {
  // dotenv är valfritt
}

function resolvePath(targetPath) {
  if (!targetPath) return null;
  return path.isAbsolute(targetPath) ? targetPath : path.resolve(process.cwd(), targetPath);
}

function loadConfigFile(filePath) {
  const resolved = resolvePath(filePath);
  if (!resolved || !fs.existsSync(resolved)) {
    throw new Error(`Stinget config file not found: ${filePath}`);
  }
  if (resolved.endsWith('.json')) {
    let raw = fs.readFileSync(resolved, 'utf8');
    raw = raw.replace(/\$\{([^}]+)\}/g, (_, key) => process.env[key] !== undefined ? process.env[key] : '');
    return JSON.parse(raw);
  }
  return require(resolved);
}

let cachedConfig = null;
let cachedDbConfig = null;

function getConfig(options = {}) {
  if (cachedConfig) return cachedConfig;

  let config = {};

  if (options && typeof options === 'object') {
    if (options.configPath) {
      config = loadConfigFile(options.configPath);
    } else if (Object.keys(options).length > 0 && !options.dbConfigPath) {
      config = { ...options };
    }
  }

  if (Object.keys(config).length === 0 && process.env.STINGET_CONFIG_PATH) {
    config = loadConfigFile(process.env.STINGET_CONFIG_PATH);
  }

  if (Object.keys(config).length === 0) {
    try {
      config = require('./config');
    } catch (e) {
      try {
        config = require('../../../conf/config');
      } catch (e2) {
        config = {};
      }
    }
  }

  cachedConfig = config;
  return config;
}

function getDbConfig(options = {}) {
  if (cachedDbConfig) return cachedDbConfig;

  let dbConfig = {};

  if (options && typeof options === 'object') {
    if (options.dbConfigPath) {
      dbConfig = loadConfigFile(options.dbConfigPath);
    } else if (options.connectors || options.db) {
      dbConfig = options.db || options;
    }
  }

  if (Object.keys(dbConfig).length === 0 && process.env.STINGET_DBCONFIG_PATH) {
    dbConfig = loadConfigFile(process.env.STINGET_DBCONFIG_PATH);
  }

  if (Object.keys(dbConfig).length === 0) {
    try {
      dbConfig = require('./dbconfig');
    } catch (e) {
      try {
        dbConfig = require('../../../conf/dbconfig');
      } catch (e2) {
        dbConfig = {};
      }
    }
  }

  cachedDbConfig = dbConfig;
  return dbConfig;
}

function setOptions(options) {
  cachedConfig = null;
  cachedDbConfig = null;
  getConfig(options);
  getDbConfig(options);
}

function getConfigDir(options = {}) {
  if (options && options.configDir) {
    return resolvePath(options.configDir);
  }
  if (process.env.STINGET_CONFIG_DIR) {
    return resolvePath(process.env.STINGET_CONFIG_DIR);
  }
  return path.resolve(__dirname, '../config');
}

function getGatingConfigPath(filename, options = {}) {
  return path.resolve(getConfigDir(options), filename);
}

module.exports = {
  getConfig,
  getDbConfig,
  getConfigDir,
  getGatingConfigPath,
  setOptions
};
