import { isRedSuit, RANK_LABELS, SUIT_SYMBOLS } from '../game/cards'
import type { Card, Rank, Suit } from '../game/types'

type PlayingCardProps = {
  card?: Card
  faceUp: boolean
  compact?: boolean
}

const PIPS: Record<number, Array<[number, number]>> = {
  2: [[50, 32], [50, 78]],
  3: [[50, 28], [50, 55], [50, 82]],
  4: [[34, 32], [66, 32], [34, 78], [66, 78]],
  5: [[34, 32], [66, 32], [50, 55], [34, 78], [66, 78]],
  6: [[34, 30], [66, 30], [34, 55], [66, 55], [34, 80], [66, 80]],
  7: [[34, 28], [66, 28], [50, 46], [34, 64], [66, 64], [34, 84], [66, 84]],
  8: [[34, 26], [66, 26], [50, 42], [34, 56], [66, 56], [50, 70], [34, 86], [66, 86]],
  9: [[34, 24], [66, 24], [34, 44], [66, 44], [50, 58], [34, 72], [66, 72], [34, 90], [66, 90]],
  10: [[34, 22], [66, 22], [50, 36], [34, 48], [66, 48], [34, 70], [66, 70], [50, 82], [34, 94], [66, 94]],
}

function Face({ card }: { card: Card }) {
  const red = isRedSuit(card.suit)
  const color = red ? '#c81e3a' : '#16181d'
  const label = RANK_LABELS[card.rank]
  const suit = SUIT_SYMBOLS[card.suit]
  const pips = PIPS[card.rank]
  return (
    <svg viewBox="0 0 100 144" className="h-full w-full">
      <rect x="1" y="1" width="98" height="142" rx="8" fill="#f7f4ee" stroke="#d9d3c7" />
      <text x="9" y="20" fill={color} fontSize="14" fontWeight="700" fontFamily="Libre Baskerville, serif">{label}</text>
      <text x="10" y="34" fill={color} fontSize="12">{suit}</text>
      <g transform="rotate(180 50 72)">
        <text x="9" y="20" fill={color} fontSize="14" fontWeight="700" fontFamily="Libre Baskerville, serif">{label}</text>
        <text x="10" y="34" fill={color} fontSize="12">{suit}</text>
      </g>
      {pips ? (
        pips.map(([x, y], index) => (
          <text key={`${card.id}-${index}`} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill={color} fontSize={card.rank >= 9 ? 12 : 14}>
            {suit}
          </text>
        ))
      ) : (
        <>
          <text x="50" y="78" textAnchor="middle" fill={color} fontSize="36" fontFamily="Libre Baskerville, serif">{label}</text>
          <text x="50" y="100" textAnchor="middle" fill={color} fontSize="18">{suit}</text>
        </>
      )}
    </svg>
  )
}

function Back() {
  return (
    <svg viewBox="0 0 100 144" className="h-full w-full">
      <rect x="1" y="1" width="98" height="142" rx="8" fill="#163d2c" stroke="#d4b483" />
      <rect x="8" y="8" width="84" height="128" rx="5" fill="none" stroke="#d4b483" strokeOpacity="0.7" />
      <path d="M50 30 L72 72 L50 114 L28 72 Z" fill="none" stroke="#e8d7b0" strokeWidth="1.4" />
      <circle cx="50" cy="72" r="8" fill="#1f8a4c" stroke="#e8d7b0" />
      <text x="50" y="132" textAnchor="middle" fill="#e8d7b0" fontSize="7" letterSpacing="1.4">PLAY</text>
    </svg>
  )
}

export function PlayingCard({ card, faceUp, compact = false }: PlayingCardProps) {
  const size = compact ? 'h-[72px] w-[52px]' : 'h-[108px] w-[76px] sm:h-[124px] sm:w-[88px]'
  return (
    <div className={`pp-card ${size} ${faceUp ? 'is-face' : ''}`}>
      <div className="pp-card-inner">
        <div className="pp-card-face">{card && faceUp ? <Face card={card} /> : null}</div>
        <div className="pp-card-back"><Back /></div>
      </div>
    </div>
  )
}

export function asCard(card: { id: string; rank: number; suit: string }): Card {
  return { id: card.id, rank: card.rank as Rank, suit: card.suit as Suit }
}
