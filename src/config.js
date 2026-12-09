import {
  Umbrella, UtensilsCrossed, Music, Mountain, Landmark, Leaf, ShoppingBag,
  Trees, Camera, Gem, Backpack, Sunrise, Moon,
} from 'lucide-react'

// Change the app name here and it updates everywhere.
export const APP_NAME = 'Tabiyui'
export const APP_MEANING = '旅結 · bound together by travel'
export const TAGLINE = 'Find your travel crew'

export const VIBES = [
  { id: 'beach', label: 'Beaches', icon: Umbrella },
  { id: 'food', label: 'Foodie', icon: UtensilsCrossed },
  { id: 'nightlife', label: 'Nightlife', icon: Music },
  { id: 'adventure', label: 'Adventure', icon: Mountain },
  { id: 'culture', label: 'Culture', icon: Landmark },
  { id: 'chill', label: 'Chill', icon: Leaf },
  { id: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { id: 'nature', label: 'Nature', icon: Trees },
  { id: 'photo', label: 'Photography', icon: Camera },
  { id: 'luxury', label: 'Luxury', icon: Gem },
  { id: 'budget', label: 'Budget', icon: Backpack },
  { id: 'early', label: 'Early bird', icon: Sunrise },
  { id: 'nightowl', label: 'Night owl', icon: Moon },
]
export const vibe = (id) => VIBES.find((v) => v.id === id)

export const BUDGETS = [
  { id: '$', label: 'Budget', hint: 'Hostels, street food' },
  { id: '$$', label: 'Mid-range', hint: 'Hotels, nice dinners' },
  { id: '$$$', label: 'Luxury', hint: 'Villas, fine dining' },
]

// Trip cover backgrounds (used when no photo is uploaded).
export const COVERS = [
  'linear-gradient(135deg,#f97316 0%,#db2777 100%)',
  'linear-gradient(135deg,#0ea5e9 0%,#6366f1 100%)',
  'linear-gradient(135deg,#f59e0b 0%,#ef4444 100%)',
  'linear-gradient(135deg,#10b981 0%,#0ea5e9 100%)',
  'linear-gradient(135deg,#8b5cf6 0%,#ec4899 100%)',
  'linear-gradient(135deg,#14b8a6 0%,#84cc16 100%)',
  'linear-gradient(135deg,#334155 0%,#0f172a 100%)',
  'linear-gradient(135deg,#e11d48 0%,#7c3aed 100%)',
]

export const COUNTRIES = [
  ['ae', 'United Arab Emirates'], ['gh', 'Ghana'], ['ng', 'Nigeria'], ['za', 'South Africa'], ['ke', 'Kenya'],
  ['tz', 'Tanzania'], ['ma', 'Morocco'], ['eg', 'Egypt'], ['rw', 'Rwanda'], ['sn', 'Senegal'], ['mu', 'Mauritius'], ['sc', 'Seychelles'],
  ['gb', 'United Kingdom'], ['fr', 'France'], ['es', 'Spain'], ['it', 'Italy'], ['pt', 'Portugal'], ['gr', 'Greece'],
  ['de', 'Germany'], ['nl', 'Netherlands'], ['ch', 'Switzerland'], ['tr', 'Turkey'], ['us', 'United States'],
  ['ca', 'Canada'], ['mx', 'Mexico'], ['br', 'Brazil'], ['co', 'Colombia'], ['jm', 'Jamaica'], ['jp', 'Japan'],
  ['kr', 'South Korea'], ['th', 'Thailand'], ['id', 'Indonesia'], ['vn', 'Vietnam'], ['in', 'India'],
  ['mv', 'Maldives'], ['sg', 'Singapore'], ['qa', 'Qatar'], ['sa', 'Saudi Arabia'], ['au', 'Australia'],
].sort((a, b) => a[1].localeCompare(b[1]))
export const countryName = (code) => COUNTRIES.find((c) => c[0] === code)?.[1] ?? ''

export const REGIONS = [
  { id: 'africa', label: 'Africa', codes: ['gh', 'ng', 'za', 'ke', 'tz', 'ma', 'eg', 'rw', 'sn', 'mu', 'sc'] },
  { id: 'europe', label: 'Europe', codes: ['gb', 'fr', 'es', 'it', 'pt', 'gr', 'de', 'nl', 'ch', 'tr'] },
  { id: 'mideast', label: 'Middle East', codes: ['ae', 'qa', 'sa'] },
  { id: 'americas', label: 'Americas', codes: ['us', 'ca', 'mx', 'br', 'co', 'jm'] },
  { id: 'asia', label: 'Asia', codes: ['jp', 'kr', 'th', 'id', 'vn', 'in', 'mv', 'sg'] },
  { id: 'oceania', label: 'Oceania', codes: ['au'] },
]

export const GENDERS = [
  { id: 'woman', label: 'Woman' }, { id: 'man', label: 'Man' },
  { id: 'nonbinary', label: 'Non-binary' }, { id: 'private', label: 'Prefer not to say' },
]

export const ID_TYPES = [
  { id: 'passport', label: 'Passport' }, { id: 'national', label: 'National ID card' }, { id: 'license', label: "Driver's licence" },
]

// The selfie check asks for a random pose, so an old photo or one taken from someone's profile won't pass.
export const POSES = ['Give a thumbs up', 'Hold up three fingers', 'Touch your left ear', 'Make a peace sign', 'Put your hand on your head', 'Point at the camera']

export const REPORT_REASONS = [
  'Fake profile or scam', 'Harassment or threats', 'Inappropriate photos or messages',
  'Asked for money or bank details', 'Made me feel unsafe in person', 'Underage', 'Something else',
]

export const SAFETY_TIPS = [
  'Video call the crew before you book anything.',
  'Keep chats and payments inside the app until you have met.',
  'Never send money to someone you have not met. Book your own flights and stays.',
  'Share your trip details and arrival time with someone at home.',
  'Meet the crew in a public place first, like the airport or the hotel lobby.',
  'Report anyone who makes you uncomfortable. Reports are confidential.',
]
