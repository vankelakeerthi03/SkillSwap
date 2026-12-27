import {
  BarChart3,
  Briefcase,
  Cloud,
  Code2,
  Compass,
  Cpu,
  Database,
  Globe,
  HeartHandshake,
  Languages,
  Megaphone,
  MessageCircle,
  Palette,
  PenTool,
  Shield,
  Sigma,
  Smartphone,
  Sparkles,
  TrendingUp,
} from 'lucide-react'

const ICON_MAP = {
  'code-2': Code2,
  globe: Globe,
  smartphone: Smartphone,
  'bar-chart-3': BarChart3,
  sparkles: Sparkles,
  cpu: Cpu,
  database: Database,
  cloud: Cloud,
  shield: Shield,
  palette: Palette,
  'pen-tool': PenTool,
  megaphone: Megaphone,
  'message-circle': MessageCircle,
  languages: Languages,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  sigma: Sigma,
  compass: Compass,
  'heart-handshake': HeartHandshake,
}

export function getCategoryIcon(iconKey) {
  return ICON_MAP[iconKey] || Sparkles
}

export const PROFICIENCY_META = {
  BEGINNER: { label: 'Beginner', color: 'bg-sky-500/15 text-sky-300 border-sky-400/30', percent: 28 },
  INTERMEDIATE: { label: 'Intermediate', color: 'bg-violet-500/15 text-violet-300 border-violet-400/30', percent: 56 },
  ADVANCED: { label: 'Advanced', color: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30', percent: 82 },
  EXPERT: { label: 'Expert', color: 'bg-pink-500/15 text-pink-300 border-pink-400/30', percent: 100 },
}

export const LEARNING_STYLES = [
  { value: 'FLEXIBLE', label: 'Flexible' },
  { value: 'ONE_ON_ONE', label: '1-on-1 Guided Sessions' },
  { value: 'PROJECT_BASED', label: 'Project-Based Learning' },
  { value: 'HANDS_ON', label: 'Hands-On Practice' },
  { value: 'THEORY_FIRST', label: 'Concept & Theory First' },
]

export const AVAILABILITY_OPTIONS = [
  'Weekday Mornings',
  'Weekday Afternoons',
  'Weekday Evenings',
  'Weekend Mornings',
  'Weekend Afternoons',
  'Weekend Evenings',
  'Flexible Schedule',
]

export const DURATION_OPTIONS = [30, 45, 60, 90, 120]
