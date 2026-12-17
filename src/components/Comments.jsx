// Comments on a moment (a finished trip's album, or a post). Opens as a sheet from the Explore feed and from
// stories. Anyone signed in can comment; you can delete your own, and the host can remove any on their trip.
import { useEffect, useRef, useState } from 'react'
import { Send, Trash2, Flag as FlagIcon, CornerDownRight, X, MessageCircle } from 'lucide-react'
import { Modal, ReportDialog, Verified } from './kit.jsx'
import { Avatar, cn } from './ui.jsx'
import { useNav } from '../nav.js'
import { useDb, commentsOf, postCommentsOf, addComment, deleteComment, canDeleteComment, COMMENT_MAX, toast } from '../store.js'

function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function CommentsSheet({ trip, post, onClose }) {
  const db = useDb()
  const nav = useNav()
  const list = post ? postCommentsOf(post.id, db) : commentsOf(trip.id, db)
  const tagOf = (userId) => post ? (userId === post.userId ? 'Author' : null) : trip.members.includes(userId) ? (userId === trip.ownerId ? 'Host' : 'Crew') : null
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [reporting, setReporting] = useState(null)
  const [confirmDel, setConfirmDel] = useState(null)
  const input = useRef(null)
  const end = useRef(null)
  const count = useRef(list.length)

  // Keep the newest comment in view when one arrives.
  useEffect(() => {
    if (list.length > count.current) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    count.current = list.length
  }, [list.length])

  const byId = Object.fromEntries(list.map((c) => [c.id, c]))
  const top = list.filter((c) => !c.replyTo || !byId[c.replyTo])
  const repliesTo = (id) => list.filter((c) => c.replyTo === id)

  function send(e) {
    e?.preventDefault()
    if (!text.trim()) return
    // Replies attach to the top comment so threads stay one level deep.
    const parent = replyTo && (byId[replyTo]?.replyTo && byId[byId[replyTo].replyTo] ? byId[replyTo].replyTo : replyTo)
    if (addComment(post ? { postId: post.id } : trip.id, text, parent)) { setText(''); setReplyTo(null) }
  }
  function reply(c) {
    setReplyTo(c.id)
    const name = db.users[c.userId]?.name?.split(' ')[0]
    if (name && c.userId !== db.meId && !text.startsWith('@' + name)) setText(`@${name} ${text}`)
    setTimeout(() => input.current?.focus(), 0)
  }
  function remove(c) {
    if (confirmDel !== c.id) { setConfirmDel(c.id); setTimeout(() => setConfirmDel((x) => (x === c.id ? null : x)), 3000); return }
    deleteComment(c.id)
    setConfirmDel(null)
    toast('Comment deleted', 'trash')
  }
  const openUser = (id) => { onClose(); nav.openUser(id) }

  const Row = ({ c, child }) => {
    const u = db.users[c.userId]
    return (
      <li className={cn('cmt', child && 'cmt-child')}>
        <button className="avatar-btn" onClick={() => openUser(c.userId)} aria-label={`${u?.name}'s profile`}><Avatar user={u} size={child ? 26 : 32} /></button>
        <div className="cmt-body">
          <p className="cmt-head">
            <button className="cmt-name" onClick={() => openUser(c.userId)}>{u?.name || 'Traveler'}<Verified user={u} size={12} /></button>
            {tagOf(c.userId) && <span className="cmt-tag">{tagOf(c.userId)}</span>}
            <span className="muted xsmall">{ago(c.createdAt)}</span>
          </p>
          <p className="cmt-text">{c.text}</p>
          <div className="cmt-actions">
            <button onClick={() => reply(c)}>Reply</button>
            {canDeleteComment(c, db)
              ? <button className={cn(confirmDel === c.id && 'danger')} onClick={() => remove(c)}><Trash2 size={12} />{confirmDel === c.id ? 'Tap again to delete' : 'Delete'}</button>
              : <button onClick={() => setReporting(c)}><FlagIcon size={12} />Report</button>}
          </div>
        </div>
      </li>
    )
  }

  const replyingTo = replyTo && byId[replyTo]
  return (
    <>
      <Modal title={<span className="cmt-title"><MessageCircle size={18} />{list.length ? `${list.length} comment${list.length === 1 ? '' : 's'}` : 'Comments'}</span>} onClose={onClose} className="comments-modal"
        footer={
          <form className="cmt-form" onSubmit={send}>
            {replyingTo && (
              <div className="cmt-replying">
                <CornerDownRight size={13} />Replying to {replyingTo.userId === db.meId ? 'yourself' : db.users[replyingTo.userId]?.name}
                <button type="button" className="icon-btn" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={14} /></button>
              </div>
            )}
            <div className="cmt-input">
              <Avatar user={db.users[db.meId]} size={30} />
              <input ref={input} value={text} onChange={(e) => setText(e.target.value.slice(0, COMMENT_MAX))} placeholder={post ? (post.place ? `Ask about ${post.place.destination}…` : 'Add a comment…') : `Say something about ${trip.destination}…`} aria-label="Write a comment" enterKeyHint="send" />
              <button className="icon-btn cmt-send" disabled={!text.trim()} aria-label="Post comment"><Send size={18} /></button>
            </div>
          </form>
        }>
        {list.length ? (
          <ul className="cmt-list">
            {top.map((c) => (
              <li key={c.id} className="cmt-thread">
                <ul><Row c={c} />{repliesTo(c.id).map((r) => <Row key={r.id} c={r} child />)}</ul>
              </li>
            ))}
            <li ref={end} aria-hidden="true" />
          </ul>
        ) : (
          <div className="cmt-empty">
            <MessageCircle size={30} />
            <p><b>No comments yet</b></p>
            <p className="muted small">{post ? 'Be the first. Ask what it cost, where it is, or what not to miss.' : "Ask the crew how it was, or what you shouldn't miss."}</p>
          </div>
        )}
      </Modal>
      {reporting && <ReportDialog target={{ type: 'comment', id: reporting.id, userId: reporting.userId, label: 'this comment' }} onClose={() => setReporting(null)} />}
    </>
  )
}
