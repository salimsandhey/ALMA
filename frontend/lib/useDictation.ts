import { useCallback, useEffect, useRef } from 'react'
import { Platform } from 'react-native'

/**
 * Shared speech-to-text session that tolerates natural pauses.
 *
 * Why this exists: in expo-speech-recognition's default (non-continuous) mode,
 * iOS 18+ and Android end the session on the first final result, which they
 * emit after a very short pause. Users could not stop to breathe mid-sentence.
 *
 * Instead we run the recognizer in continuous mode, collect each final
 * segment, and end the session ourselves once the user has been silent for
 * `silenceMs`. The mic button still stops it immediately.
 */

const _speechMod = (() => {
  try { return require('expo-speech-recognition') } catch { return null }
})()

export const SpeechModule = _speechMod?.ExpoSpeechRecognitionModule ?? null
const useSpeechHook: (event: string, cb: (e: any) => void) => void =
  _speechMod?.useSpeechRecognitionEvent ?? ((_e: string, _cb: any) => {})

export const IS_NATIVE_SPEECH = SpeechModule !== null

// Continuous recognition is only available on Android 13 (API 33) and newer.
const SUPPORTS_CONTINUOUS =
  Platform.OS !== 'android' || (typeof Platform.Version === 'number' && Platform.Version >= 33)

export interface DictationOptions {
  /** Live transcript so far (finished segments + the current partial). */
  onInterim?: (text: string) => void
  /** Called once per session if anything was heard. texts[0] is the full
   * transcript; extra entries are recognizer alternatives (single-segment only). */
  onFinal?: (texts: string[]) => void
  /** Called whenever the session ends, after onFinal. Use for audio cleanup. */
  onEnd?: () => void
  /** Called on an error when nothing usable was captured. */
  onError?: (code: string) => void
  /** How long the user may pause before we stop listening. */
  silenceMs?: number
  /** Give up if nothing at all is heard for this long after starting. */
  noSpeechMs?: number
  /** Hard cap on one session. */
  maxMs?: number
  maxAlternatives?: number
}

export function useDictation(opts: DictationOptions) {
  const optsRef = useRef(opts)
  optsRef.current = opts

  const activeRef = useRef(false)       // this instance owns the running session
  const finishedRef = useRef(false)     // onFinal/onEnd already delivered
  const segmentsRef = useRef<string[]>([])
  const lastAltsRef = useRef<string[]>([])
  const interimRef = useRef('')
  const errorRef = useRef<string | null>(null)
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = () => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current)
    if (maxTimer.current) clearTimeout(maxTimer.current)
    if (abortTimer.current) clearTimeout(abortTimer.current)
    silenceTimer.current = maxTimer.current = abortTimer.current = null
  }

  const joined = () => segmentsRef.current.join(' ').replace(/\s{2,}/g, ' ').trim()

  const stop = useCallback(() => {
    if (!activeRef.current || !SpeechModule) return
    if (silenceTimer.current) { clearTimeout(silenceTimer.current); silenceTimer.current = null }
    try { SpeechModule.stop() } catch {}
    // If the native layer never reports "end", force it so the UI can't hang.
    if (!abortTimer.current) {
      abortTimer.current = setTimeout(() => {
        try { SpeechModule.abort() } catch {}
      }, 1500)
    }
  }, [])

  const armSilenceTimer = (ms: number) => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current)
    silenceTimer.current = setTimeout(stop, ms)
  }

  const finish = () => {
    if (finishedRef.current) return
    finishedRef.current = true
    activeRef.current = false
    clearTimers()

    const full = joined() || interimRef.current.trim()
    const o = optsRef.current
    if (full) {
      const texts = segmentsRef.current.length === 1 && lastAltsRef.current.length > 0
        ? lastAltsRef.current
        : [full]
      o.onInterim?.('')
      o.onFinal?.(texts)
    } else {
      o.onInterim?.('')
      o.onError?.(errorRef.current ?? 'no-speech')
    }
    o.onEnd?.()
  }

  useSpeechHook('result', (e: any) => {
    if (!activeRef.current) return
    const results: any[] = e?.results ?? []
    const text: string = (results[0]?.transcript ?? '').trim()
    if (!text) return

    const sofar = joined()
    if (e.isFinal) {
      // Some iOS versions send the whole transcript again instead of only the
      // new segment — replace rather than duplicate in that case.
      if (sofar && text.toLowerCase().startsWith(sofar.toLowerCase())) {
        segmentsRef.current = [text]
      } else {
        segmentsRef.current.push(text)
      }
      lastAltsRef.current = results.map((r) => (r?.transcript ?? '').trim()).filter(Boolean)
      interimRef.current = ''
      optsRef.current.onInterim?.(joined())
    } else {
      const live = sofar && !text.toLowerCase().startsWith(sofar.toLowerCase())
        ? `${sofar} ${text}`
        : text
      interimRef.current = live
      optsRef.current.onInterim?.(live)
    }
    armSilenceTimer(optsRef.current.silenceMs ?? 2500)
  })

  useSpeechHook('error', (e: any) => {
    if (!activeRef.current) return
    errorRef.current = String(e?.error || e?.code || 'unknown').toLowerCase()
    // Some platforms emit "error" without a following "end".
    setTimeout(finish, 300)
  })

  useSpeechHook('end', () => {
    if (!activeRef.current) return
    finish()
  })

  useEffect(() => () => {
    clearTimers()
    if (activeRef.current) {
      activeRef.current = false
      try { SpeechModule?.abort() } catch {}
    }
  }, [])

  /** Starts a session. Caller handles permissions first. Throws if start fails. */
  const start = useCallback(async () => {
    if (!SpeechModule) throw new Error('speech-unavailable')
    const o = optsRef.current
    clearTimers()
    segmentsRef.current = []
    lastAltsRef.current = []
    interimRef.current = ''
    errorRef.current = null
    finishedRef.current = false
    activeRef.current = true

    armSilenceTimer(o.noSpeechMs ?? 8000)
    maxTimer.current = setTimeout(stop, o.maxMs ?? 60000)

    try {
      await SpeechModule.start({
        lang: 'en-US',
        interimResults: true,
        maxAlternatives: o.maxAlternatives ?? 1,
        continuous: SUPPORTS_CONTINUOUS,
        requiresOnDeviceRecognition: false,
        addsPunctuation: false,
        iosTaskHint: 'dictation',
        // Only honoured by some Android recognizers (mainly older ones where
        // continuous mode isn't available) — asks them to wait out pauses.
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: o.silenceMs ?? 2500,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: o.silenceMs ?? 2500,
          EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 3000,
        },
      })
    } catch (err) {
      activeRef.current = false
      clearTimers()
      throw err
    }
  }, [stop])

  return { start, stop }
}
