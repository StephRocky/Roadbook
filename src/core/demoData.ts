import type { GtaIconKey, TimeConstraint, Trip, Waypoint } from './types'

const ls = (x: number, y: number) => ({
  lng: Number((-118.275 + (x + 118.275) * 3.2).toFixed(5)),
  lat: Number((34.038 + (y - 34.038) * 3.2).toFixed(5))
})

type Row = [string, string, GtaIconKey, number, number, string, string, TimeConstraint, string?, (1 | 2)?]
const mk = (rows: Row[]): Waypoint[] =>
  rows.map(([id, name, iconKey, x, y, address, note, timeConstraint, checkedInAt, role]) => ({
    id, name, iconKey, ...ls(x, y), address, note, timeConstraint,
    checkedIn: !!checkedInAt, checkedInAt,
    ...(role === 1 ? { isStart: true } : role === 2 ? { isEnd: true } : {})
  }))

export function createDemoTrip(): Trip {
  return {
    id: 'trip_los_santos_gta_demo_10x',
    createdAt: '2026-12-11T09:00:00.000Z',
    stops: [
      {
        id: 'stop_los_santos',
        name: '洛圣都',
        title: '洛圣都 48H 漫游档案',
        scope: 'city',
        center: { lng: -118.275, lat: 34.038 },
        days: [
          {
            id: 'day_1', dayIndex: 1, date: '2026-12-12', title: '西海岸日落与市中心行动',
            routeDrawn: true,
            waypoints: mk([
              ['wp_ls_101','洛圣都国际机场 (LSIA)','airport',-118.3412,33.9545,'南洛圣都 · LSIA 航站楼','航班落地，提取载具开启城市漫游',{ type:'hard', time:'09:30', label:'09:30' },'09:34',1],
              ['wp_ls_102','罗克福德山安全屋','hotel',-118.3185,34.0684,'罗克福德山 · 遗产大道 84 号','停放载具、更换装备并休整补给',{ type:'none' },'10:18'],
              ['wp_ls_103','德尔佩罗码头 & 维斯普奇海滩','nature',-118.3885,34.0342,'西海岸 · 德尔佩罗木栈道','太平洋海风、摩天轮与沙滩漫步',{ type:'soft', slot:'morning', label:'上午' }],
              ['wp_ls_104','澎湃汉堡（罗克福德大道店）','snack',-118.3082,34.0628,'罗克福德大道 · 商业中心','双层芝士堡与经典奶昔能量补给',{ type:'soft', slot:'noon', label:'中午' }],
              ['wp_ls_105','好麦坞星光大道 & 东方剧院','show',-118.2942,34.0846,'西好麦坞 · 好麦坞大道','硬时间锚点：下午三点首映礼红毯',{ type:'hard', time:'15:00', label:'15:00' }],
              ['wp_ls_106','花园银行大厦观景台','landmark',-118.2718,34.0482,'洛圣都市中心 · 佩洛广场','登顶城市最高天际线与金融区全景',{ type:'none' }],
              ['wp_ls_107','伽利略天文台（好麦坞山顶）','viewpoint',-118.2982,34.1262,'好麦坞山脊 · 伽利略盘山道','俯瞰整座洛圣都霓虹灯海与山脊夜风',{ type:'soft', slot:'night', label:'夜景' },undefined,2]
            ])
          },
          {
            id: 'day_2', dayIndex: 2, date: '2026-12-13', title: '老城街头与海港霓虹',
            routeDrawn: true,
            waypoints: mk([
              ['wp_ls_201','罗克福德山安全屋出发','hotel',-118.3185,34.0684,'罗克福德山 · 遗产大道 84 号','检查胎压与涂装，准备东区巡航',{ type:'none' },undefined,1],
              ['wp_ls_202','洛圣都改车王（伯顿总店）','shopping',-118.2886,34.0725,'伯顿区 · 拉斯拉古纳斯大道','升级涡轮增压、碳纤维尾翼与底盘霓虹灯',{ type:'soft', slot:'morning', label:'上午' }],
              ['wp_ls_203','格罗夫街（戴维斯老城区）','heritage',-118.2582,33.9912,'戴维斯区 · 格罗夫街环岛','传奇环形死胡同与复古街头涂鸦墙致敬',{ type:'none' }],
              ['wp_ls_204','拉梅萨复古车库咖啡馆','cafe',-118.2124,34.0285,'拉梅萨工业区 · 流行街','东区独立手冲咖啡与黑胶唱片淘货',{ type:'soft', slot:'afternoon', label:'下午' }],
              ['wp_ls_205','镜公园湖畔精酿酒馆','bar',-118.2078,34.0582,'镜公园 · 东镜湖环路','湖畔落日精酿与独立乐队演出',{ type:'soft', slot:'evening', label:'晚餐' }],
              ['wp_ls_206','钻石度假村 & 霓虹夜景','night',-118.2022,34.0842,'东好麦坞 · 镜公园大道北端','顶层无边泳池派对，48H 行动圆满收官',{ type:'hard', time:'21:00', label:'21:00' },undefined,2]
            ])
          }
        ]
      }
    ]
  }
}
