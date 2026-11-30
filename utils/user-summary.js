const nutritionService = require('./nutrition-service')
const userPrefs = require('./user-prefs')

const TARGET_LABELS = {
  fatloss: '减脂',
  maintain: '维持',
  muscle: '增肌',
}

const ACTIVITY_LABELS = {
  sedentary: '少动',
  light: '轻活动',
  moderate: '规律训练',
  active: '高活动',
}

function getWeeklyGoal() {
  return userPrefs.getWeekGoal()
}

function getWeekStats() {
  let trainingDays = 0
  let mealCount = 0
  const now = new Date()

  for (let i = 0; i < 7; i += 1) {
    const date = new Date(now)
    date.setDate(now.getDate() - i)
    const day = nutritionService.getDay(nutritionService.getDateKey(date))
    if (day.trainings.length > 0) trainingDays += 1
    mealCount += day.meals.length
  }

  return { trainingCount: trainingDays, mealCount }
}

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六']

function getWeekCalendar() {
  const now = new Date()
  const days = []
  let maxKcal = 1

  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(now)
    date.setDate(now.getDate() - i)
    const dateKey = nutritionService.getDateKey(date)
    const day = nutritionService.getDay(dateKey)
    const kcal = day.meals.reduce((sum, meal) => sum + (Number(meal.kcal) || 0), 0)
    if (kcal > maxKcal) maxKcal = kcal
    days.push({
      label: i === 0 ? '今' : WEEK_LABELS[date.getDay()],
      meals: day.meals.length,
      trainings: day.trainings.length,
      kcal: Math.round(kcal),
      isToday: i === 0,
    })
  }

  return days.map((item) => ({
    ...item,
    kcalBar: Math.max(8, Math.round((item.kcal / maxKcal) * 100)),
    active: item.meals > 0 || item.trainings > 0,
  }))
}

function buildTodayHint(weekDone, weekGoal, todayMeals, todayTrainings) {
  const left = Math.max(weekGoal - weekDone, 0)
  if (todayTrainings > 0 && todayMeals > 0) {
    return left
      ? `今天练过，吃的也记了。这周还差 ${left} 天。`
      : '今天练过，吃的也记了。这周的天数已经够了。'
  }
  if (todayTrainings > 0) {
    return left
      ? `今天练过了。这周还差 ${left} 天，吃饭也记得记一笔。`
      : '今天练过了，这周的运动天数已经够。'
  }
  if (todayMeals > 0) {
    return left
      ? `吃的记上了。这周还差 ${left} 天，有空就动一下。`
      : '吃的记上了，这周运动天数也够了。'
  }
  return left
    ? `今天还是空白。这周还差 ${left} 天，先记一餐或练一次。`
    : '这周天数够了。今天想记就记一笔。'
}

function buildTodayAction(weekDone, weekGoal, todayMeals, todayTrainings) {
  const left = Math.max(weekGoal - weekDone, 0)
  if (!todayMeals) return { text: '去记一餐', action: 'diet' }
  if (!todayTrainings && left) return { text: '去练一下', action: 'train' }
  return { text: '看今天的记录', action: 'ledger' }
}

function getHomeSummary() {
  const profile = nutritionService.getProfile()
  const targets = nutritionService.calculateTargets(profile)
  const { trainingCount } = getWeekStats()
  const day = nutritionService.getDay()
  const summary = nutritionService.summarizeMeals(day, targets)

  return {
    targetLabel: TARGET_LABELS[profile.target] || '维持',
    activityLabel: ACTIVITY_LABELS[profile.activity] || '轻活动',
    weekDone: trainingCount,
    weekGoal: getWeeklyGoal(),
    todayKcal: summary.progress.kcal.value,
    todayKcalGoal: targets.kcal,
    todayMeals: day.meals.length,
    todayTrainings: day.trainings.length,
    hasTodayRecords: day.meals.length > 0 || day.trainings.length > 0,
    kcalProgress: summary.progress.kcal.barPct,
    proteinProgress: summary.progress.protein.barPct,
    weekCalendar: getWeekCalendar(),
    todayHint: buildTodayHint(trainingCount, getWeeklyGoal(), day.meals.length, day.trainings.length),
    todayAction: buildTodayAction(trainingCount, getWeeklyGoal(), day.meals.length, day.trainings.length),
  }
}

function getMineSummary() {
  const profile = nutritionService.getProfile()
  const targets = nutritionService.calculateTargets(profile)
  const { trainingCount, mealCount } = getWeekStats()
  const weekGoal = getWeeklyGoal()
  const progress = Math.min(100, Math.round((trainingCount / weekGoal) * 100))

  return {
    targetLabel: TARGET_LABELS[profile.target] || '维持',
    activityLabel: ACTIVITY_LABELS[profile.activity] || '轻活动',
    weekTraining: trainingCount,
    mealRecords: mealCount,
    buddyInvites: 0,
    goalTitle: `这周先练满 ${weekGoal} 天`,
    goalDesc:
      profile.target === 'fatloss'
        ? '按当前目标，先把运动频率做稳定。'
        : '按当前目标，先把训练节奏做稳定。',
    goalProgress: progress,
  }
}

function getLedgerSummary() {
  const profile = nutritionService.getProfile()
  const targets = nutritionService.calculateTargets(profile)
  const today = nutritionService.getDateKey()
  const day = nutritionService.getDay(today)
  const summary = nutritionService.summarizeMeals(day, targets)
  const macros = [
    { key: 'protein', label: '蛋白', fillClass: 'macro-bar-fill--protein', ...summary.progress.protein },
    { key: 'carb', label: '碳水', fillClass: 'macro-bar-fill--carb', ...summary.progress.carb },
    { key: 'fat', label: '脂肪', fillClass: 'macro-bar-fill--fat', ...summary.progress.fat },
  ]

  return {
    today,
    profile,
    targets,
    day: {
      ...day,
      meals: day.meals.map((meal) => ({
        ...meal,
        mealLabel: (nutritionService.MEAL_META[meal.mealKey] || nutritionService.MEAL_META.snack).label,
      })),
      trainings: day.trainings.map((training) => ({
        ...training,
        kindLabel: training.kind === 'cardio' ? '有氧' : training.kind === 'strength' ? '力量' : '',
        metaText: nutritionService.formatTrainingMeta(training),
      })),
    },
    summary,
    macros,
    weekCalendar: getWeekCalendar(),
    targetLabel: TARGET_LABELS[profile.target] || '维持',
  }
}

module.exports = {
  getHomeSummary,
  getMineSummary,
  getLedgerSummary,
  getWeekCalendar,
}
