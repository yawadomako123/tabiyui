// "Turn on alerts" box: used on Notifications and while waiting to be verified, so people hear the
// moment they're approved even with the app closed.
import { useState } from 'react'
import { BellRing, Share, CheckCircle2 } from 'lucide-react'
import { Button } from './ui.jsx'
import { useDb, isRemote, toast } from '../store.js'
import { pushSupport, pushActive, enablePush } from '../push.js'

export default function AlertsPrompt({ text, showOn = false }) {
  const db = useDb()
  const [perm, setPerm] = useState(() => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [busy, setBusy] = useState(false)
  const [, rerender] = useState(0)
  const support = pushSupport()
  const remote = isRemote()

  async function turnOn() {
    setBusy(true)
    try {
      setPerm(remote ? await enablePush(db.meId) : await Notification.requestPermission())
      if (Notification.permission === 'granted') toast('Alerts are on for this phone', 'check')
    } catch (e) {
      console.error(e)
      toast("Couldn't turn on alerts. Please try again.", 'x')
    }
    setBusy(false); rerender((x) => x + 1)
  }

  if (support === 'needs-install') {
    return <div className="callout"><Share size={16} /><span>To get alerts on iPhone, tap <b>Share</b> then <b>Add to Home Screen</b>, and open Tabiyui from there.</span></div>
  }
  if (support !== 'ready') return null
  if (perm === 'denied') return <p className="muted small">Alerts are blocked for Tabiyui. You can allow them in your browser's or phone's settings for this site.</p>
  if (perm === 'granted' && (pushActive() || remote === false)) {
    return showOn ? <div className="callout callout-ok"><CheckCircle2 size={16} /><span>Alerts are on. We'll let you know on this phone.</span></div> : null
  }
  return (
    <div className="callout">
      <BellRing size={16} />
      <span>{text || 'Get an alert on this phone, even when Tabiyui is closed, when someone messages your crew, calls, or wants to join your trip.'}</span>
      <Button size="sm" disabled={busy} onClick={turnOn}>{busy ? 'Turning on…' : 'Turn on'}</Button>
    </div>
  )
}
