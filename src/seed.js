// Demo travelers and trips so the app isn't empty while it runs locally.
// They're made-up people (isBot) and will go away once real accounts are live.
import { COVERS } from './config.js'

const face = (seed) => `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(seed)}&backgroundColor=ffd5dc,c0aede,d1d4f9,b6e3f4,ffdfbf`

const BOTS = [
  { name: 'Ama', gender: 'woman', age: 26, city: 'Accra', lat: 5.6037, lon: -0.187, countryCode: 'gh', bio: 'Jollof critic, beach lover, will plan the itinerary for you.', vibes: ['beach', 'food', 'nightlife', 'photo'] },
  { name: 'Kwame', gender: 'man', age: 29, city: 'Kumasi', lat: 6.6885, lon: -1.6244, countryCode: 'gh', bio: 'Software dev by day, mountain chaser by weekend.', vibes: ['adventure', 'nature', 'early', 'budget'] },
  { name: 'Zara', gender: 'woman', age: 24, city: 'London', lat: 51.5074, lon: -0.1278, countryCode: 'gb', bio: 'Museum hopper. Street food over fine dining, always.', vibes: ['culture', 'food', 'photo', 'chill'] },
  { name: 'Tunde', gender: 'man', age: 31, city: 'Lagos', lat: 6.5244, lon: 3.3792, countryCode: 'ng', bio: "If there's a rooftop bar, I've been there.", vibes: ['nightlife', 'luxury', 'shopping', 'nightowl'] },
  { name: 'Mei', gender: 'woman', age: 27, city: 'Singapore', lat: 1.3521, lon: 103.8198, countryCode: 'sg', bio: '42 countries and counting. Carry-on only.', vibes: ['budget', 'adventure', 'culture', 'early'] },
  { name: 'Diego', gender: 'man', age: 28, city: 'Madrid', lat: 40.4168, lon: -3.7038, countryCode: 'es', bio: 'Surfer, DJ, terrible at sleeping on planes.', vibes: ['beach', 'nightlife', 'adventure', 'nightowl'] },
  { name: 'Efua', gender: 'woman', age: 25, city: 'Cape Coast', lat: 5.1053, lon: -1.2466, countryCode: 'gh', bio: 'Nurse taking the vacation she deserves.', vibes: ['chill', 'luxury', 'beach', 'shopping'] },
  { name: 'Sam', gender: 'man', age: 30, city: 'Toronto', lat: 43.6532, lon: -79.3832, countryCode: 'ca', bio: "Photographer. I'll get you the best shots of the trip.", vibes: ['photo', 'nature', 'culture', 'early'] },
  { name: 'Nadia', gender: 'woman', age: 27, city: 'Casablanca', lat: 33.5731, lon: -7.5898, countryCode: 'ma', bio: 'Speaks 4 languages, negotiates every price.', vibes: ['shopping', 'food', 'culture', 'budget'] },
  { name: 'Leo', gender: 'man', age: 33, city: 'Lisbon', lat: 38.7223, lon: -9.1393, countryCode: 'pt', bio: 'Slow traveler. Long lunches. Sunset chaser.', vibes: ['chill', 'food', 'nature', 'photo'] },
]

const TRIPS = [
  { owner: 1, destination: 'Dubai', destLat: 25.2048, destLon: 55.2708, country: 'ae', start: '2027-02-10', end: '2027-02-17', groupSize: 4, budget: '$$', vibes: ['shopping', 'nightlife', 'luxury', 'photo'], description: "Desert safari, Burj Khalifa at sunset, brunch at JBR. Looking for 3 fun people who like a bit of luxury but aren't extra about it.", extra: [] },
  { owner: 0, destination: 'Zanzibar', country: 'tz', start: '2027-03-05', destLat: -6.1659, destLon: 39.2026, end: '2027-03-12', groupSize: 5, budget: '$$', vibes: ['beach', 'chill', 'food', 'photo'], description: 'Nungwi beach, Stone Town tours, a spice farm and swimming with turtles. Very chill vibes.', extra: [6] },
  { owner: 4, destination: 'Bali', destLat: -8.4095, destLon: 115.1889, country: 'id', start: '2027-04-01', end: '2027-04-14', groupSize: 4, budget: '$', vibes: ['adventure', 'nature', 'budget', 'culture'], description: 'Sunrise hike at Mount Batur, rice terraces, waterfalls. Hostels and scooters. Backpacker energy only.', extra: [] },
  { owner: 3, destination: 'Cape Town', destLat: -33.9249, destLon: 18.4241, country: 'za', start: '2027-01-20', end: '2027-01-27', groupSize: 6, budget: '$$$', vibes: ['luxury', 'nightlife', 'food', 'nature'], description: 'Table Mountain, wine tasting in Stellenbosch, Camps Bay nights. A villa with a pool is already shortlisted.', extra: [5, 6] },
  { owner: 2, destination: 'Marrakech', destLat: 31.6295, destLon: -7.9811, country: 'ma', start: '2027-05-08', end: '2027-05-13', groupSize: 3, budget: '$$', womenOnly: true, ageMin: 21, ageMax: 35, vibes: ['culture', 'shopping', 'food', 'photo'], description: 'Riad stay, the souks, and a night in the Sahara under the stars.', extra: [] },
  { owner: 7, destination: 'Tokyo', destLat: 35.6762, destLon: 139.6503, country: 'jp', start: '2027-04-02', end: '2027-04-12', groupSize: 4, budget: '$$', vibes: ['culture', 'food', 'photo', 'nightowl'], description: 'Cherry blossom season. Ramen crawl, Shibuya at night, and a day trip to Mt Fuji.', extra: [] },
  { owner: 9, destination: 'Lisbon', destLat: 38.7223, destLon: -9.1393, country: 'pt', start: '2027-06-15', end: '2027-06-21', groupSize: 4, budget: '$$', vibes: ['chill', 'food', 'photo', 'beach'], description: "I'm local, so I'll be your guide. Pastéis de nata tour, Sintra palaces, Cascais beaches.", extra: [] },
  { owner: 5, destination: 'Ibiza', destLat: 38.9067, destLon: 1.4206, country: 'es', start: '2027-07-18', end: '2027-07-24', groupSize: 5, budget: '$$$', vibes: ['nightlife', 'beach', 'nightowl', 'luxury'], description: 'Boat party, sunset at Café del Mar, beach clubs. Sleep is optional.', extra: [3] },
  { owner: 2, destination: 'Zanzibar', country: 'tz', start: '2027-03-06', destLat: -6.2667, destLon: 39.5333, end: '2027-03-13', groupSize: 4, budget: '$$$', vibes: ['beach', 'luxury', 'chill', 'photo'], description: 'Beach villa in Paje, kitesurfing lessons, sunset dhow cruise. Flying in from London, happy to meet people coming from anywhere.', extra: [] },
  { owner: 3, destination: 'Dubai', destLat: 25.2048, destLon: 55.2708, country: 'ae', start: '2027-02-12', end: '2027-02-18', groupSize: 5, budget: '$$$', vibes: ['nightlife', 'luxury', 'shopping', 'food'], description: 'Lagos to Dubai. Yacht day, Atlantis waterpark, and the best brunches in the city.', extra: [] },
  { owner: 8, destination: 'Accra', destLat: 5.6037, destLon: -0.187, country: 'gh', start: '2027-12-20', end: '2027-12-30', groupSize: 6, budget: '$', vibes: ['nightlife', 'food', 'culture', 'beach'], description: 'Detty December. Afrochella, Labadi beach, Osu nights, and kelewele everywhere.', extra: [0, 1] },
]

// Trips that already happened, with photo albums, so traveler profiles and the Travelers feed have something to show.
// Photos are placeholder images from picsum.photos.
const PAST = [
  { owner: 0, destination: 'Cape Coast', country: 'gh', destLat: 5.1053, destLon: -1.2466, start: '2026-08-14', end: '2026-08-17', groupSize: 4, budget: '$', vibes: ['culture', 'beach', 'food'], description: 'Castle tour, Kakum canopy walk and fresh grilled fish by the sea.', extra: [1, 6, 9], photos: 6 },
  { owner: 2, destination: 'Santorini', country: 'gr', destLat: 36.3932, destLon: 25.4615, start: '2026-06-02', end: '2026-06-08', groupSize: 4, budget: '$$$', vibes: ['photo', 'luxury', 'beach'], description: 'Oia sunsets, catamaran day and far too much feta.', extra: [4, 8, 7], photos: 8 },
  { owner: 3, destination: 'Nairobi', country: 'ke', destLat: -1.2921, destLon: 36.8219, start: '2026-10-09', end: '2026-10-14', groupSize: 5, budget: '$$', vibes: ['nature', 'adventure', 'photo'], description: 'Safari in the Maasai Mara and a night out in Westlands.', extra: [5, 0, 1, 7], photos: 7 },
  { owner: 7, destination: 'Kyoto', country: 'jp', destLat: 35.0116, destLon: 135.7681, start: '2026-04-03', end: '2026-04-10', groupSize: 3, budget: '$$', vibes: ['culture', 'photo', 'food'], description: 'Temples at sunrise, tea ceremony and the bamboo forest before the crowds.', extra: [4, 9], photos: 6 },
  { owner: 6, destination: 'Mauritius', country: 'mu', destLat: -20.3484, destLon: 57.5522, start: '2025-12-27', end: '2026-01-03', groupSize: 4, budget: '$$$', vibes: ['beach', 'luxury', 'chill'], description: 'New Year on the beach, catamaran to Île aux Cerfs.', extra: [0, 8, 2], photos: 5 },
]
const CAPTIONS = ['Golden hour hit different', 'The whole crew', 'Breakfast views', 'Best day of the trip', 'Could stay here forever', 'Lost count of the photos', 'Last night together', 'Found this spot by accident']

// Posts from demo travelers (placeholder photos), so the Explore feed and profiles have some.
const POSTS = [
  { by: 2, place: ['Zanzibar', 'tz', -6.1659, 39.2026], topic: 'stays', n: 3, caption: 'Found a beach bungalow in Paje for $35 a night. Breakfast included, kitesurfers everywhere. #zanzibar #budgettravel' },
  { by: 0, place: ['Accra', 'gh', 5.6037, -0.187], topic: 'food', n: 2, caption: 'Kelewele at Osu night market is non-negotiable. Ask for extra ginger. #accra #streetfood' },
  { by: 7, place: ['Kyoto', 'jp', 35.0116, 135.7681], topic: 'tips', n: 4, caption: 'Fushimi Inari at 6am: no crowds, just you and the gates. Take the first train from Kyoto station.' },
  { by: 6, place: ['Cape Town', 'za', -33.9249, 18.4241], topic: 'nature', n: 2, caption: 'Lion\'s Head for sunrise. 90 minutes up, bring a headlamp and a jacket. Worth every step.' },
  { by: 3, place: ['Marrakech', 'ma', 31.6295, -7.9811], topic: 'gems', n: 3, caption: 'Le Jardin Secret is calmer than Majorelle and half the price. Rooftop café at the top. #morocco' },
  { by: 4, place: ['Lisbon', 'pt', 38.7223, -9.1393], topic: 'budget', n: 1, caption: 'Lisbon on €40 a day: hostel, tram 28 at 8am, pastéis de nata for breakfast and a free walking tour.' },
  { by: 1, place: ['Lagos', 'ng', 6.5244, 3.3792], topic: 'nightlife', n: 2, caption: 'Friday in Lagos. Start at a rooftop in VI, end wherever the music takes you. #detty' },
  { by: 5, place: ['Bali', 'id', -8.3405, 115.092], topic: 'vlog', n: 5, caption: 'Day 3 in Bali: rice terraces, a waterfall nobody told us about, then sunset in Uluwatu.' },
]

// When you follow a demo host, they announce one of these a few seconds later.
export const NEW_TRIP_IDEAS = [
  { destination: 'Seychelles', country: 'sc', destLat: -4.6796, destLon: 55.492, groupSize: 4, budget: '$$$', vibes: ['beach', 'luxury', 'photo'], description: 'Island hopping between Mahé, Praslin and La Digue. Bikes, beaches and giant tortoises.' },
  { destination: 'Kigali', country: 'rw', destLat: -1.9441, destLon: 30.0619, groupSize: 5, budget: '$$', vibes: ['nature', 'culture', 'adventure'], description: 'Gorilla trekking, the genocide memorial, and coffee farms by Lake Kivu.' },
  { destination: 'Istanbul', country: 'tr', destLat: 41.0082, destLon: 28.9784, groupSize: 4, budget: '$$', vibes: ['food', 'culture', 'shopping'], description: 'Grand Bazaar, a Bosphorus cruise, hammam and a serious kebab tour.' },
  { destination: 'Cartagena', country: 'co', destLat: 10.391, destLon: -75.4794, groupSize: 5, budget: '$$', vibes: ['nightlife', 'beach', 'photo'], description: 'Colourful old town, Rosario islands boat day, salsa nights.' },
  { destination: 'Dakar', country: 'sn', destLat: 14.7167, destLon: -17.4677, groupSize: 4, budget: '$', vibes: ['culture', 'food', 'beach'], description: 'Gorée Island, Pink Lake, surf lessons and thieboudienne.' },
]

export function seedDb() {
  const users = {}
  const ids = BOTS.map((b, i) => {
    const id = 'bot_' + i
    users[id] = { ...b, id, photo: face(b.name + i), isBot: true }
    return id
  })
  const trips = {}
  TRIPS.forEach((t, i) => {
    const id = 'seed_' + i
    trips[id] = {
      id, ownerId: ids[t.owner], destination: t.destination, country: t.country,
      destLat: t.destLat, destLon: t.destLon, travel: {},
      start: t.start, end: t.end, groupSize: t.groupSize, budget: t.budget, vibes: t.vibes,
      description: t.description, cover: COVERS[i % COVERS.length], photo: null,
      womenOnly: !!t.womenOnly, ageMin: t.ageMin || null, ageMax: t.ageMax || null, photos: [], plan: [],
      members: [ids[t.owner], ...t.extra.map((x) => ids[x])], createdAt: Date.now() - i * 3600e3,
    }
  })
  PAST.forEach((t, i) => {
    const id = 'past_' + i
    const members = [ids[t.owner], ...t.extra.map((x) => ids[x])]
    const base = new Date(t.end + 'T20:00').getTime()
    trips[id] = {
      id, ownerId: ids[t.owner], destination: t.destination, country: t.country, destLat: t.destLat, destLon: t.destLon,
      start: t.start, end: t.end, groupSize: t.groupSize, budget: t.budget, vibes: t.vibes, description: t.description,
      cover: COVERS[(i + 3) % COVERS.length], photo: `https://picsum.photos/seed/tabi-${id}-0/1000/700`, travel: {}, plan: [],
      womenOnly: false, ageMin: null, ageMax: null, members, createdAt: base - 60 * 864e5,
      photos: Array.from({ length: t.photos }, (_, k) => ({
        id: `ph_${id}_${k}`, userId: members[k % members.length], src: `https://picsum.photos/seed/tabi-${id}-${k}/900/900`,
        caption: CAPTIONS[(i + k) % CAPTIONS.length], createdAt: base - k * 3600e3,
      })),
    }
  })
  // A starter plan for the Zanzibar trip so the shared itinerary isn't empty.
  trips.seed_1.plan = [
    { id: 'pl_1', day: '2027-03-05', time: '15:00', title: 'Check in at the beach house', place: 'Nungwi', note: '', by: ids[0], createdAt: Date.now() },
    { id: 'pl_2', day: '2027-03-06', time: '09:30', title: 'Stone Town walking tour', place: 'Stone Town', note: 'Ask for Hassan, he was amazing last time', by: ids[0], createdAt: Date.now() },
    { id: 'pl_3', day: '2027-03-07', time: '08:00', title: 'Swim with turtles', place: 'Mnarani Aquarium', note: '', by: ids[6], createdAt: Date.now() },
  ]
  // Two trip ideas from demo travelers, a few months out.
  const month = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
  const ideas = {
    i_seed_1: { id: 'i_seed_1', userId: ids[2], destination: 'Marrakech', country: 'ma', lat: 31.6295, lon: -7.9811, when: month(4), note: 'Souks, a desert night in the Agafay and a hammam. Looking for 3 or 4 people who like to wander.', interested: [ids[5], ids[7]], createdAt: Date.now() - 864e5 },
    i_seed_2: { id: 'i_seed_2', userId: ids[1], destination: 'Kilimanjaro', country: 'tz', lat: -3.0674, lon: 37.3556, when: '', note: 'Want to finally climb it. Machame route, 7 days. Need fit, patient people.', interested: [ids[3]], createdAt: Date.now() - 3 * 864e5 },
  }
  const posts = {}, postLikes = {}
  POSTS.forEach((p, i) => {
    const id = 'post_seed_' + i
    const [destination, country, lat, lon] = p.place
    posts[id] = {
      id, userId: ids[p.by], caption: p.caption, topic: p.topic, place: { destination, country, lat, lon },
      media: Array.from({ length: p.n }, (_, k) => ({ type: 'photo', src: `https://picsum.photos/seed/tabi-post-${i}-${k}/900/1400` })),
      createdAt: Date.now() - (i * 7 + 2) * 3600e3,
    }
    postLikes[id] = ids.filter((_, j) => j !== p.by && (i + j) % 3 !== 0)
  })
  // A few demo people already follow each other.
  const follows = { bot_0: ['bot_2', 'bot_6', 'bot_1'], bot_2: ['bot_0', 'bot_4'], bot_6: ['bot_0'], bot_7: ['bot_4', 'bot_2'], bot_3: ['bot_5'] }
  return {
    version: 3, meId: null, users, trips, requests: {}, swipes: {}, messages: {}, reads: {}, events: [],
    notifications: [], follows, saved: {}, blocks: {}, reports: [], verifications: {}, flags: {}, reviews: {}, ideas, checkins: {}, posts, postLikes,
  }
}
