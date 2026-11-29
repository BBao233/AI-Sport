require('dotenv').config()

const express = require('express')
const { askCoachQuestion, estimateMeal } = require('./deepseek')
const plaza = require('./plaza')

const app = express()
const PORT = Number(process.env.PORT || 8787)

const deepseekConfig = {
  apiKey: process.env.DEEPSEEK_API_KEY || '',
  apiUrl: process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions',
  model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
}

const wxConfig = {
  appId: process.env.WX_APP_ID || '',
  appSecret: process.env.WX_APP_SECRET || '',
  mockLogin: String(process.env.MOCK_LOGIN || 'true') === 'true',
}

let cachedAccessToken = {
  value: '',
  expiresAt: 0,
}

app.use(express.json({ limit: '1mb' }))

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  next()
})

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'ai-sports-server',
    mockLogin: wxConfig.mockLogin,
    deepseekConfigured: !!deepseekConfig.apiKey,
    plaza: true,
  })
})

app.get('/api/activities', (req, res) => {
  res.json({ activities: plaza.listActivities() })
})

app.post('/api/activities/seed', (req, res) => {
  const list = req.body && req.body.activities
  res.json({ activities: plaza.seedActivities(list) })
})

app.post('/api/activities', (req, res) => {
  const activity = req.body && (req.body.activity || req.body)
  const saved = plaza.saveActivity(activity)
  if (!saved) {
    res.status(400).json({ message: '缺少组局数据' })
    return
  }
  res.json({ activity: saved })
})

app.get('/api/rooms/:roomId/messages', (req, res) => {
  res.json({ messages: plaza.listMessages(req.params.roomId) })
})

app.post('/api/rooms/:roomId/messages', (req, res) => {
  const message = req.body && (req.body.message || req.body)
  if (!message || !message.content) {
    res.status(400).json({ message: '缺少消息内容' })
    return
  }
  res.json({ messages: plaza.addMessage(req.params.roomId, message) })
})

app.post('/api/match/join', (req, res) => {
  const result = plaza.joinMatch(req.body || {})
  if (!result) {
    res.status(400).json({ message: '缺少用户' })
    return
  }
  res.json(result)
})

app.get('/api/match/:matchId', (req, res) => {
  res.json(plaza.matchStatus(req.params.matchId))
})

app.post('/api/match/cancel', (req, res) => {
  res.json(plaza.cancelMatch(String((req.body && req.body.matchId) || '')))
})

function ensureDeepseek(res) {
  if (!deepseekConfig.apiKey) {
    res.status(503).json({ message: 'DeepSeek API Key 未配置' })
    return false
  }
  return true
}

app.post('/api/chat', async (req, res) => {
  if (!ensureDeepseek(res)) return

  try {
    const result = await askCoachQuestion(deepseekConfig, req.body && req.body.question)
    res.json(result)
  } catch (error) {
    res.status(500).json({ message: error.message || 'AI 教练请求失败' })
  }
})

app.post('/api/nutrition/estimate', async (req, res) => {
  if (!ensureDeepseek(res)) return

  try {
    const body = req.body || {}
    const meal = body.meal || (body.description
      ? { name: body.description, note: body.description }
      : body)
    const result = await estimateMeal(deepseekConfig, meal)
    res.json(result)
  } catch (error) {
    res.status(500).json({ message: error.message || '营养估算失败' })
  }
})

async function getAccessToken() {
  const now = Date.now()
  if (cachedAccessToken.value && cachedAccessToken.expiresAt > now + 60000) {
    return cachedAccessToken.value
  }

  const url = new URL('https://api.weixin.qq.com/cgi-bin/token')
  url.searchParams.set('grant_type', 'client_credential')
  url.searchParams.set('appid', wxConfig.appId)
  url.searchParams.set('secret', wxConfig.appSecret)

  const response = await fetch(url)
  const data = await response.json()

  if (!data.access_token) {
    throw new Error(data.errmsg || '获取微信 access_token 失败')
  }

  cachedAccessToken = {
    value: data.access_token,
    expiresAt: now + Number(data.expires_in || 7200) * 1000,
  }

  return cachedAccessToken.value
}

async function resolvePhoneNumber(phoneCode) {
  if (wxConfig.mockLogin) {
    const seed = String(phoneCode || Date.now()).replace(/\D/g, '').slice(-8) || '12345678'
    return `138${seed.padStart(8, '0').slice(0, 8)}`
  }

  if (!wxConfig.appId || !wxConfig.appSecret) {
    throw new Error('未配置 WX_APP_ID / WX_APP_SECRET')
  }

  const accessToken = await getAccessToken()
  const response = await fetch(
    `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${accessToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: phoneCode }),
    }
  )

  const data = await response.json()
  const phone = data.phone_info && data.phone_info.phoneNumber

  if (!phone) {
    throw new Error(data.errmsg || '手机号换取失败')
  }

  return phone
}

app.post('/api/auth/login', async (req, res) => {
  try {
    const phoneCode = req.body && (req.body.phoneCode || req.body.code)
    if (!phoneCode) {
      res.status(400).json({ message: '缺少 phoneCode' })
      return
    }

    const phone = await resolvePhoneNumber(phoneCode)
    res.json({ phone })
  } catch (error) {
    res.status(500).json({ message: error.message || '登录失败' })
  }
})

app.listen(PORT, () => {
  console.log(`[ai-sports-server] listening on http://127.0.0.1:${PORT}`)
  console.log(`[ai-sports-server] health  http://127.0.0.1:${PORT}/health`)
  console.log(`[ai-sports-server] mockLogin=${wxConfig.mockLogin} deepseek=${!!deepseekConfig.apiKey}`)
})
