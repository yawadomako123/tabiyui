// Shrinks an uploaded image so it fits in local storage.
export function readImage(file, maxW = 800, maxH = 800) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const r = Math.min(1, maxW / img.width, maxH / img.height)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

// A video picked from the phone: checks it's short enough and grabs a cover frame to show in grids.
// Resolves { blob, poster (jpeg data URL), duration } or rejects with a message for the person.
export const MAX_VIDEO_SECONDS = 60
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024
export const MAX_POST_VIDEO_SECONDS = 180
export function readVideo(file, maxSeconds = MAX_VIDEO_SECONDS) {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_VIDEO_BYTES) return reject(new Error('That video is over 50 MB. Trim it, or export it at 720p from your phone\'s editor.'))
    const v = document.createElement('video')
    v.preload = 'metadata'; v.muted = true; v.playsInline = true
    const url = URL.createObjectURL(file)
    const done = (fn) => { URL.revokeObjectURL(url); fn() }
    v.onloadedmetadata = () => {
      if (v.duration > maxSeconds + 0.5) return done(() => reject(new Error(maxSeconds >= 120 ? `Videos can be up to ${maxSeconds / 60} minutes. Trim it on your phone first.` : `Videos can be up to ${maxSeconds} seconds. Trim it on your phone first.`)))
      v.currentTime = Math.min(1, v.duration / 3)
    }
    v.onseeked = () => {
      const r = Math.min(1, 900 / v.videoWidth, 900 / v.videoHeight)
      const c = document.createElement('canvas')
      c.width = Math.round(v.videoWidth * r) || 600; c.height = Math.round(v.videoHeight * r) || 800
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
      const poster = c.toDataURL('image/jpeg', 0.8)
      done(() => resolve({ blob: file, poster, duration: Math.round(v.duration) }))
    }
    v.onerror = () => done(() => reject(new Error("We couldn't read that video. Try an MP4 from your camera.")))
    v.src = url
  })
}
