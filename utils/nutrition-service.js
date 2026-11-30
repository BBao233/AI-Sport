const PROFILE_KEY = 'nutrition-profile-v1'
const DAY_PREFIX = 'nutrition-day-v1:'

const DEFAULT_PROFILE = {
  sex: 'female',
  age: 20,
  height: 165,
  weight: 58,
  bmrOverride: '',
  activity: 'light',
  target: 'maintain',
}

const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
}

const GOAL_RULES = {
  fatloss: {
    energyDelta: -350,
    ratios: { protein: 0.3, carb: 0.45, fat: 0.25 },
    label: '稳步减脂',
  },
  maintain: {
    energyDelta: 0,
    ratios: { protein: 0.25, carb: 0.5, fat: 0.25 },
    label: '维持体重',
  },
  muscle: {
    energyDelta: 250,
    ratios: { protein: 0.25, carb: 0.5, fat: 0.25 },
    label: '增肌补能',
  },
}

const MEAL_META = {
  breakfast: { label: '早餐', share: 0.25 },
  lunch: { label: '午餐', share: 0.35 },
  dinner: { label: '晚餐', share: 0.3 },
  snack: { label: '加餐', share: 0.1 },
}

function round(value) {
  return Math.round(Number(value) || 0)
}

function getDateKey(date) {
  const value = date || new Date()
  const year = value.getFullYear()
  const month = `${value.getMonth() + 1}`.padStart(2, '0')
  const day = `${value.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getDefaultMealKey() {
  const hour = new Date().getHours()
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour < 21) return 'dinner'
  return 'snack'
}

function sanitizeProfile(profile) {
  const source = { ...DEFAULT_PROFILE, ...(profile || {}) }
  return {
    sex: source.sex === 'male' ? 'male' : 'female',
    age: Math.min(Math.max(round(source.age), 12), 100),
    height: Math.min(Math.max(round(source.height), 100), 230),
    weight: Math.min(Math.max(Number(source.weight) || DEFAULT_PROFILE.weight, 25), 250),
    bmrOverride: source.bmrOverride
      ? Math.min(Math.max(round(source.bmrOverride), 800), 3500)
      : '',
    activity: ACTIVITY_FACTORS[source.activity] ? source.activity : 'light',
    target: GOAL_RULES[source.target] ? source.target : 'maintain',
  }
}

function getProfile() {
  return sanitizeProfile(wx.getStorageSync(PROFILE_KEY))
}

function saveProfile(profile) {
  const nextProfile = sanitizeProfile(profile)
  try {
    wx.setStorageSync(PROFILE_KEY, nextProfile)
    return nextProfile
  } catch (err) {
    return null
  }
}

function getEmptyDay(dateKey) {
  return {
    dateKey,
    meals: [],
    trainings: [],
    reflection: '',
    checkin: 'steady',
  }
}

function getDay(dateKey) {
  const key = dateKey || getDateKey()
  const saved = wx.getStorageSync(`${DAY_PREFIX}${key}`)
  return {
    ...getEmptyDay(key),
    ...(saved || {}),
    meals: Array.isArray(saved && saved.meals) ? saved.meals : [],
    trainings: Array.isArray(saved && saved.trainings) ? saved.trainings : [],
  }
}

function saveDay(day) {
  try {
    wx.setStorageSync(`${DAY_PREFIX}${day.dateKey}`, day)
    return day
  } catch (err) {
    return null
  }
}

function normalizeMeal(entry, mealKey) {
  return {
    id: `${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    mealKey: MEAL_META[mealKey] ? mealKey : getDefaultMealKey(),
    name: String(entry.name || '手动餐食').trim().slice(0, 28),
    note: String(entry.note || '').trim().slice(0, 120),
    kcal: Math.max(round(entry.kcal), 0),
    protein: Math.max(round(entry.protein), 0),
    carb: Math.max(round(entry.carb), 0),
    fat: Math.max(round(entry.fat), 0),
    source: entry.source || (entry.id ? 'campus' : 'manual'),
  }
}

function addMealEntry(food, mealKey, dateKey) {
  const day = getDay(dateKey)
  day.meals.unshift(
    normalizeMeal(
      {
        ...food,
        source: food.source || (food.id ? 'campus' : 'manual'),
      },
      mealKey
    )
  )
  return saveDay(day)
}

function removeMealEntry(id, dateKey) {
  const day = getDay(dateKey)
  day.meals = day.meals.filter((meal) => meal.id !== id)
  return saveDay(day)
}

function saveReflection(reflection, checkin, dateKey) {
  const day = getDay(dateKey)
  day.reflection = String(reflection || '').trim().slice(0, 240)
  day.checkin = checkin || day.checkin
  return saveDay(day)
}

function formatTrainingMeta(training) {
  const entry = training || {}
  const kind = entry.kind === 'cardio' ? 'cardio' : entry.kind === 'strength' ? 'strength' : ''
  const parts = []

  if (kind === 'cardio') {
    if (entry.minutes > 0) parts.push(`${entry.minutes} 分钟`)
    return parts.join(' · ') || '有氧'
  }

  if (entry.sets > 0) parts.push(`${entry.sets} 组`)
  if (entry.reps > 0) parts.push(`${entry.reps} 次`)
  if (entry.load > 0) parts.push(`${entry.load} kg`)
  if (entry.minutes > 0) parts.push(`${entry.minutes} 分钟`)

  if (!parts.length && kind === 'strength') return '力量'
  return parts.join(' · ') || '训练'
}

const TRAINING_LIMITS = {
  nameMax: 24,
  sets: { min: 1, max: 30 },
  reps: { min: 1, max: 100 },
  load: { min: 0, max: 500 },
  minutes: { min: 1, max: 300 },
}

function clampRange(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

function parseOptionalNumber(value) {
  if (value === '' || value == null) return 0
  return Number(value)
}

function validateTrainingEntry(entry) {
  const kind = entry && entry.kind === 'cardio' ? 'cardio' : 'strength'
  const name = String((entry && entry.name) || '').trim()

  if (!name) {
    return { ok: false, field: 'name', message: '先写训练内容' }
  }
  if (name.length > TRAINING_LIMITS.nameMax) {
    return { ok: false, field: 'name', message: `训练内容最多 ${TRAINING_LIMITS.nameMax} 字` }
  }

  if (kind === 'cardio') {
    const minutes = Number(entry && entry.minutes)
    if (!Number.isFinite(minutes) || minutes < TRAINING_LIMITS.minutes.min) {
      return { ok: false, field: 'minutes', message: '有氧请填写有效时长' }
    }
    if (minutes > TRAINING_LIMITS.minutes.max) {
      return { ok: false, field: 'minutes', message: `时长不能超过 ${TRAINING_LIMITS.minutes.max} 分钟` }
    }
    return {
      ok: true,
      entry: {
        kind,
        name,
        sets: 0,
        reps: 0,
        load: 0,
        minutes: round(minutes),
      },
    }
  }

  const sets = Number(entry && entry.sets)
  const reps = Number(entry && entry.reps)
  const load = parseOptionalNumber(entry && entry.load)
  const minutes = parseOptionalNumber(entry && entry.minutes)

  if (!Number.isFinite(sets) || sets < TRAINING_LIMITS.sets.min) {
    return { ok: false, field: 'sets', message: `组数至少为 ${TRAINING_LIMITS.sets.min}` }
  }
  if (sets > TRAINING_LIMITS.sets.max) {
    return { ok: false, field: 'sets', message: `组数不能超过 ${TRAINING_LIMITS.sets.max}` }
  }
  if (!Number.isFinite(reps) || reps < TRAINING_LIMITS.reps.min) {
    return { ok: false, field: 'reps', message: `次数至少为 ${TRAINING_LIMITS.reps.min}` }
  }
  if (reps > TRAINING_LIMITS.reps.max) {
    return { ok: false, field: 'reps', message: `次数不能超过 ${TRAINING_LIMITS.reps.max}` }
  }
  if (!Number.isFinite(load) || load < TRAINING_LIMITS.load.min) {
    return { ok: false, field: 'load', message: '负重格式不正确' }
  }
  if (load > TRAINING_LIMITS.load.max) {
    return { ok: false, field: 'load', message: `负重不能超过 ${TRAINING_LIMITS.load.max} kg` }
  }
  if (!Number.isFinite(minutes) || minutes < 0) {
    return { ok: false, field: 'minutes', message: '时长格式不正确' }
  }
  if (minutes > TRAINING_LIMITS.minutes.max) {
    return { ok: false, field: 'minutes', message: `时长不能超过 ${TRAINING_LIMITS.minutes.max} 分钟` }
  }

  return {
    ok: true,
    entry: {
      kind,
      name,
      sets: round(sets),
      reps: round(reps),
      load: Math.round((Number(load) || 0) * 10) / 10,
      minutes: round(minutes),
    },
  }
}

function normalizeTrainingEntry(entry) {
  const source = entry || {}
  const kind = source.kind === 'cardio' ? 'cardio' : 'strength'
  const name = String(source.name || '训练').trim().slice(0, TRAINING_LIMITS.nameMax) || '训练'

  if (kind === 'cardio') {
    return {
      id: `${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      kind: 'cardio',
      name,
      sets: 0,
      reps: 0,
      load: 0,
      minutes: clampRange(round(source.minutes), TRAINING_LIMITS.minutes.min, TRAINING_LIMITS.minutes.max),
    }
  }

  return {
    id: `${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kind: 'strength',
    name,
    sets: clampRange(round(source.sets), TRAINING_LIMITS.sets.min, TRAINING_LIMITS.sets.max),
    reps: clampRange(round(source.reps), TRAINING_LIMITS.reps.min, TRAINING_LIMITS.reps.max),
    load: clampRange(Number(source.load) || 0, TRAINING_LIMITS.load.min, TRAINING_LIMITS.load.max),
    minutes: clampRange(round(source.minutes), 0, TRAINING_LIMITS.minutes.max),
  }
}

function addTrainingEntry(entry, dateKey) {
  const validated = validateTrainingEntry(entry)
  if (!validated.ok) return null

  const day = getDay(dateKey)
  day.trainings.unshift(normalizeTrainingEntry(validated.entry))
  return saveDay(day)
}

function removeTrainingEntry(id, dateKey) {
  const day = getDay(dateKey)
  day.trainings = day.trainings.filter((training) => training.id !== id)
  return saveDay(day)
}

function calculateTargets(profile) {
  const clean = sanitizeProfile(profile)
  const sexBias = clean.sex === 'male' ? 5 : -161
  const estimatedBmr = round(10 * clean.weight + 6.25 * clean.height - 5 * clean.age + sexBias)
  const bmr = clean.bmrOverride || estimatedBmr
  const tdee = round(bmr * ACTIVITY_FACTORS[clean.activity])
  const goal = GOAL_RULES[clean.target]
  const kcal = Math.max(round(tdee + goal.energyDelta), 1200)
  const protein = round((kcal * goal.ratios.protein) / 4)
  const carb = round((kcal * goal.ratios.carb) / 4)
  const fat = round((kcal * goal.ratios.fat) / 9)

  return {
    bmr,
    estimatedBmr,
    usesBmrOverride: !!clean.bmrOverride,
    tdee,
    kcal,
    protein,
    carb,
    fat,
    goalLabel: goal.label,
    ratios: {
      protein: round(goal.ratios.protein * 100),
      carb: round(goal.ratios.carb * 100),
      fat: round(goal.ratios.fat * 100),
    },
  }
}

function buildNutrientProgress(value, target) {
  const safeValue = round(value)
  const safeTarget = round(target)
  const pct = safeTarget ? round((safeValue / safeTarget) * 100) : 0
  const over = safeTarget > 0 && safeValue > safeTarget
  return {
    value: safeValue,
    target: safeTarget,
    pct,
    barPct: Math.min(100, pct),
    over,
    overBy: over ? safeValue - safeTarget : 0,
  }
}

function summarizeMeals(day, targets) {
  const totals = day.meals.reduce(
    (acc, meal) => ({
      kcal: acc.kcal + round(meal.kcal),
      protein: acc.protein + round(meal.protein),
      carb: acc.carb + round(meal.carb),
      fat: acc.fat + round(meal.fat),
    }),
    { kcal: 0, protein: 0, carb: 0, fat: 0 }
  )

  const progress = {
    kcal: buildNutrientProgress(totals.kcal, targets.kcal),
    protein: buildNutrientProgress(totals.protein, targets.protein),
    carb: buildNutrientProgress(totals.carb, targets.carb),
    fat: buildNutrientProgress(totals.fat, targets.fat),
  }

  const mealCards = Object.keys(MEAL_META).map((key) => {
    const meta = MEAL_META[key]
    const items = day.meals.filter((meal) => meal.mealKey === key)
    return {
      key,
      label: meta.label,
      targetKcal: round(targets.kcal * meta.share),
      targetProtein: round(targets.protein * meta.share),
      targetCarb: round(targets.carb * meta.share),
      targetFat: round(targets.fat * meta.share),
      kcal: items.reduce((sum, meal) => sum + round(meal.kcal), 0),
      items,
    }
  })

  const notices = []
  if (!day.meals.length) {
    notices.push('先记一餐，记多了我会说今天还缺什么。')
  } else {
    if (totals.protein < targets.protein * 0.85) {
      notices.push('蛋白还少一点，下一餐可以吃鱼、蛋、奶或豆腐。')
    }
    if (totals.kcal < targets.kcal * 0.7) {
      notices.push('热量看起来偏低，看看是不是漏了主食、饮料或加餐。')
    }
    if (totals.kcal > targets.kcal * 1.1) {
      notices.push('今天吃得比目标多一点。明天三餐正常吃，少点油和甜的。')
    }
    if (totals.fat > targets.fat * 1.2) {
      notices.push('脂肪偏高，下一餐清蒸或少油就好。')
    }
    if (!notices.length) {
      notices.push('和目标差不多，按这个节奏继续就行。')
    }
  }

  return {
    totals,
    progress,
    mealCards,
    notices,
    completedMeals: mealCards.filter((meal) => meal.items.length).length,
  }
}

module.exports = {
  ACTIVITY_FACTORS,
  DEFAULT_PROFILE,
  GOAL_RULES,
  MEAL_META,
  addMealEntry,
  addTrainingEntry,
  buildNutrientProgress,
  calculateTargets,
  formatTrainingMeta,
  getDateKey,
  getDay,
  getDefaultMealKey,
  getProfile,
  removeMealEntry,
  removeTrainingEntry,
  saveProfile,
  saveReflection,
  summarizeMeals,
  validateTrainingEntry,
}
