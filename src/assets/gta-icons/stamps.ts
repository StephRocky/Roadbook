import type { GtaIconKey } from '@/core/types'

// Original monoline pictograms. Keep the same waypoint keys for portable Markdown.
const paths: Record<GtaIconKey,string> = {
  hotel: 'M10 30V14m0 10h24v6m0-6v-5H21v5m-7-5h3',
  train: 'M14 26V15Q14 10 22 10T30 15V26H14ZM14 20H30M18 23h.5m7 0h.5M18 26l-5 7m13-7 5 7m-15-3h12',
  airport: 'M10 24l10-5v-7q2-5 4 0v7l10 5v3l-10-2v5l3 3H17l3-3v-5l-10 2Z',
  subway: 'M13 31V20a9 9 0 0 1 18 0v11M18 26V17h8v9ZM18 22h8m-7 5-2 4m8-4 2 4',
  landmark: 'M22 9l3 9 9 3-9 3-3 10-3-10-9-3 9-3Z',
  heritage: 'M10 19q7-1 12-8 5 7 12 8H10Zm4 1v11m16-11v11m-19 0h22m-14 0v-7h6v7',
  museum: 'M11 18l11-7 11 7ZM15 22v6m7-6v6m7-6v6m-18 4h22',
  nature: 'M9 29l10-15 10 15H9Zm15-8 4-5 7 13h-6M16 19l3 2 3-2',
  viewpoint: 'M9 22Q22 5 35 22 22 39 9 22ZM27 22a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  food: 'M13 12v8q4 5 8 0v-8m-4 0v20m13 0V12q-6 4-5 12h5',
  hotpot: 'M10 23h24q-2 9-12 9t-12-9Zm12-4q5-5 0-9 0 5-5 6m10 3 2-4',
  snack: 'M10 22h24q-2 9-12 9t-12-9Zm5-4 14-7m-7 7 10-3',
  cafe: 'M11 18h17v6a8.5 7 0 0 1-17 0Zm17 1h2a4 4 0 0 1 0 8h-2m-11-13 1-3m5 3 1-3',
  night: 'M22 10a12 12 0 1 0 12 15 11 11 0 0 1-12-15Zm7 3v6m-3-3h6',
  bar: 'M11 14h22L22 25Zm11 11v7m-6 0h12M16 19h12',
  show: 'M11 15h22v4a3 3 0 0 0 0 6v4H11v-4a3 3 0 0 0 0-6Zm14 0v3m0 4v1m0 4v2',
  shopping: 'M13 17h18l2 14H11Zm5 3v-5a4 4 0 1 1 8 0v5',
  market: 'M10 21l4-8h16l4 8H10Zm4 1v9h16v-9m-11 9v-6h6v6',
  photo: 'M10 17h7l2-4h6l2 4h7v14H10ZM27 23a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  custom: 'M22 34Q13 25 13 19a9 9 0 1 1 18 0q0 6-9 15ZM25 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
}

export function stampBody(key: GtaIconKey) {
  return `<g fill="none" stroke="currentColor"><circle cx="22" cy="22" r="20" stroke-width="2.4" stroke-dasharray="4 1.7"/><path d="${paths[key]}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.8"/></g>`
}
