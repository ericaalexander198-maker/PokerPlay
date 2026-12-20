import { motion } from 'framer-motion'
import { isHighValueCard, isRedSuit, RANK_LABELS, SUIT_SYMBOLS } from '../game/cards'
import type { Card } from '../game/types'

type PlayingCardProps = {
  card?: Card
  faceUp: boolean
  holo?: boolean
  dealing?: boolean
  delay?: number
  fromX?: number
  fromY?: number
  size?: 'sm' | 'md'
}

const PIPS: Record<number, Array<[number, number]>> = {
  2: [
    [50, 28],
    [50, 72],
  ],
  3: [
    [50, 24],
    [50, 50],
    [50, 76],
  ],
  4: [
    [34, 28],
    [66, 28],
    [34, 72],
    [66, 72],
  ],
  5: [
    [34, 28],
    [66, 28],
    [50, 50],
    [34, 72],
    [66, 72],
  ],
  6: [
    [34, 26],
    [66, 26],
    [34, 50],
    [66, 50],
    [34, 74],
    [66, 74],
  ],
  7: [
    [34, 28],
    [66, 28],
    [50, 46],
    [34, 64],
    [66, 64],
    [34, 86],
    [66, 86],
  ],
  8: [
    [34, 26],
    [66, 26],
    [50, 42],
    [34, 56],
    [66, 56],
    [50, 70],
    [34, 86],
    [66, 86],
  ],
  9: [
    [34, 24],
    [66, 24],
    [34, 44],
    [66, 44],
    [50, 58],
    [34, 72],
    [66, 72],
    [34, 90],
    [66, 90],
  ],
  10: [
    [34, 22],
    [66, 22],
    [50, 36],
    [34, 48],
    [66, 48],
    [34, 70],
    [66, 70],
    [50, 82],
    [34, 94],
    [66, 94],
  ],
}

function FaceArt({ card }: { card: Card }) {
  const red = isRedSuit(card.suit)
  const color = red ? '#D7263D' : '#101828'
  const label = RANK_LABELS[card.rank]
  const suit = SUIT_SYMBOLS[card.suit]
  const pips = PIPS[card.rank]

  return (
    <svg viewBox="0 0 100 144" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`face-${card.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#f4f7ff" />
          <stop offset="100%" stopColor="#e7eefc" />
        </linearGradient>
        <linearGradient id={`gloss-${card.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
          <stop offset="42%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="97" height="141" rx="8" fill={`url(#face-${card.id})`} stroke="#d5def0" />
      <rect x="5" y="5" width="90" height="134" rx="6" fill="none" stroke="rgba(0,82,255,0.12)" />
      <text x="10" y="20" fill={color} fontSize="13" fontWeight="700" fontFamily="Syne, sans-serif">
        {label}
      </text>
      <text x="10" y="33" fill={color} fontSize="12">
        {suit}
      </text>
      <g transform="rotate(180 50 72)">
        <text x="10" y="20" fill={color} fontSize="13" fontWeight="700" fontFamily="Syne, sans-serif">
          {label}
        </text>
        <text x="10" y="33" fill={color} fontSize="12">
          {suit}
        </text>
      </g>
      {pips
        ? pips.map(([x, y], index) => (
            <text
              key={`${card.id}-pip-${index}`}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={color}
              fontSize={card.rank >= 9 ? 12 : 14}
            >
              {suit}
            </text>
          ))
        : (
          <g>
            <text x="50" y="78" textAnchor="middle" fill={color} fontSize="34" fontWeight="800" fontFamily="Syne, sans-serif">
              {label === '10' ? '10' : label}
            </text>
            <text x="50" y="100" textAnchor="middle" fill={color} fontSize="20">
              {suit}
            </text>
          </g>
        )}
      {card.rank >= 11 ? (
        <rect x="28" y="46" width="44" height="52" rx="6" fill="none" stroke={color} strokeOpacity="0.18" />
      ) : null}
      <rect x="1.5" y="1.5" width="97" height="70" rx="8" fill={`url(#gloss-${card.id})`} />
    </svg>
  )
}

function CardBack() {
  return (
    <svg viewBox="0 0 100 144" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="back-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#04102a" />
          <stop offset="50%" stopColor="#071a44" />
          <stop offset="100%" stopColor="#020814" />
        </linearGradient>
        <pattern id="node-grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M12 0 L0 0 0 12" fill="none" stroke="rgba(0,212,255,0.18)" strokeWidth="0.6" />
          <circle cx="0" cy="0" r="1.1" fill="#00D4FF" />
        </pattern>
      </defs>
      <rect x="1.5" y="1.5" width="97" height="141" rx="8" fill="url(#back-bg)" stroke="#0052FF" />
      <rect x="7" y="7" width="86" height="130" rx="6" fill="url(#node-grid)" />
      <path d="M50 28 L74 72 L50 116 L26 72 Z" fill="none" stroke="#00D4FF" strokeWidth="1.6" />
      <path d="M50 42 L64 72 L50 102 L36 72 Z" fill="#0052FF" />
      <circle cx="50" cy="72" r="4" fill="#F8FBFF" />
      <circle cx="50" cy="28" r="2.2" fill="#00D4FF" />
      <circle cx="74" cy="72" r="2.2" fill="#00D4FF" />
      <circle cx="50" cy="116" r="2.2" fill="#00D4FF" />
      <circle cx="26" cy="72" r="2.2" fill="#00D4FF" />
      <text x="50" y="132" textAnchor="middle" fill="#9ec1ff" fontSize="7" letterSpacing="1.6" fontFamily="Syne, sans-serif">
        BASE
      </text>
    </svg>
  )
}

export function PlayingCard({
  card,
  faceUp,
  holo = false,
  dealing = false,
  delay = 0,
  fromX = 0,
  fromY = -80,
  size = 'md',
}: PlayingCardProps) {
  const showHolo = Boolean(holo && card && (isHighValueCard(card) || holo))
  const dims = size === 'sm' ? 'h-[92px] w-[66px]' : 'h-[132px] w-[94px] sm:h-[148px] sm:w-[106px]'

  return (
    <motion.div
      className={`card-scene ${dims}`}
      initial={dealing ? { opacity: 0, x: fromX, y: fromY, scale: 0.72 } : false}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24, delay }}
    >
      <motion.div
        className="card-inner"
        initial={false}
        animate={{ rotateY: faceUp ? 0 : 180 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className={`card-face card-front ${showHolo ? 'holo-card' : ''}`}>
          {card ? <FaceArt card={card} /> : <div className="empty-slot" />}
        </div>
        <div className="card-face card-back">
          <CardBack />
        </div>
      </motion.div>
    </motion.div>
  )
}

export function EmptySlot({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const dims = size === 'sm' ? 'h-[92px] w-[66px]' : 'h-[132px] w-[94px] sm:h-[148px] sm:w-[106px]'
  return <div className={`empty-slot ${dims}`} />
}
