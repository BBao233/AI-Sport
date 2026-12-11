const coachConfig = require('../config/ai-coach')

const SAFETY_NOTE =
  '如有持续疼痛、伤病、疾病或特殊体质，请优先咨询医生、校内老师或专业教练。'

function requestRemoteAnswer(question) {
  return new Promise((resolve, reject) => {
    if (!coachConfig.apiUrl) {
      reject(new Error('AI coach API endpoint is not configured'))
      return
    }

    wx.request({
      url: coachConfig.apiUrl,
      method: 'POST',
      header: {
        'content-type': 'application/json',
      },
      data: {
        question,
      },
      timeout: coachConfig.requestTimeoutMs,
      success: (response) => {
        let body = response.data
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body)
          } catch (error) {
            reject(new Error('AI coach API returned invalid JSON'))
            return
          }
        }

        if (response.statusCode === 200 && body && body.answer) {
          resolve({
            answer: body.answer,
            source: body.mode === 'remote' ? 'remote' : 'local',
          })
          return
        }

        reject(new Error(`AI coach API failed with status ${response.statusCode}`))
      },
      fail: reject,
    })
  })
}

function includesAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword))
}

function getLocalAnswer(question) {
  const normalized = question.toLowerCase()

  if (includesAny(normalized, ['膝盖', '疼', '受伤', '痛', '拉伤'])) {
    return [
      '先别硬扛。哪一下会疼，就先停那个动作，换成幅度小、不疼的做法。',
      '如果疼了好几天，或者走路也疼，去校医院看一下。',
      SAFETY_NOTE,
    ].join('\n\n')
  }

  if (includesAny(normalized, ['深蹲', '动作', '不标准', '发力'])) {
    return [
      '先求稳，不求次数。脚踩实，下蹲时身体别往前扑，起来时膝盖和屁股一起用力。',
      '可以先徒手做 8 到 10 个，觉得稳了再加。首页的动作检测也能帮你数。',
    ].join('\n\n')
  }

  if (includesAny(normalized, ['食堂', '减脂', '热量', '点菜', '吃'])) {
    return [
      '减脂先选有蛋白的菜，再加蔬菜，主食按今天练没练来留。',
      '鱼、蛋、鸡胸、豆腐都行，油汁多的少盛一点，主食不用完全不吃。记上一餐，比算得很准更有用。',
    ].join('\n\n')
  }

  if (includesAny(normalized, ['增肌', '蛋白', '晚餐', '力量'])) {
    return [
      '增肌的晚餐别只吃肉，也要有米饭或面，不然练完不好恢复。',
      '可以是鸡肉、鱼、牛肉或豆腐，配一份主食和蔬菜。练的日子可以比休息日多吃一点。',
    ].join('\n\n')
  }

  if (includesAny(normalized, ['一周', '一次', '新手', '开始', '不运动'])) {
    return [
      '刚开始先保证这周能练到，比一次练很狠更有用。',
      '这周做两次就够：一次 20 分钟力量，一次快走或轻松打球。练完在运动页记一笔。',
    ].join('\n\n')
  }

  return [
    '你可以再说具体一点：是想减脂、增肌，还是动作不会做？',
    '现在一周大概动几次，问题出在食堂、健身房，还是自己练的时候？',
  ].join('\n\n')
}

async function askCoach(question) {
  try {
    return await requestRemoteAnswer(question)
  } catch (error) {
    if (!coachConfig.useLocalFallback) {
      throw error
    }

    console.warn('[Coach] remote answer unavailable, falling back locally', error)
    return {
      answer: getLocalAnswer(question),
      source: 'local',
    }
  }
}

module.exports = {
  askCoach,
}
