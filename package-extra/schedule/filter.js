const scheduleService = require('../../utils/schedule-activity-service')

Page({
  data: {
    campuses: [
      { key: 'all', name: '全部校区' },
      { key: 'siming', name: '思明' },
      { key: 'xiangan', name: '翔安' },
      { key: 'zhangzhou', name: '漳州' },
    ],
    sportOptions: scheduleService.SPORT_OPTIONS.filter((item) => item.key !== 'all'),
    experienceOptions: scheduleService.EXPERIENCE_OPTIONS,
    genderOptions: scheduleService.GENDER_OPTIONS,
    groupSizeOptions: scheduleService.GROUP_SIZE_OPTIONS,
    goalOptions: scheduleService.GOAL_OPTIONS,
    scheduleDate: '',
    scheduleTimeValue: '15:00',
    scheduleSport: 'all',
    scheduleCampus: 'all',
    scheduleExperience: 'all',
    scheduleGender: 'all',
    scheduleGroupSize: 'all',
    scheduleGoal: 'all',
    preferenceNote: '',
  },

  onLoad() {
    const preference = scheduleService.loadPreference()
    this.setData(preference)
  },

  onScheduleDateChange(event) {
    this.setData({ scheduleDate: event.detail.value })
  },

  onScheduleTimeChange(event) {
    this.setData({ scheduleTimeValue: event.detail.value })
  },

  onPreferenceNoteInput(event) {
    this.setData({ preferenceNote: event.detail.value })
  },

  selectScheduleField(event) {
    const { field, value } = event.currentTarget.dataset
    if (!field) return
    this.setData({ [field]: value })
  },

  resetScheduleForm() {
    const preference = scheduleService.getDefaultPreference()
    this.setData(preference)
    scheduleService.savePreference(preference)
    wx.showToast({ title: '已重置', icon: 'none' })
  },

  applyFilter() {
    if (!this.data.scheduleDate) {
      wx.showToast({ title: '请选择预约日期', icon: 'none' })
      return
    }

    const preference = {
      scheduleDate: this.data.scheduleDate,
      scheduleTimeValue: this.data.scheduleTimeValue,
      scheduleSport: this.data.scheduleSport,
      scheduleCampus: this.data.scheduleCampus,
      scheduleExperience: this.data.scheduleExperience,
      scheduleGender: this.data.scheduleGender,
      scheduleGroupSize: this.data.scheduleGroupSize,
      scheduleGoal: this.data.scheduleGoal,
      preferenceNote: this.data.preferenceNote,
      advancedFilterActive: scheduleService.countActiveFilters(this.data) > 0 || !!this.data.scheduleDate,
    }

    scheduleService.savePreference(preference)
    wx.showToast({ title: '筛选已应用', icon: 'success' })

    setTimeout(() => {
      wx.navigateBack()
    }, 400)
  },
})
