import { useEffect, useRef, useState } from 'react'
import { X, Heart, Undo2 } from 'lucide-react'
import { cn } from './ui.jsx'

// Swipe deck: drag the card, use the buttons, or press the arrow keys on desktop.
// Every card keeps its own element (keyed by id): a skipped card flies off and is gone, the card
// underneath rises into its place, and Undo brings the last card back in from the side it left.
export default function SwipeDeck({ items, renderCard, onSwipe, onUndo, onOpen, rightLabel = 'Join', leftLabel = 'Skip', empty }) {
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false })
  const [leaving, setLeaving] = useState(null)
  const [returning, setReturning] = useState(null)
  const [spin, setSpin] = useState(0)
  const start = useRef(null)
  const moved = useRef(false)
  const lastDir = useRef(null)
  const top = items[0]

  function fling(dir) {
    if (!top || leaving) return
    setLeaving(dir)
    lastDir.current = dir
    setTimeout(() => {
      onSwipe(top, dir)
      setLeaving(null)
      setDrag({ x: 0, y: 0, active: false })
    }, 280)
  }

  function undo() {
    setSpin((n) => n + 1)
    if (leaving || !onUndo?.()) return
    setReturning(lastDir.current || 'left')
    setTimeout(() => setReturning(null), 420)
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

  // Only a sideways swipe moves the card; an up/down swipe is left to the page.
  const onDown = (e) => {
    moved.current = false
    if (e.target.closest('button, a, input, textarea, select') || leaving) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dir: null, el: e.currentTarget }
  }
  const onMove = (e) => {
    const s = start.current
    if (!s || e.pointerId !== s.id) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.dir) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      moved.current = true
      s.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (s.dir === 'y') { start.current = null; return }
      try { s.el.setPointerCapture(s.id) } catch {}
    }
    s.dx = dx
    setDrag({ x: dx, y: dy, active: true })
  }
  const onUp = () => {
    const s = start.current
    start.current = null
    if (!s?.dir) return
    if (s.dx > 90) fling('right')
    else if (s.dx < -90) fling('left')
    else setDrag({ x: 0, y: 0, active: false })
  }

  if (!top) return <div className="deck-empty">{empty}</div>

  const x = leaving === 'right' ? 720 : leaving === 'left' ? -720 : drag.x
  const topStyle = {
    transform: `translate(${x}px, ${leaving ? 40 : drag.y * 0.08}px) rotate(${x / 20}deg)`,
    transition: drag.active && !leaving ? 'none' : undefined,
    opacity: leaving ? 0 : undefined,
  }
  // The next card waits just underneath, fully covered, and grows into place as the top one moves away.
  const lift = leaving ? 1 : Math.min(1, Math.abs(drag.x) / 160)
  const behindStyle = { transform: `scale(${0.94 + 0.06 * lift})`, transition: drag.active && !leaving ? 'none' : undefined }
  const yes = Math.max(0, Math.min(1, x / 110))
  const no = Math.max(0, Math.min(1, -x / 110))

  return (
    <div className="deck">
      <div className="deck-stack">
        {items.slice(0, 2).reverse().map((item) => item === top ? (
          <div key={item.id} className={cn('deck-card deck-card-top', returning && 'deck-in-' + returning)} style={topStyle}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); moved.current = false } }}
            onClick={(e) => { if (!e.target.closest('button, a') && onOpen) onOpen(item) }}>
            <div className="stamp stamp-yes" style={{ opacity: yes }}><Heart size={16} fill="currentColor" />{rightLabel}</div>
            <div className="stamp stamp-no" style={{ opacity: no }}><X size={16} />{leftLabel}</div>
            {renderCard(item)}
          </div>
        ) : (
          <div key={item.id} className="deck-card deck-card-behind" style={behindStyle} aria-hidden="true">{renderCard(item)}</div>
        ))}
      </div>
      <div className="deck-actions">
        <button className="round round-no" onClick={() => fling('left')} aria-label={leftLabel}><X size={26} strokeWidth={2.4} /></button>
        {onUndo && <button className="round round-undo" onClick={undo} aria-label="Undo"><Undo2 key={spin} className={spin ? 'undo-spin' : ''} size={18} /></button>}
        <button className="round round-yes" onClick={() => fling('right')} aria-label={rightLabel}><Heart size={24} fill="currentColor" /></button>
      </div>
    </div>
  )
}
