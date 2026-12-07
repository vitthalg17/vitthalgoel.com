'use client'

import { useEffect, useRef } from 'react'
import { useTheme } from 'next-themes'

const SRC = '/videos/donuts.mp4'
const FPS = 50 // the clip's frame rate: seeks land on whole frames
// phones are left out: globals.css hides it below this width too
const WIDE = '(min-width: 768px)'
// how quickly the shown frame catches up with the scroll position, in seconds;
// small enough to feel attached to the scrollbar, big enough to smooth out
// the steps a mouse wheel scrolls in
const SMOOTHING = 0.12

// Dark mode's background: the donuts clip, scrubbed by the scroll position so
// the top of the page is its first frame and the bottom its last. It sits
// fixed behind the content column like the hyperspace canvas; globals.css
// tints it and only shows it in dark mode outside the Star Wars theme.
//
// The file is ~24MB, so it is only fetched once dark mode is on and the
// screen is at least tablet-wide; light-mode and phone visitors never
// download it. Once fetched it stays, so switching back is instant.
export default function DonutsScroll() {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === 'dark'
  const wrapRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

  // Fetch the clip the first time it can be seen.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !dark) return
    const mq = window.matchMedia(WIDE)
    function load() {
      if (!mq.matches || video!.getAttribute('src')) return
      video!.src = SRC
      video!.load()
    }
    load()
    mq.addEventListener('change', load)
    return () => mq.removeEventListener('change', load)
  }, [dark])

  // Scroll position -> frame. The video never plays: every frame on screen
  // comes from setting currentTime. Two things keep that smooth:
  //  - the shown position eases toward the scroll position instead of jumping
  //    to it, so a wheel's 100px steps become a glide;
  //  - a new seek is only issued once the previous one has landed, so a fast
  //    scroll never piles up seeks the decoder can't keep up with.
  useEffect(() => {
    const video = videoRef.current
    const wrap = wrapRef.current
    if (!video || !wrap) return
    const html = document.documentElement

    let target = 0 // scroll progress, 0 at the top, 1 at the bottom
    let current = 0 // the progress the video is easing toward target with
    let shownFrame = -1
    let raf = 0
    let last = 0

    const visible = () => html.classList.contains('dark') && !html.classList.contains('sw')

    function progress() {
      const max = html.scrollHeight - window.innerHeight
      return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
    }

    function seek() {
      const duration = video!.duration
      if (!duration || video!.seeking) return // 'seeked' calls back in
      const frames = Math.floor(duration * FPS)
      const frame = Math.min(frames - 1, Math.round(current * (frames - 1)))
      if (frame === shownFrame) return
      shownFrame = frame
      // the middle of the frame, so float rounding never shows its neighbour
      video!.currentTime = (frame + 0.5) / FPS
    }

    function tick(now: number) {
      raf = 0
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60
      last = now
      current += (target - current) * (1 - Math.exp(-dt / SMOOTHING))
      if (Math.abs(target - current) < 0.0002) current = target
      seek()
      if (current !== target) raf = requestAnimationFrame(tick)
      else last = 0
    }

    function onScroll() {
      target = progress()
      if (!visible()) {
        // hidden: keep the position, skip the decoding
        current = target
        return
      }
      if (!raf) raf = requestAnimationFrame(tick)
    }

    // First frame ready: jump straight to wherever the page is scrolled to.
    function onReady() {
      target = current = progress()
      shownFrame = -1
      seek()
      wrap!.dataset.ready = ''
    }

    // Coming back into view (theme switched to dark, Star Wars theme off):
    // catch up with the scrolling that happened while it was hidden.
    const classWatch = new MutationObserver(() => {
      if (visible() && video.readyState >= 1) {
        current = target = progress()
        seek()
      }
    })
    classWatch.observe(html, { attributes: true, attributeFilter: ['class'] })

    video.addEventListener('loadeddata', onReady)
    video.addEventListener('seeked', seek)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)

    return () => {
      cancelAnimationFrame(raf)
      classWatch.disconnect()
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('seeked', seek)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <div id="donuts-bg" ref={wrapRef} aria-hidden="true">
      <video
        ref={videoRef}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
      />
    </div>
  )
}
