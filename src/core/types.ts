export type IconCategory = 'stay' | 'transport' | 'sight' | 'food' | 'night' | 'leisure'

export type GtaIconKey =
  | 'hotel'
  | 'train'
  | 'airport'
  | 'subway'
  | 'landmark'
  | 'heritage'
  | 'museum'
  | 'nature'
  | 'viewpoint'
  | 'food'
  | 'hotpot'
  | 'snack'
  | 'cafe'
  | 'night'
  | 'bar'
  | 'show'
  | 'shopping'
  | 'market'
  | 'photo'
  | 'custom'

export type TimeSlot = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night'

export interface TimeConstraint {
  type: 'none' | 'hard' | 'soft'
  /** HH:mm when type === 'hard' */
  time?: string
  /** Preferred period when type === 'soft' */
  slot?: TimeSlot
  label?: string
}

export interface Waypoint {
  id: string
  name: string
  iconKey: GtaIconKey
  lng: number
  lat: number
  address?: string
  note?: string
  timeConstraint: TimeConstraint
  checkedIn: boolean
  checkedInAt?: string
  isStart?: boolean
  isEnd?: boolean
}

export interface DayPlan {
  id: string
  dayIndex: number
  date: string
  title: string
  waypoints: Waypoint[]
}

export interface Trip {
  id: string
  title: string
  city: string
  center?: { lng: number; lat: number }
  createdAt: string
  days: DayPlan[]
}

export interface AppSettings {
  deepseekApiKey: string
  deepseekBaseUrl: string
  deepseekModel: string
  amapKey: string
  amapSecurityCode: string
  amapStyleId: string
  keyStorageMode: 'local' | 'session'
  mapTheme: 'dark' | 'light'
  mapMode: 'tactical' | 'amap'
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  toolLogs?: string[]
}

export type ActiveAppMode = 'auto' | 'desktop' | 'mobile' | 'icons'
