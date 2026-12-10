// Sample trips and ideas, shown on Discover while there are few real trips, so a new app doesn't look empty.
// They are clearly labelled "Sample" in the app, have no host and can't be joined: tapping one starts the
// person's own real trip (or idea) with the details filled in. They disappear once there are enough real trips.
import { COVERS } from './config.js'

export const SAMPLES_UNTIL = 30 // real upcoming trips needed before samples are hidden

// [destination, country, lat, lon, budget, vibes, [plans]]
const PLACES = [
  ['Zanzibar', 'tz', -6.165, 39.202, '$$', ['beach', 'food', 'chill'], ['Beach days in Nungwi, a spice farm tour, sunset dhow cruise and seafood at Forodhani night market.', 'Stone Town wander, snorkelling at Mnemba and a lazy week by the sea. Splitting a villa.']],
  ['Kilimanjaro', 'tz', -3.067, 37.356, '$$$', ['adventure', 'nature', 'early'], ['Machame route, 7 days with a registered guide. Looking for fit, patient people who want to reach the top together.']],
  ['Cape Town', 'za', -33.925, 18.424, '$$', ['adventure', 'food', 'nature', 'photo'], ['Table Mountain hike, Cape Point drive, penguins at Boulders and a day in the winelands.', 'Garden Route road trip from Cape Town to Plett. Shared car, shared fuel, lots of stops.']],
  ['Marrakech', 'ma', 31.629, -7.981, '$$', ['culture', 'shopping', 'food', 'photo'], ['Souks, Jardin Majorelle, a night in the Agafay desert and a proper hammam.', 'Riad in the medina, cooking class, and a day trip to the Atlas mountains.']],
  ['Essaouira', 'ma', 31.513, -9.77, '$', ['beach', 'chill', 'budget'], ['Windy beach town, surf lessons, fresh fish at the port and slow mornings.']],
  ['Maasai Mara', 'ke', -1.5, 35.14, '$$$', ['nature', 'adventure', 'photo', 'early'], ['3-day safari in a shared jeep. Early game drives, hoping to catch the migration.']],
  ['Diani Beach', 'ke', -4.28, 39.59, '$$', ['beach', 'chill', 'adventure'], ['White sand, kite surfing, and a dhow trip to Wasini island to see dolphins.']],
  ['Nairobi', 'ke', -1.286, 36.817, '$', ['culture', 'nightlife', 'food'], ['Giraffe centre, Nairobi National Park at sunrise, then the city by night.']],
  ['Cairo', 'eg', 30.044, 31.236, '$', ['culture', 'photo', 'budget'], ['Pyramids at Giza, the Grand Egyptian Museum and a felucca on the Nile.', 'Cairo then an overnight train to Luxor and Aswan. History all week.']],
  ['Dahab', 'eg', 28.5, 34.51, '$', ['beach', 'adventure', 'budget', 'chill'], ['Diving the Blue Hole, a Sinai sunrise hike and cheap, chill evenings by the Red Sea.']],
  ['Kigali', 'rw', -1.944, 30.06, '$$', ['nature', 'culture', 'adventure'], ['Kigali for two days, then Volcanoes National Park to see the gorillas. Permits booked early.']],
  ['Lagos', 'ng', 6.524, 3.379, '$$', ['nightlife', 'food', 'shopping'], ['Detty December: beach clubs, concerts, Lekki market and a lot of jollof.', 'Weekend in Lagos for Afrobeats shows and the best suya we can find.']],
  ['Dakar', 'sn', 14.716, -17.467, '$', ['culture', 'beach', 'food'], ['Gorée Island, the Pink Lake, surfing at Ngor and thieboudienne every day.']],
  ['Accra', 'gh', 5.604, -0.187, '$', ['nightlife', 'food', 'culture', 'beach'], ['Accra for December: Labadi beach, Jamestown, art galleries and parties every night.', 'Weekend in Accra: Kwame Nkrumah park, Osu, and chop bar tours.']],
  ['Cape Coast', 'gh', 5.105, -1.246, '$', ['culture', 'nature', 'beach'], ['Cape Coast Castle, Kakum canopy walk and a couple of quiet beach days.']],
  ['Mauritius', 'mu', -20.16, 57.5, '$$$', ['beach', 'luxury', 'chill'], ['Lagoon swimming, catamaran to Île aux Cerfs and the Seven Coloured Earths.']],
  ['Seychelles', 'sc', -4.68, 55.49, '$$$', ['beach', 'luxury', 'nature', 'photo'], ['Island hopping Mahé, Praslin and La Digue by bike. Anse Source d\'Argent at sunset.']],
  ['Lisbon', 'pt', 38.722, -9.139, '$$', ['culture', 'food', 'nightlife'], ['Tram 28, Alfama, pastéis de nata, a day in Sintra and Bairro Alto at night.', 'Lisbon then down to the Algarve for beach days in Lagos.']],
  ['Barcelona', 'es', 41.39, 2.17, '$$', ['culture', 'beach', 'nightlife', 'food'], ['Sagrada Família, tapas crawls in El Born, beach afternoons and late nights.']],
  ['Ibiza', 'es', 38.91, 1.43, '$$$', ['nightlife', 'beach', 'luxury'], ['Opening parties season. Villa with a pool, beach by day, clubs by night.']],
  ['Paris', 'fr', 48.857, 2.352, '$$$', ['culture', 'food', 'shopping', 'photo'], ['Museums, Montmartre, a picnic by the Eiffel Tower and too many croissants.', 'Christmas markets and lights in Paris. Cosy and touristy on purpose.']],
  ['Amsterdam', 'nl', 52.37, 4.9, '$$', ['culture', 'nightlife', 'chill'], ['Bikes, canals, the Rijksmuseum and a day trip to see the tulip fields.']],
  ['Santorini', 'gr', 36.393, 25.461, '$$$', ['beach', 'luxury', 'photo', 'chill'], ['Oia sunsets, a catamaran day, black sand beaches and too many photos.', 'Athens for two days then the ferry to Santorini and Naxos.']],
  ['Rome', 'it', 41.903, 12.496, '$$', ['culture', 'food', 'photo'], ['Colosseum, Vatican, Trastevere dinners and gelato twice a day.']],
  ['Amalfi Coast', 'it', 40.634, 14.602, '$$$', ['beach', 'food', 'luxury', 'photo'], ['Positano, a boat to Capri, lemon everything and the Path of the Gods hike.']],
  ['Istanbul', 'tr', 41.008, 28.978, '$$', ['culture', 'food', 'shopping'], ['Hagia Sophia, the Grand Bazaar, a Bosphorus cruise and breakfast that lasts two hours.']],
  ['Cappadocia', 'tr', 38.643, 34.828, '$$', ['adventure', 'photo', 'early', 'nature'], ['Sunrise hot air balloon, cave hotel, and hiking the valleys.']],
  ['London', 'gb', 51.507, -0.128, '$$$', ['culture', 'shopping', 'nightlife', 'food'], ['Museums, markets, a West End show and Notting Hill. First time for most of us.', 'Notting Hill Carnival weekend. Bring energy.']],
  ['Edinburgh', 'gb', 55.953, -3.188, '$$', ['culture', 'nature', 'photo'], ['Fringe festival week: shows every night and Arthur\'s Seat in the morning.']],
  ['Berlin', 'de', 52.52, 13.405, '$', ['nightlife', 'culture', 'budget'], ['History by day, clubs by night. Hostel or a shared flat in Kreuzberg.']],
  ['Interlaken', 'ch', 46.686, 7.863, '$$$', ['adventure', 'nature', 'photo'], ['Paragliding, lake Brienz, Jungfraujoch and a lot of fondue.']],
  ['Dubai', 'ae', 25.204, 55.27, '$$$', ['luxury', 'shopping', 'nightlife', 'adventure'], ['Desert safari, Burj Khalifa, beach clubs and the Dubai Mall.', 'Long weekend in Dubai: brunch, dune bashing and Global Village.']],
  ['Doha', 'qa', 25.285, 51.531, '$$', ['culture', 'luxury', 'adventure'], ['Museum of Islamic Art, Souq Waqif and a desert trip to the Inland Sea.']],
  ['AlUla', 'sa', 26.617, 37.917, '$$$', ['culture', 'nature', 'photo', 'adventure'], ['Hegra tombs, Elephant Rock at sunset and stargazing in the desert.']],
  ['Bali', 'id', -8.507, 115.263, '$$', ['chill', 'nature', 'beach', 'food'], ['Ubud rice terraces, a Mount Batur sunrise trek, then beach days in Canggu.', 'Two weeks in Bali and the Gili Islands. Villa share, scooters, snorkelling.']],
  ['Bangkok', 'th', 13.756, 100.502, '$', ['food', 'nightlife', 'shopping', 'budget'], ['Street food, temples, rooftop bars and the floating markets.']],
  ['Phuket', 'th', 7.88, 98.39, '$$', ['beach', 'nightlife', 'adventure'], ['Phi Phi and James Bond island boat days, Old Town and night markets.']],
  ['Chiang Mai', 'th', 18.788, 98.985, '$', ['culture', 'nature', 'chill', 'budget'], ['Temples, an ethical elephant sanctuary, cooking class and the night bazaar.']],
  ['Tokyo', 'jp', 35.676, 139.65, '$$$', ['culture', 'food', 'shopping', 'nightlife'], ['Shibuya, Akihabara, ramen crawls, a day in Hakone to see Mount Fuji.', 'Cherry blossom season in Tokyo and Kyoto. Booking early.']],
  ['Kyoto', 'jp', 35.012, 135.768, '$$', ['culture', 'photo', 'early'], ['Fushimi Inari at dawn, bamboo forest, tea ceremony and a day in Nara.']],
  ['Seoul', 'kr', 37.567, 126.978, '$$', ['shopping', 'food', 'nightlife', 'culture'], ['K-beauty shopping, Korean BBQ, palaces in hanbok and Hongdae nights.']],
  ['Hanoi', 'vn', 21.028, 105.854, '$', ['food', 'culture', 'budget'], ['Old Quarter street food, then an overnight cruise in Ha Long Bay.', 'North Vietnam loop: Hanoi, Sapa rice terraces and Ninh Binh by bike.']],
  ['Maldives', 'mv', 4.175, 73.509, '$$$', ['beach', 'luxury', 'chill'], ['Local island guesthouse to keep costs down, plus one splurge night in a water villa.']],
  ['Goa', 'in', 15.3, 74.12, '$', ['beach', 'nightlife', 'chill', 'budget'], ['Beach shacks, sunset parties in the north and quiet beaches in the south.']],
  ['Jaipur', 'in', 26.912, 75.787, '$', ['culture', 'shopping', 'photo'], ['Golden triangle: Delhi, Agra for the Taj Mahal and Jaipur\'s pink city.']],
  ['Singapore', 'sg', 1.352, 103.82, '$$$', ['food', 'shopping', 'culture'], ['Hawker centres, Gardens by the Bay, Sentosa and Marina Bay at night.']],
  ['Rio de Janeiro', 'br', -22.907, -43.173, '$$', ['beach', 'nightlife', 'adventure', 'photo'], ['Carnival in Rio. Samba parades, blocos and Copacabana.', 'Christ the Redeemer, Sugarloaf, Ipanema and a favela tour with a local guide.']],
  ['Cartagena', 'co', 10.391, -75.479, '$$', ['beach', 'culture', 'nightlife'], ['Walled city, Rosario islands boat day, salsa in Getsemaní.']],
  ['Medellín', 'co', 6.244, -75.581, '$', ['culture', 'nightlife', 'nature', 'budget'], ['Comuna 13, coffee farm tour and a day trip to Guatapé.']],
  ['Mexico City', 'mx', 19.433, -99.133, '$$', ['food', 'culture', 'nightlife'], ['Tacos at every corner, Teotihuacán at sunrise and Lucha Libre.']],
  ['Tulum', 'mx', 20.211, -87.465, '$$', ['beach', 'chill', 'adventure', 'nature'], ['Cenote swimming, Mayan ruins by the sea and beach days.']],
  ['New York', 'us', 40.713, -74.006, '$$$', ['culture', 'shopping', 'food', 'nightlife'], ['Broadway, Central Park, Brooklyn and rooftop bars. A week is never enough.', 'New Year\'s Eve in New York. Times Square or a rooftop, we decide together.']],
  ['Miami', 'us', 25.762, -80.192, '$$$', ['beach', 'nightlife', 'luxury'], ['South Beach, Wynwood walls and a boat day. Summer vibes.']],
  ['Negril', 'jm', 18.268, -78.348, '$$', ['beach', 'chill', 'nightlife', 'food'], ['Seven Mile Beach, Rick\'s Café cliff jumping and jerk chicken every day.']],
  ['Banff', 'ca', 51.178, -115.571, '$$', ['nature', 'adventure', 'photo', 'early'], ['Lake Louise, Moraine Lake at sunrise, hiking and hot springs.']],
  ['Toronto', 'ca', 43.653, -79.383, '$$', ['culture', 'food', 'nightlife'], ['Caribana weekend in Toronto, plus a day at Niagara Falls.']],
  ['Sydney', 'au', -33.869, 151.209, '$$$', ['beach', 'culture', 'nightlife'], ['Bondi to Coogee walk, the Opera House, Blue Mountains day trip.']],
  ['Cairns', 'au', -16.92, 145.77, '$$', ['nature', 'adventure', 'beach'], ['Great Barrier Reef diving and the Daintree rainforest.']],
]

// A small fixed random generator, so samples look the same every time on every device.
function rng(seed) { return () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

let cached = null, cachedDay = ''
// About 90 upcoming sample trips, spread over the next 10 months.
export function sampleTrips() {
  const today = iso(new Date())
  if (cached && cachedDay === today) return cached
  const r = rng(7)
  const out = []
  PLACES.forEach(([destination, country, lat, lon, budget, vibes, plans], i) => {
    plans.forEach((description, j) => {
      const copies = plans.length === 1 && i % 3 === 0 ? 2 : 1 // a few places get a second, later trip
      for (let k = 0; k < copies; k++) {
        const start = new Date(); start.setHours(0, 0, 0, 0)
        start.setDate(start.getDate() + 6 + Math.floor(r() * 290))
        const end = new Date(start); end.setDate(end.getDate() + 3 + Math.floor(r() * 9))
        out.push({
          id: `sample_${i}_${j}_${k}`, sample: true, destination, country, destLat: lat, destLon: lon,
          start: iso(start), end: iso(end), groupSize: 3 + Math.floor(r() * 6), budget, vibes, description,
          cover: COVERS[(i + j + k) % COVERS.length], members: [], plan: [], photos: [], travel: {},
        })
      }
    })
  })
  cached = out.sort((a, b) => a.start.localeCompare(b.start)); cachedDay = today
  return cached
}

// Sample ideas for the Ideas view.
export function sampleIdeas() {
  const month = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
  return [
    ['Zanzibar', 'tz', -6.165, 39.202, month(3), 'A week of beaches, spice tours and seafood. Anyone?'],
    ['Cape Town', 'za', -33.925, 18.424, month(4), 'Table Mountain, wine farms and the Garden Route.'],
    ['Bali', 'id', -8.507, 115.263, '', 'Two weeks, villa share, scooters. Dates flexible.'],
    ['Tokyo', 'jp', 35.676, 139.65, month(5), 'First time in Japan. Food, anime, Mount Fuji.'],
    ['Marrakech', 'ma', 31.629, -7.981, month(2), 'Souks, desert camp under the stars, hammam.'],
    ['Lagos', 'ng', 6.524, 3.379, month(12), 'Detty December. Concerts and beach clubs.'],
    ['Santorini', 'gr', 36.393, 25.461, month(6), 'Island hopping in the Greek islands.'],
    ['Rio de Janeiro', 'br', -22.907, -43.173, '', 'Carnival one day. Who\'s serious about it?'],
    ['Dubai', 'ae', 25.204, 55.27, month(1), 'Long weekend: desert safari and brunch.'],
    ['Kilimanjaro', 'tz', -3.067, 37.356, '', 'Climb it together. Need people who train.'],
  ].map(([destination, country, lat, lon, when, note], i) => ({ id: `sample_idea_${i}`, sample: true, destination, country, lat, lon, when, note, interested: [] }))
}

// Samples a person skipped on this device.
const SKIP_KEY = 'tabiyui-sample-skips'
export const skippedSamples = () => { try { return new Set(JSON.parse(localStorage.getItem(SKIP_KEY)) || []) } catch { return new Set() } }
export function skipSample(id) { const s = skippedSamples(); s.add(id); try { localStorage.setItem(SKIP_KEY, JSON.stringify([...s])) } catch {} return s }
export function unskipSample(id) { const s = skippedSamples(); s.delete(id); try { localStorage.setItem(SKIP_KEY, JSON.stringify([...s])) } catch {} return s }
