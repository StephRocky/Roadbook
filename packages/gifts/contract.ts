export const tiers = [
  { amount:600, title:'请作者喝咖啡' },
  { amount:1800, title:'请作者吃顿漂亮饭' },
  { amount:3000, title:'支持作者持续开发' }
]
export interface Card { number:string; date:string; gift:boolean }
export interface Grant { data:string; signature:string }
export interface Receipt {
  id:string; channel:string; amount:number; created:number; state:string; refund:number; card:Card|null; claimed:number|null
}
export interface Portfolio {
  address:string; orders:Receipt[]; grant?:Grant; paused:boolean; expires:number
}
export const states:Record<string,string> = {
  pending:'等待支付结果', review:'待人工核实', paid:'已交付', failed:'未成功', cancelled:'已取消',
  expired:'已失效', refunded:'已全额退款', gift:'作者赠送'
}
export const yuan = (n:number) => '¥'+Number((n/100).toFixed(2))
export const day = (ms:number) => new Date(ms+28800000).toISOString().slice(0,10)
export const localOrigin = (port:number) => 'http://127.0.0.1:'+port
