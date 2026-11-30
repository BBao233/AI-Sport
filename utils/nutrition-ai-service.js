const aiConfig = require('./ai-config')

const SYSTEM_PROMPT = [
  '你是校园运动营养助手，负责根据用户提供的餐食信息估算热量和三大营养素。',
  '用户可能只提供菜名、模糊描述、部分数值或份量说明，你需要给出合理估算。',
  '只返回 JSON，不要输出其它文字。格式：',
  '{"name":"餐食名","kcal":数字,"protein":数字,"carb":数字,"fat":数字,"note":"一句中文说明","confidence":"high|medium|low"}',
  '数值均为整数；单位：kcal、g。估算应贴近中国大学生常见份量。',
].join('\n')

const FOOD_HINTS = [
  { keywords: ['黄焖鸡', '黄闷鸡'], name: '黄焖鸡米饭', kcal: 650, protein: 32, carb: 70, fat: 24 },
  { keywords: ['麻辣香锅'], name: '麻辣香锅', kcal: 780, protein: 28, carb: 65, fat: 42 },
  { keywords: ['沙县', '拌面', '扁肉'], name: '沙县小吃', kcal: 520, protein: 18, carb: 62, fat: 20 },
  { keywords: ['麻辣烫'], name: '麻辣烫', kcal: 480, protein: 22, carb: 38, fat: 24 },
  { keywords: ['螺蛳粉'], name: '螺蛳粉', kcal: 560, protein: 16, carb: 72, fat: 22 },
  { keywords: ['汉堡'], name: '汉堡', kcal: 520, protein: 24, carb: 45, fat: 26 },
  { keywords: ['披萨'], name: '披萨', kcal: 680, protein: 26, carb: 72, fat: 30 },
  { keywords: ['奶茶'], name: '奶茶', kcal: 320, protein: 4, carb: 52, fat: 10 },
  { keywords: ['咖啡'], name: '咖啡', kcal: 120, protein: 3, carb: 12, fat: 5 },
  { keywords: ['苹果'], name: '苹果', kcal: 95, protein: 0, carb: 25, fat: 0 },
  { keywords: ['香蕉'], name: '香蕉', kcal: 105, protein: 1, carb: 27, fat: 0 },
  { keywords: ['鸡蛋', '蛋'], name: '鸡蛋', kcal: 78, protein: 6, carb: 1, fat: 5 },
  { keywords: ['米饭', '白饭'], name: '米饭', kcal: 230, protein: 4, carb: 50, fat: 1 },
  { keywords: ['面条', '面'], name: '面条', kcal: 420, protein: 14, carb: 68, fat: 10 },
  { keywords: ['沙拉'], name: '沙拉', kcal: 280, protein: 12, carb: 18, fat: 16 },
  { keywords: ['鸡胸', '鸡肉'], name: '鸡胸肉', kcal: 180, protein: 35, carb: 0, fat: 4 },
  { keywords: ['牛肉'], name: '牛肉', kcal: 250, protein: 26, carb: 0, fat: 15 },
  { keywords: ['鱼'], name: '鱼肉', kcal: 200, protein: 28, carb: 0, fat: 9 },
  { keywords: ['酸奶'], name: '酸奶', kcal: 150, protein: 8, carb: 18, fat: 4 },
  { keywords: ['面包'], name: '面包', kcal: 260, protein: 8, carb: 46, fat: 5 },
]

function round(value) {
  return Math.round(Number(value) || 0)
}

function readNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function buildMealText(input) {
  const parts = []
  if (input.name) parts.push(`餐食：${input.name}`)
  if (input.note) parts.push(`补充：${input.note}`)
  if (readNumber(input.kcal) !== null) parts.push(`已知热量：${readNumber(input.kcal)} kcal`)
  if (readNumber(input.protein) !== null) parts.push(`已知蛋白：${readNumber(input.protein)} g`)
  if (readNumber(input.carb) !== null) parts.push(`已知碳水：${readNumber(input.carb)} g`)
  if (readNumber(input.fat) !== null) parts.push(`已知脂肪：${readNumber(input.fat)} g`)
  return parts.join('\n')
}

function hasAnyInput(input) {
  return !!(
    String(input.name || '').trim() ||
    String(input.note || '').trim() ||
    readNumber(input.kcal) !== null ||
    readNumber(input.protein) !== null ||
    readNumber(input.carb) !== null ||
    readNumber(input.fat) !== null
  )
}

function needsEstimation(input) {
  if (!hasAnyInput(input)) return false
  return (
    readNumber(input.kcal) === null ||
    readNumber(input.protein) === null ||
    readNumber(input.carb) === null ||
    readNumber(input.fat) === null
  )
}

function splitMacrosFromKcal(kcal) {
  const cleanKcal = Math.max(round(kcal), 0)
  return {
    kcal: cleanKcal,
    protein: round((cleanKcal * 0.25) / 4),
    carb: round((cleanKcal * 0.5) / 4),
    fat: round((cleanKcal * 0.25) / 9),
  }
}

function normalizeEstimate(raw, fallbackName) {
  const kcal = Math.max(round(raw.kcal), 0)
  const protein = Math.max(round(raw.protein), 0)
  const carb = Math.max(round(raw.carb), 0)
  const fat = Math.max(round(raw.fat), 0)

  return {
    name: String(raw.name || fallbackName || '自定义餐食').trim().slice(0, 28) || '自定义餐食',
    kcal,
    protein,
    carb,
    fat,
    note: String(raw.note || '已按常见份量估算').trim().slice(0, 80),
    confidence: raw.confidence || 'medium',
    source: raw.source || 'local',
  }
}

function mergeMealInput(input, estimate) {
  return normalizeEstimate(
    {
      name: String(input.name || '').trim() || estimate.name,
      kcal: readNumber(input.kcal) ?? estimate.kcal,
      protein: readNumber(input.protein) ?? estimate.protein,
      carb: readNumber(input.carb) ?? estimate.carb,
      fat: readNumber(input.fat) ?? estimate.fat,
      note: estimate.note,
      confidence: estimate.confidence,
      source: estimate.source,
    },
    '自定义餐食'
  )
}

function parseJsonContent(text) {
  const trimmed = String(text || '').trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  const jsonText = fenced ? fenced[1].trim() : trimmed
  return JSON.parse(jsonText)
}

function requestRemoteEstimate(input) {
  return new Promise((resolve, reject) => {
    if (!aiConfig.nutritionEstimateApi) {
      reject(new Error('nutrition estimate api is not configured'))
      return
    }

    wx.request({
      url: aiConfig.nutritionEstimateApi,
      method: 'POST',
      header: { 'content-type': 'application/json' },
      data: { meal: input },
      timeout: aiConfig.deepseek.timeoutMs,
      success: (response) => {
        let body = response.data
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body)
          } catch (error) {
            reject(new Error('nutrition estimate api returned invalid JSON'))
            return
          }
        }

        if (response.statusCode === 200 && body) {
          resolve(normalizeEstimate(body, input.name))
          return
        }

        reject(new Error(`nutrition estimate api failed with status ${response.statusCode}`))
      },
      fail: reject,
    })
  })
}

function requestDeepSeekEstimate(input) {
  return new Promise((resolve, reject) => {
    if (!aiConfig.allowDirectDeepseek) {
      reject(new Error('direct deepseek is disabled in production'))
      return
    }

    if (!aiConfig.deepseek.apiKey) {
      reject(new Error('deepseek api key is not configured'))
      return
    }

    wx.request({
      url: aiConfig.deepseek.apiUrl,
      method: 'POST',
      header: {
        'content-type': 'application/json',
        Authorization: `Bearer ${aiConfig.deepseek.apiKey}`,
      },
      data: {
        model: aiConfig.deepseek.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildMealText(input) || '请估算一份普通大学生正餐。' },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      },
      timeout: aiConfig.deepseek.timeoutMs,
      success: (response) => {
        let body = response.data
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body)
          } catch (error) {
            reject(new Error('deepseek returned invalid JSON envelope'))
            return
          }
        }

        const content = body && body.choices && body.choices[0] && body.choices[0].message
          ? body.choices[0].message.content
          : ''

        try {
          resolve(
            normalizeEstimate(
              {
                ...parseJsonContent(content),
                source: 'deepseek',
              },
              input.name
            )
          )
        } catch (error) {
          reject(new Error('deepseek response is not valid nutrition JSON'))
        }
      },
      fail: reject,
    })
  })
}

function getLocalEstimate(input) {
  const text = `${input.name || ''} ${input.note || ''}`.trim()
  const lower = text.toLowerCase()

  for (let i = 0; i < FOOD_HINTS.length; i += 1) {
    const hint = FOOD_HINTS[i]
    if (hint.keywords.some((keyword) => lower.includes(keyword))) {
      const base = {
        name: String(input.name || '').trim() || hint.name,
        kcal: hint.kcal,
        protein: hint.protein,
        carb: hint.carb,
        fat: hint.fat,
        note: '按常见菜品份量做了本地估算',
        confidence: 'medium',
        source: 'local',
      }
      return normalizeEstimate(mergeMealInput(input, base), input.name)
    }
  }

  const knownKcal = readNumber(input.kcal)
  if (knownKcal !== null) {
    const macros = splitMacrosFromKcal(knownKcal)
    return normalizeEstimate(
      mergeMealInput(input, {
        ...macros,
        name: String(input.name || '').trim() || '自定义餐食',
        note: '根据你填的热量，按常规比例补全营养素',
        confidence: 'low',
        source: 'local',
      }),
      input.name
    )
  }

  if (text) {
    const isSnack = lower.includes('零食') || lower.includes('小吃') || lower.includes('点心')
    const roughKcal = isSnack ? 180 : 450
    const macros = splitMacrosFromKcal(roughKcal)
    return normalizeEstimate(
      {
        name: String(input.name || '').trim() || text.slice(0, 12) || '自定义餐食',
        ...macros,
        note: '信息较少，按一份普通正餐做了粗略估算',
        confidence: 'low',
        source: 'local',
      },
      input.name
    )
  }

  return normalizeEstimate(
    {
      name: '自定义餐食',
      kcal: 400,
      protein: 20,
      carb: 45,
      fat: 14,
      note: '未提供具体信息，按轻食正餐默认值估算',
      confidence: 'low',
      source: 'local',
    },
    input.name
  )
}

async function estimateMeal(input) {
  // 兼容同学 E：qa 页传入自然语言字符串
  if (typeof input === 'string') {
    const text = String(input || '').trim()
    input = { name: text, note: text }
  }

  const mealInput = {
    name: String(input.name || '').trim(),
    note: String(input.note || '').trim(),
    kcal: input.kcal,
    protein: input.protein,
    carb: input.carb,
    fat: input.fat,
  }

  if (!hasAnyInput(mealInput)) {
    throw new Error('empty meal input')
  }

  if (!needsEstimation(mealInput)) {
    return normalizeEstimate(
      {
        name: mealInput.name || '自定义餐食',
        kcal: readNumber(mealInput.kcal),
        protein: readNumber(mealInput.protein),
        carb: readNumber(mealInput.carb),
        fat: readNumber(mealInput.fat),
        note: '已使用你提供的完整数据',
        confidence: 'high',
        source: 'manual',
      },
      mealInput.name
    )
  }

  try {
    return mergeMealInput(mealInput, await requestRemoteEstimate(mealInput))
  } catch (remoteError) {
    console.warn('[NutritionAI] remote estimate unavailable', remoteError)
  }

  try {
    return mergeMealInput(mealInput, await requestDeepSeekEstimate(mealInput))
  } catch (deepseekError) {
    console.warn('[NutritionAI] deepseek estimate unavailable', deepseekError)
    if (!aiConfig.useLocalFallback) {
      throw deepseekError
    }
  }

  if (!aiConfig.useLocalMock && !aiConfig.useLocalFallback) {
    throw new Error('no nutrition estimate provider available')
  }

  return getLocalEstimate(mealInput)
}

module.exports = {
  buildMealText,
  estimateMeal,
  getLocalEstimate,
  hasAnyInput,
  mergeMealInput,
  needsEstimation,
}
