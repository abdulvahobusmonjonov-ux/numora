import { Hash, History, Settings, Sparkles, type LucideIcon } from 'lucide-react'
import type { Page } from '../../types'

export interface NavItem {
  page: Page
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { page: 'generator', label: 'Generator', icon: Sparkles },
  { page: 'history', label: 'Consumed', icon: History },
  { page: 'number-settings', label: 'Number Settings', icon: Hash },
  { page: 'settings', label: 'Settings', icon: Settings },
]
