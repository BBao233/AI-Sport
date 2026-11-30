const dailyTopic = {
  title: '食堂减脂餐最难坚持哪一步？',
  desc: '可以聊点餐经验、记录麻烦点，也可以分享今天吃了什么。',
  tags: ['每日话题', '减脂', '校园饮食'],
}

const topicMessages = [
  {
    id: 1,
    type: 'system',
    content: '今日讨论已开启。先围绕话题交流，保持友好和具体。',
  },
]

const quickReplies = ['我也卡在热量估算', '想看食堂低卡推荐', '记录太麻烦了', '今天我吃了高蛋白']

module.exports = {
  dailyTopic,
  topicMessages,
  quickReplies,
}
