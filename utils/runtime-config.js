const localConfig = require('./runtime-config.overrides')

// 发布前：1) 填好 productionBase  2) 把 runtime-config.overrides.js 中 ENV 改为 'production'
const ENV = localConfig.ENV || 'development'
const PRODUCTION_BASE = localConfig.productionBase || 'https://api.your-domain.com'

function toWebSocketUrl(httpBase) {
  return httpBase.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://')
}

function buildProductionEndpoints(base) {
  const apiBase = String(base || '').replace(/\/$/, '')
  return {
    apiBase,
    aiCoachApi: `${apiBase}/api/chat`,
    nutritionEstimateApi: `${apiBase}/api/nutrition/estimate`,
    loginApi: `${apiBase}/api/auth/login`,
    poseSocket: `${toWebSocketUrl(apiBase)}/ws/pose`,
  }
}

const endpoints = {
  development: {
    apiBase: 'http://127.0.0.1:8787',
    aiCoachApi: 'http://127.0.0.1:8787/api/chat',
    nutritionEstimateApi: 'http://127.0.0.1:8787/api/nutrition/estimate',
    loginApi: 'http://127.0.0.1:8787/api/auth/login',
    poseSocket: 'ws://127.0.0.1:8000/ws/pose',
  },
  production: buildProductionEndpoints(PRODUCTION_BASE),
}

function getEndpoint(name) {
  const envEndpoints = endpoints[ENV] || endpoints.development
  return envEndpoints[name] || ''
}

function isDevelopment() {
  return ENV === 'development'
}

function isProduction() {
  return ENV === 'production'
}

function isProductionReady() {
  const prod = endpoints.production
  return !!(prod.aiCoachApi && prod.loginApi && prod.poseSocket && PRODUCTION_BASE.includes('.'))
}

function getEnvSummary() {
  return {
    env: ENV,
    apiBase: getEndpoint('apiBase'),
    productionReady: isProductionReady(),
  }
}

module.exports = {
  ENV,
  PRODUCTION_BASE,
  endpoints,
  getEndpoint,
  getEnvSummary,
  isDevelopment,
  isProduction,
  isProductionReady,
}
