const COACH_SYSTEM_PROMPT = [
  '你是面向中国大学生的校园运动与营养教练助手。',
  '回答要口语化、可执行，先给结论再给步骤，控制在 300 字以内。',
  '涉及伤病疼痛时提醒先休息并咨询专业人士。',
].join('\n')

const NUTRITION_SYSTEM_PROMPT = [
  '你是校园运动营养助手，负责根据用户提供的餐食信息估算热量和三大营养素。',
  '用户可能只提供菜名、模糊描述、部分数值或份量说明，你需要给出合理估算。',
  '只返回 JSON，不要输出其它文字。格式：',
  '{"name":"餐食名","kcal":数字,"protein":数字,"carb":数字,"fat":数字,"note":"一句中文说明","confidence":"high|medium|low"}',
  '数值均为整数；单位：kcal、g。估算应贴近中国大学生常见份量。',
].join('\n')

function parseJsonContent(text) {
  const trimmed = String(text || '').trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  const jsonText = fenced ? fenced[1].trim() : trimmed
  return JSON.parse(jsonText)
}

async function chatCompletion({ apiKey, apiUrl, model, messages, jsonMode = false }) {
  const body = {
    model,
    messages,
    temperature: 0.4,
  }

  if (jsonMode) {
    body.response_format = { type: 'json_object' }
  }

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  })

  const data = await response.json()
  if (!response.ok) {
    const message = data && data.error && data.error.message ? data.error.message : `DeepSeek HTTP ${response.status}`
    throw new Error(message)
  }

  const content = data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : ''

  return content
}

async function askCoachQuestion(config, question) {
  const answer = await chatCompletion({
    apiKey: config.apiKey,
    apiUrl: config.apiUrl,
    model: config.model,
    messages: [
      { role: 'system', content: COACH_SYSTEM_PROMPT },
      { role: 'user', content: String(question || '').trim() || '给我一点今天的运动建议' },
    ],
  })

  return {
    answer: String(answer || '').trim(),
    mode: 'remote',
  }
}

function buildMealText(meal) {
  const parts = []
  if (meal.name) parts.push(`餐食：${meal.name}`)
  if (meal.note) parts.push(`补充：${meal.note}`)
  if (meal.kcal !== undefined && meal.kcal !== '') parts.push(`已知热量：${meal.kcal} kcal`)
  if (meal.protein !== undefined && meal.protein !== '') parts.push(`已知蛋白：${meal.protein} g`)
  if (meal.carb !== undefined && meal.carb !== '') parts.push(`已知碳水：${meal.carb} g`)
  if (meal.fat !== undefined && meal.fat !== '') parts.push(`已知脂肪：${meal.fat} g`)
  return parts.join('\n')
}

async function estimateMeal(config, meal) {
  const content = await chatCompletion({
    apiKey: config.apiKey,
    apiUrl: config.apiUrl,
    model: config.model,
    jsonMode: true,
    messages: [
      { role: 'system', content: NUTRITION_SYSTEM_PROMPT },
      { role: 'user', content: buildMealText(meal || {}) || '请估算一份普通大学生正餐。' },
    ],
  })

  const parsed = parseJsonContent(content)
  return {
    name: String(parsed.name || meal.name || '自定义餐食').slice(0, 28),
    kcal: Math.max(Math.round(Number(parsed.kcal) || 0), 0),
    protein: Math.max(Math.round(Number(parsed.protein) || 0), 0),
    carb: Math.max(Math.round(Number(parsed.carb) || 0), 0),
    fat: Math.max(Math.round(Number(parsed.fat) || 0), 0),
    note: String(parsed.note || 'AI 估算').slice(0, 80),
    confidence: parsed.confidence || 'medium',
    mode: 'remote',
  }
}

module.exports = {
  askCoachQuestion,
  estimateMeal,
}
