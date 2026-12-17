import COUNTRY_NAMES from './countries.json'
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
// Every country, for picking where a trip or idea goes. COUNTRIES above is the short list of popular
// places used for "Dream places".
export const ALL_COUNTRIES = Object.entries(COUNTRY_NAMES).map(([c, n]) => [c.toLowerCase(), n]).sort((a, b) => a[1].localeCompare(b[1]))
export const countryName = (code) => ALL_COUNTRIES.find((c) => c[0] === code)?.[1] ?? ''

const codes = (s) => s.split(' ')
export const REGIONS = [
  { id: 'africa', label: 'Africa', codes: codes('dz ao bj bw bf bi cv cm cf td km cg cd ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu ma mz na ne ng rw st sn sc sl so za ss sd tz tg tn ug zm zw') },
  { id: 'europe', label: 'Europe', codes: codes('ad al am at az ba be bg by ch cy cz de dk ee es fi fr gb ge gr hr hu ie is it li lt lu lv mc md me mk mt nl no pl pt ro rs ru se si sk sm tr ua va xk') },
  { id: 'mideast', label: 'Middle East', codes: codes('ae bh iq ir il jo kw lb om ps qa sa sy ye') },
  { id: 'americas', label: 'Americas', codes: codes('ag ar bb bo br bs bz ca cl co cr cu dm do ec gd gt gy hn ht jm kn lc mx ni pa pe py sr sv tt us uy vc ve') },
  { id: 'asia', label: 'Asia', codes: codes('af bd bn bt cn hk id in jp kg kh kp kr kz la lk mm mn mo mv my np ph pk sg th tj tl tm tw uz vn') },
  { id: 'oceania', label: 'Oceania', codes: codes('au fj fm ki mh nr nz pg pw sb to tv vu ws') },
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
