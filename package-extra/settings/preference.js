const nutritionService = require('../../utils/nutrition-service')
const scheduleService = require('../../utils/schedule-activity-service')
const userPrefs = require('../../utils/user-prefs')

const ACTIVITY_CHOICES = [
  { key: 'sedentary', name: '少动' },
  { key: 'light', name: '轻活动' },
  { key: 'moderate', name: '规律训练' },
  { key: 'active', name: '高活动' },
]

Page({
  data: {
    campuses: userPrefs.CAMPUSES,
    activities: ACTIVITY_CHOICES,
    weekGoals: userPrefs.WEEK_GOALS,
    campus: 'all',
    activity: 'light',
    weekGoal: 3,
  },

  onShow() {
    const profile = nutritionService.getProfile()
    this.setData({
      campus: userPrefs.getCampus(),
      activity: profile.activity || 'light',
      weekGoal: userPrefs.getWeekGoal(),
    })
  },

  onCampusTap(e) {
    const campus = e.currentTarget.dataset.key
    if (!campus) return
    userPrefs.saveCampus(campus)
    const preference = scheduleService.loadPreference()
    preference.scheduleCampus = campus
    scheduleService.savePreference(preference)
    this.setData({ campus })
  },

  onActivityTap(e) {
    const activity = e.currentTarget.dataset.key
    if (!activity) return
    const profile = nutritionService.getProfile()
    nutritionService.saveProfile(Object.assign({}, profile, { activity }))
    this.setData({ activity })
  },

  onWeekGoalTap(e) {
    const weekGoal = Number(e.currentTarget.dataset.value)
    userPrefs.saveWeekGoal(weekGoal)
    this.setData({ weekGoal })
  },
})
