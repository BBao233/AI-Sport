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
  const weekday = now.getDay()
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const monday = new Date(now)
  monday.setDate(now.getDate() + mondayOffset)
  const todayKey = nutritionService.getDateKey(now)
  const days = []
  let maxKcal = 1

  for (let i = 0; i < 7; i += 1) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + i)
    const dateKey = nutritionService.getDateKey(date)
    const day = nutritionService.getDay(dateKey)
    const kcal = day.meals.reduce((sum, meal) => sum + (Number(meal.kcal) || 0), 0)
    if (kcal > maxKcal) maxKcal = kcal
    const isToday = dateKey === todayKey
    days.push({
      label: isToday ? '今' : WEEK_LABELS[date.getDay()],
      meals: day.meals.length,
      trainings: day.trainings.length,
      kcal: Math.round(kcal),
      isToday,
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
  const weekText = left ? `本周还差 ${left} 天` : '本周已达标'
  if (todayTrainings > 0 && todayMeals > 0) return `今日已记录 · ${weekText}`
  if (todayTrainings > 0) return `已训练 · ${weekText}`
  if (todayMeals > 0) return `已记饮食 · ${weekText}`
  return left ? `今日未记录 · ${weekText}` : weekText
}

function buildTodayAction(weekDone, weekGoal, todayMeals, todayTrainings) {
  const left = Math.max(weekGoal - weekDone, 0)
  if (!todayMeals) return { text: '记饮食', action: 'diet' }
  if (!todayTrainings && left) return { text: '去训练', action: 'train' }
  return { text: '', action: '' }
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
    goalTitle: `每周训练 ${weekGoal} 天`,
    goalDesc: '点击修改',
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
