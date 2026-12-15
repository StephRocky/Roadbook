import type { Card } from './contract'

// The attachment and the PNG are rendered from the same public fields.
export function postcard(card:Card) {
  if(!/^RB-[A-F0-9]{16}$/.test(card.number)||!/^\d{4}-\d{2}-\d{2}$/.test(card.date)) throw Error('纪念卡资料异常')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760">
  <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#f4b775"/><stop offset="1" stop-color="#ffdf95"/></linearGradient></defs>
  <rect width="1200" height="760" fill="#fff3d8"/>
  <g transform="translate(32 32)">
    <rect width="1136" height="474" fill="url(#sky)"/>
    <circle cx="822" cy="208" r="140" fill="#ffedb4"/>
    <path fill="#d87b45" d="M0 214 119 170 174 202 201 204 239 152 313 148 322 205 391 219 428 256 495 245 537 191 583 191 595 226 709 268 777 289 921 218 1000 228 1076 178 1136 162V474H0Z"/>
    <path fill="#93462e" d="M0 168 58 174 87 260 244 280 457 332 647 286 726 275 879 297 1038 230 1136 210V474H0Z"/>
    <path fill="#555333" d="M0 268Q282 306 373 342T704 322Q933 289 1136 301V474H0Z"/>
    <path fill="#263e36" d="M0 317Q160 315 377 386T742 365Q907 335 1136 376V474H0Z"/>
    <path fill="#f9be70" d="M269 474Q382 402 631 382T655 321Q1001 371 788 402T699 474Z"/>
    <path fill="none" stroke="#463d2b" stroke-width="6" stroke-dasharray="35 17" d="M480 474Q502 432 681 396T706 333"/>
    <g stroke="#24392e" fill="none" stroke-linecap="round" stroke-width="30">
    <path d="M154 418V184M154 311Q95 311 95 272V251M154 273Q209 273 209 244V220"/>
    <path stroke-width="16" d="M1020 375V263M1020 345Q980 345 980 312M1020 310Q1055 310 1055 280"/></g>
    <g fill="#443827" font-family="sans-serif"><text x="48" y="73" font-size="28" letter-spacing="6" font-weight="700">ROADBOOK  /  01</text>
    <text x="1088" y="73" text-anchor="end" font-size="26" letter-spacing="4">WILD HIGHWAY</text></g>
  </g>
  <g fill="#213d36" font-family="sans-serif">
    <text x="72" y="605" font-size="52" font-weight="bold">荒野公路</text>
    <text x="72" y="677" font-size="33">谢谢你，愿每一段旅途都有风景。</text>
    <text x="1128" y="604" text-anchor="end" font-size="30">${card.gift?'作者赠送 · ':''}${card.date}</text>
    <text x="1128" y="677" text-anchor="end" font-family="monospace" font-size="30">${card.number}</text>
  </g></svg>`
}
