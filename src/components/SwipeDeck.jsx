import { useEffect, useRef, useState } from 'react'
import { X, Heart, Undo2 } from 'lucide-react'

// Swipe deck: drag the card, use the buttons, or press the arrow keys on desktop.
export default function SwipeDeck({ items, renderCard, onSwipe, onUndo, rightLabel = 'Join', leftLabel = 'Skip', empty }) {
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false })
  const [leaving, setLeaving] = useState(null)
  const start = useRef(null)
  const top = items[0]

  function fling(dir) {
    if (!top || leaving) return
    setLeaving(dir)
    setTimeout(() => {
      onSwipe(top, dir)
      setLeaving(null)
      setDrag({ x: 0, y: 0, active: false })
    }, 260)
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === 'ArrowRight') fling('right')
      if (e.key === 'ArrowLeft') fling('left')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onDown = (e) => {
    if (e.target.closest('button, a')) return
    start.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ x: 0, y: 0, active: true })
  }
  const onMove = (e) => start.current && setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, active: true })
  const onUp = () => {
    if (!start.current) return
    start.current = null
    if (drag.x > 110) fling('right')
    else if (drag.x < -110) fling('left')
    else setDrag({ x: 0, y: 0, active: false })
  }

  if (!top) return <div className="deck-empty">{empty}</div>

  const x = leaving === 'right' ? 700 : leaving === 'left' ? -700 : drag.x
  const style = {
    transform: `translate(${x}px, ${drag.y * 0.25}px) rotate(${x / 20}deg)`,
    transition: drag.active && !leaving ? 'none' : 'transform .26s cubic-bezier(.2,.8,.2,1)',
  }
  const yes = Math.max(0, Math.min(1, x / 110))
  const no = Math.max(0, Math.min(1, -x / 110))

  return (
    <div className="deck">
      <div className="deck-stack">
        {items[1] && <div className="deck-card deck-card-behind">{renderCard(items[1])}</div>}
        <div className="deck-card deck-card-top" style={style} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="stamp stamp-yes" style={{ opacity: yes }}><Heart size={16} fill="currentColor" />{rightLabel}</div>
          <div className="stamp stamp-no" style={{ opacity: no }}><X size={16} />{leftLabel}</div>
          {renderCard(top)}
        </div>
      </div>
      <div className="deck-actions">
        <button className="round round-no" onClick={() => fling('left')} aria-label={leftLabel}><X size={26} strokeWidth={2.4} /></button>
        {onUndo && <button className="round round-undo" onClick={onUndo} aria-label="Undo"><Undo2 size={18} /></button>}
        <button className="round round-yes" onClick={() => fling('right')} aria-label={rightLabel}><Heart size={24} fill="currentColor" /></button>
      </div>
    </div>
  )
}
