// 兼容旧引用：统一转发到 utils/ai-config.js（密钥绝不放在此文件）
const aiConfig = require('../../utils/ai-config')

module.exports = {
  apiUrl: aiConfig.coachApiUrl,
  requestTimeoutMs: aiConfig.coachTimeoutMs,
  useLocalFallback: aiConfig.coachUseLocalFallback,
}
