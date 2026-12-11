import type { Trip } from './types'

export function createDemoTrip(): Trip {
  return {
    id: 'trip_chengdu_gta_demo',
    title: '成都 48H 战术漫游档案',
    city: '成都',
    createdAt: '2026-12-11T09:00:00.000Z',
    days: [
      {
        id: 'day_1',
        dayIndex: 1,
        date: '2026-12-12',
        title: '老城茶烟与锦江夜色',
        waypoints: [
          {
            id: 'wp_101',
            name: '成都东站',
            iconKey: 'train',
            lng: 104.1414,
            lat: 30.6295,
            address: '成华区邛崃山路333号',
            note: '高铁抵达，开启战术雷达',
            timeConstraint: { type: 'hard', time: '09:30', label: '09:30' },
            checkedIn: true,
            checkedInAt: '09:34',
            isStart: true
          },
          {
            id: 'wp_102',
            name: '博舍酒店（太古里安全屋）',
            iconKey: 'hotel',
            lng: 104.0825,
            lat: 30.6524,
            address: '锦江区笔帖式街81号',
            note: '寄存行李并休整补给',
            timeConstraint: { type: 'none' },
            checkedIn: true,
            checkedInAt: '10:22'
          },
          {
            id: 'wp_103',
            name: '人民公园 · 鹤鸣茶社',
            iconKey: 'cafe',
            lng: 104.0569,
            lat: 30.6578,
            address: '青羊区祠堂街9号',
            note: '竹椅盖碗茶，沉浸式慢节奏',
            timeConstraint: { type: 'soft', slot: 'morning', label: '上午' },
            checkedIn: false
          },
          {
            id: 'wp_104',
            name: '宽窄巷子',
            iconKey: 'heritage',
            lng: 104.0531,
            lat: 30.6634,
            address: '青羊区长顺上街127号',
            note: '青砖川西老院落与特色小吃',
            timeConstraint: { type: 'none' },
            checkedIn: false
          },
          {
            id: 'wp_105',
            name: '蜀风雅韵川剧变脸',
            iconKey: 'show',
            lng: 104.0504,
            lat: 30.6589,
            address: '青羊区琴台路23号',
            note: '硬时间锚点：下午三点开演',
            timeConstraint: { type: 'hard', time: '15:00', label: '15:00' },
            checkedIn: false
          },
          {
            id: 'wp_106',
            name: '五里关火锅（奎星楼）',
            iconKey: 'hotpot',
            lng: 104.0521,
            lat: 30.6669,
            address: '青羊区奎星楼街',
            note: '牛油锅底 + 耙牛肉补给站',
            timeConstraint: { type: 'soft', slot: 'evening', label: '晚餐' },
            checkedIn: false
          },
          {
            id: 'wp_107',
            name: '安顺廊桥 & 九眼桥',
            iconKey: 'night',
            lng: 104.0888,
            lat: 30.6416,
            address: '锦江区滨江东路',
            note: '锦江金色灯光倒影 + 河岸微醺',
            timeConstraint: { type: 'soft', slot: 'night', label: '夜景' },
            checkedIn: false,
            isEnd: true
          }
        ]
      },
      {
        id: 'day_2',
        dayIndex: 2,
        date: '2026-12-13',
        title: '国宝清晨与工业文创',
        waypoints: [
          {
            id: 'wp_201',
            name: '博舍酒店出发',
            iconKey: 'hotel',
            lng: 104.0825,
            lat: 30.6524,
            address: '锦江区笔帖式街81号',
            note: '退房寄存，早起出发',
            timeConstraint: { type: 'none' },
            checkedIn: false,
            isStart: true
          },
          {
            id: 'wp_202',
            name: '大熊猫繁育研究基地',
            iconKey: 'nature',
            lng: 104.1456,
            lat: 30.7387,
            address: '成华区熊猫大道1375号',
            note: '趁花花活跃时段看国宝',
            timeConstraint: { type: 'soft', slot: 'morning', label: '上午' },
            checkedIn: false
          },
          {
            id: 'wp_203',
            name: '东郊记忆文创园',
            iconKey: 'market',
            lng: 104.1227,
            lat: 30.6681,
            address: '成华区建设南支路4号',
            note: '红砖工业风 + 成都大字打卡墙',
            timeConstraint: { type: 'none' },
            checkedIn: false
          },
          {
            id: 'wp_204',
            name: '建设路小吃街',
            iconKey: 'snack',
            lng: 104.1047,
            lat: 30.6713,
            address: '成华区建设巷',
            note: '烤苕皮、蛋烘糕、冰粉全收割',
            timeConstraint: { type: 'soft', slot: 'afternoon', label: '下午' },
            checkedIn: false
          },
          {
            id: 'wp_205',
            name: '成都太古里 & IFS',
            iconKey: 'shopping',
            lng: 104.0811,
            lat: 30.6537,
            address: '锦江区中纱帽街8号',
            note: '爬墙熊猫机位 & 伴手礼采购',
            timeConstraint: { type: 'none' },
            checkedIn: false
          },
          {
            id: 'wp_206',
            name: '成都双流国际机场',
            iconKey: 'airport',
            lng: 103.9471,
            lat: 30.5785,
            address: '双流区机场南二路',
            note: '返程登机，任务圆满完成',
            timeConstraint: { type: 'hard', time: '20:30', label: '20:30' },
            checkedIn: false,
            isEnd: true
          }
        ]
      }
    ]
  }
}
