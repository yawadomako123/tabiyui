// Pre-filled booking searches. Users book on the partner's site; Tabiyui never takes payment.
// Once you're approved for affiliate programs, paste your IDs below and every link carries them.
export const AFFILIATE = {
  bookingAid: '',        // Booking.com Affiliate Partner ID ("aid")
  gygPartnerId: '',      // GetYourGuide partner_id
  skyscannerAssociate: '', // Skyscanner associate ID ("associateid")
}
export const hasAffiliate = Object.values(AFFILIATE).some(Boolean)

const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
const yymmdd = (iso) => iso.slice(2).replaceAll('-', '')

export function flightLinks({ fromCity, fromCode, toCity, toCode, start, end, adults = 1 }) {
  // Google parses airport codes far more reliably than city names (tested: "Zanzibar" alone left the destination blank).
  const from = fromCode || fromCity, to = toCode || toCity
  const who = adults > 1 ? ` for ${adults} adults` : ''
  const links = [{
    label: 'Google Flights',
    url: `https://www.google.com/travel/flights?${qs({ q: `Flights${who} from ${from} to ${to} on ${start} through ${end}` })}`,
  }]
  if (fromCode && toCode) {
    links.push({
      label: 'Skyscanner',
      url: `https://www.skyscanner.net/transport/flights/${fromCode.toLowerCase()}/${toCode.toLowerCase()}/${yymmdd(start)}/${yymmdd(end)}/?${qs({ adultsv2: adults, associateid: AFFILIATE.skyscannerAssociate })}`,
    })
  }
  return links
}

export function stayLinks({ place, start, end, adults }) {
  return [
    { label: 'Booking.com', hint: 'Hotels & apartments', url: `https://www.booking.com/searchresults.html?${qs({ ss: place, checkin: start, checkout: end, group_adults: adults, no_rooms: Math.ceil(adults / 2), aid: AFFILIATE.bookingAid })}` },
    { label: 'Airbnb', hint: 'Whole homes for the crew', url: `https://www.airbnb.com/s/${encodeURIComponent(place)}/homes?${qs({ checkin: start, checkout: end, adults })}` },
  ]
}

export function activityLinks({ place, start, end }) {
  return [
    { label: 'GetYourGuide', hint: 'Tours & tickets', url: `https://www.getyourguide.com/s/?${qs({ q: place, date_from: start, date_to: end, partner_id: AFFILIATE.gygPartnerId })}` },
    { label: 'Viator', hint: 'Experiences', url: `https://www.viator.com/searchResults/all?${qs({ text: place })}` },
  ]
}
