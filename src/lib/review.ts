// Verified-visit reviews: a star rating and preset tags only. Walrus is public, so no free text, names
// or messages ever go there. Shared by the review form, /api/review and /api/stats.
import { chain } from './networks.ts'

export const TAGS = ['Friendly staff', 'Good value', 'Felt safe', 'Clean', 'Great for kids', 'Great views', 'Would do again', 'Long wait', 'Needs repairs', 'Too pricey'] as const
export const MAX_TAGS = 3

export type Review = {
  type: 'enugu.fun/review'
  version: 1
  ticketId: number
  venueId: number
  venue: string
  offerId: number
  activity: string
  option: string
  rating: number
  tags: string[]
  chainId: number
  contract: string
}

// A rating from 1 to 5 and up to MAX_TAGS listed tags, put in list order so the same review always
// makes the same bytes on Walrus. Null if anything is off.
export function cleanReview(rating: unknown, tags: unknown) {
  const list: readonly string[] = TAGS
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) return null
  if (!Array.isArray(tags) || tags.length > MAX_TAGS || !tags.every((t) => list.includes(t))) return null
  return { rating, tags: list.filter((t) => tags.includes(t)) }
}

// What the ticket's owner signs (free, no gas) to prove the review is theirs.
export const reviewMessage = (ticketId: number, rating: number, tags: string[]) =>
  `Enugu.fun verified visit review\nNetwork: ${chain.name}\nTicket #${ticketId}\nRating: ${rating} of 5\nTags: ${tags.join(', ') || 'none'}`

export const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating)
