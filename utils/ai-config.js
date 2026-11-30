const runtimeConfig = require('./runtime-config')

/**
 * AI 相关公开配置（仅存可公开的接口地址，禁止写入任何 API Key）。
 * 统一走 runtime-config，兼容同学 D / E 两套字段命名。
 */
const coachApiUrl = runtimeConfig.getEndpoint('aiCoachApi')
const nutritionApiUrl = runtimeConfig.getEndpoint('nutritionEstimateApi')
const poseWsUrl = runtimeConfig.getEndpoint('poseSocket')

module.exports = {
  // E 字段
  coachApiUrl,
  nutritionApiUrl,
  poseWsUrl,
  coachTimeoutMs: 60000,
  coachUseLocalFallback: true,
  nutritionTimeoutMs: 20000,
  nutritionUseLocalFallback: true,

  // D 字段
  deepseek: {
    apiUrl: 'https://api.deepseek.com/chat/completions',
    apiKey: '',
    model: 'deepseek-chat',
    timeoutMs: 45000,
  },
  nutritionEstimateApi: nutritionApiUrl,
  allowDirectDeepseek: false,
  useLocalFallback: true,
  useLocalMock: true,
}
