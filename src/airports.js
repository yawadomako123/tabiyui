// Major airports, used to turn "Accra" into ACC so flight searches can be pre-filled.
// [IATA, city, lat, lon]
const AIRPORTS = [
  ['ACC', 'Accra', 5.605, -0.167], ['KMS', 'Kumasi', 6.714, -1.590], ['LOS', 'Lagos', 6.577, 3.321], ['ABV', 'Abuja', 9.007, 7.263],
  ['NBO', 'Nairobi', -1.319, 36.928], ['ZNZ', 'Zanzibar', -6.222, 39.225], ['DAR', 'Dar es Salaam', -6.878, 39.203], ['JRO', 'Kilimanjaro', -3.429, 37.074],
  ['KGL', 'Kigali', -1.969, 30.139], ['ADD', 'Addis Ababa', 8.978, 38.799], ['CAI', 'Cairo', 30.122, 31.406], ['CMN', 'Casablanca', 33.367, -7.590],
  ['RAK', 'Marrakech', 31.607, -8.036], ['DSS', 'Dakar', 14.670, -17.073], ['JNB', 'Johannesburg', -26.139, 28.246], ['CPT', 'Cape Town', -33.965, 18.602],
  ['MRU', 'Mauritius', -20.430, 57.683], ['SEZ', 'Seychelles', -4.674, 55.522], ['DXB', 'Dubai', 25.253, 55.366], ['AUH', 'Abu Dhabi', 24.433, 54.651],
  ['DOH', 'Doha', 25.273, 51.608], ['RUH', 'Riyadh', 24.957, 46.698], ['JED', 'Jeddah', 21.680, 39.156], ['IST', 'Istanbul', 41.275, 28.752],
  ['LHR', 'London', 51.470, -0.454], ['MAN', 'Manchester', 53.354, -2.275], ['CDG', 'Paris', 49.010, 2.548], ['AMS', 'Amsterdam', 52.310, 4.768],
  ['FRA', 'Frankfurt', 50.033, 8.570], ['MAD', 'Madrid', 40.472, -3.561], ['BCN', 'Barcelona', 41.297, 2.078], ['IBZ', 'Ibiza', 38.873, 1.373],
  ['LIS', 'Lisbon', 38.774, -9.134], ['FCO', 'Rome', 41.800, 12.239], ['ATH', 'Athens', 37.936, 23.947], ['ZRH', 'Zurich', 47.465, 8.549],
  ['JFK', 'New York', 40.641, -73.778], ['ATL', 'Atlanta', 33.640, -84.427], ['IAH', 'Houston', 29.990, -95.336], ['LAX', 'Los Angeles', 33.942, -118.408],
  ['MIA', 'Miami', 25.795, -80.287], ['YYZ', 'Toronto', 43.677, -79.624], ['YUL', 'Montreal', 45.470, -73.741], ['MEX', 'Mexico City', 19.436, -99.072],
  ['CUN', 'Cancún', 21.037, -86.877], ['GRU', 'São Paulo', -23.435, -46.473], ['GIG', 'Rio de Janeiro', -22.810, -43.250], ['BOG', 'Bogotá', 4.702, -74.147],
  ['KIN', 'Kingston', 17.936, -76.787], ['HND', 'Tokyo', 35.549, 139.780], ['ICN', 'Seoul', 37.460, 126.440], ['BKK', 'Bangkok', 13.690, 100.750],
  ['HKT', 'Phuket', 8.113, 98.317], ['DPS', 'Bali', -8.748, 115.167], ['SIN', 'Singapore', 1.364, 103.991], ['SGN', 'Ho Chi Minh City', 10.818, 106.652],
  ['DEL', 'Delhi', 28.556, 77.100], ['BOM', 'Mumbai', 19.089, 72.868], ['MLE', 'Malé', 4.191, 73.529], ['SYD', 'Sydney', -33.939, 151.175],
]

function dist(aLat, aLon, bLat, bLon) {
  const R = 6371, r = (d) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLon - aLon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Nearest major airport within ~200 km, or null.
export function nearestAirport(lat, lon) {
  if (lat == null || lon == null) return null
  let best = null
  for (const [code, city, aLat, aLon] of AIRPORTS) {
    const d = dist(lat, lon, aLat, aLon)
    if (!best || d < best.km) best = { code, city, km: Math.round(d) }
  }
  return best && best.km <= 200 ? best : null
}
