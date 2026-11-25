'use client'
// Upload: the clip is analysed right here in the browser by the same pose model and MoveEngine
// /live runs (lib/upload/analyzeVideo.ts), so an upload gets exactly the moves and coaching the
// real-footage tests verify. The result is then saved to the user's sessions.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import { createPoseLandmarker, delegateFor } from '@/lib/live/pose'
import {
  AnalysisError, MAX_DURATION_S, MAX_FILE_BYTES, analyzeVideo, captureFrame, loadVideo,
  type AnalysisProgress,
} from '@/lib/upload/analyzeVideo'
import { buildReport, type SessionReport } from '@/lib/upload/report'
import { trackToGzip, type PoseTrack } from '@/lib/upload/poseTrack'
import { shrinkForSaving } from '@/lib/upload/shrink'
import { SAVE_LIMIT_BYTES } from '@/lib/media/saveLimit'
import { saveSession, useAuthToken } from '@/lib/sessions'
import { useWakeLock } from '@/lib/useWakeLock'
import Results from '@/components/results/Results'
import { drawPoseOver } from '@/components/results/SkeletonVideo'
import Icon from '@/components/ui/Icon'
import Mascot from '@/components/ui/Mascot'
import { CoachedMoves, LiveTile, Tips, useToday } from './HomeParts'

type Stage = 'idle' | 'analyzing' | 'done' | 'error'
type SaveState =
  | { kind: 'idle' }
  | { kind: 'shrinking'; progress: number }
  | { kind: 'saving' }
  | { kind: 'saved'; id: string }
  | { kind: 'failed'; message: string }

const VIDEO_EXT = /\.(mp4|m4v|mov|webm)$/i

function checkFile(f: File): string | null {
  if (!VIDEO_EXT.test(f.name) && !f.type.startsWith('video/')) return 'Pick an .mp4, .mov or .webm file.'
  if (!VIDEO_EXT.test(f.name)) return 'Only .mp4, .mov, .m4v and .webm videos can be saved.'
  if (f.size > MAX_FILE_BYTES) return `That file is ${(f.size / 1024 / 1024).toFixed(0)} MB. The limit is ${MAX_FILE_BYTES / 1024 / 1024} MB.`
  return null
}

/** The moment that best shows the clip: the top-scoring move, else the first move, else 1 s in. */
function thumbTime(report: SessionReport): number {
  const scored = report.moves.filter((m) => m.score !== null)
  const pick = scored.length ? scored.reduce((a, b) => ((b.score ?? 0) > (a.score ?? 0) ? b : a)) : report.moves[0]
  return pick ? (pick.start_s + pick.end_s) / 2 : Math.min(1, report.duration_s / 2)
}

export default function AnalyzeClient() {
  const { token, ready } = useAuthToken()

  const [stage, setStage] = useState<Stage>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState<AnalysisProgress | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [report, setReport] = useState<SessionReport | null>(null)
  const [track, setTrack] = useState<PoseTrack | null>(null)
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const today = useToday()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const pendingSave = useRef<{ thumb: Blob | null; pose: Blob | null } | null>(null)

  useEffect(() => {
    // A file picked before hydration finished: the input holds it, but React never saw onChange.
    const pre = fileInputRef.current?.files?.[0]
    if (pre) pickFile(pre)
  }, [])

  // Leaving the page mid-analysis stops it; the run then frees its model.
  useEffect(() => () => abortRef.current?.abort(), [])

  // A phone that locks its screen pauses the video, and the analysis with it.
  useWakeLock(stage === 'analyzing')

  // The object URL lives as long as the results that play it.
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl) }, [videoUrl])

  function pickFile(f: File | null) {
    setFileError(null)
    if (!f) {
      setFile(null)
      return
    }
    const problem = checkFile(f)
    if (problem) {
      setFile(null)
      setFileError(problem)
      return
    }
    setFile(f)
  }

  function drawPose(lm: NormalizedLandmark[] | null) {
    if (videoRef.current && canvasRef.current) drawPoseOver(canvasRef.current, videoRef.current, lm)
  }

  // The analysis runs once its video element is on the page: browsers only present frames - and
  // so only fire requestVideoFrameCallback - for a video in the document.
  useEffect(() => {
    if (stage !== 'analyzing' || !file || !videoRef.current) return
    const video = videoRef.current
    const abort = new AbortController()
    abortRef.current = abort
    const url = URL.createObjectURL(file)
    let cancelled = false

    // Each run owns its model: in development React runs this effect twice, and the first run
    // must not close the second's.
    let landmarker: PoseLandmarker | null = null
    ;(async () => {
      try {
        ;[landmarker] = await Promise.all([createPoseLandmarker(delegateFor('upload')), loadVideo(video, url)])
        if (abort.signal.aborted) throw new AnalysisError('aborted', 'Analysis canceled.')
        // In development a phone's console reaches the dev server's log, so how far an upload got,
        // and what the frame walk had to work around, can be read there.
        const dev = process.env.NODE_ENV === 'development'
        let loggedAt = -Infinity
        const result = await analyzeVideo(video, landmarker, {
          signal: abort.signal,
          onProgress: (p) => {
            setProgress(p)
            if (dev && performance.now() - loggedAt > 5000) {
              loggedAt = performance.now()
              console.log(`[upload] ${p.mediaS.toFixed(1)} s of ${p.durationS.toFixed(1)} s read, ${p.frames} frames`)
            }
          },
          onFrame: (lm) => drawPose(lm),
          onNote: dev ? (m) => console.log(`[upload] ${m}`) : undefined,
        })
        landmarker.close()
        landmarker = null
        const rep = buildReport(result.events, result.durationMs)
        if (process.env.NODE_ENV === 'development') {
          // What the analysis saw, for checking an upload against its footage (and for tests that
          // drive this page).
          ;(window as unknown as Record<string, unknown>).__uploadDebug = {
            report: rep,
            frames: result.frames,
            framesWithPose: result.framesWithPose,
            walk: result.walk,
            size: [result.width, result.height],
            delegate: delegateFor('upload'),
            dropped: result.dropped,
          }
          console.log(`[upload] ${result.frames} frames (${result.framesWithPose} with a pose), ` +
            `${result.walk.recovered} recovered, ${result.walk.gaps} gaps; ${rep.moves.length} moves`)
        }
        // The thumbnail and the pose track are made now, while this element still holds the video.
        const [thumb, pose] = await Promise.all([
          captureFrame(video, thumbTime(rep)).catch(() => null),
          trackToGzip(result.track).catch(() => null),
        ])
        if (cancelled) {
          URL.revokeObjectURL(url)
          return
        }
        pendingSave.current = { thumb, pose }
        setReport(rep)
        setTrack(result.track)
        setVideoUrl(url)
        setStage('done')
      } catch (e) {
        ;(landmarker as PoseLandmarker | null)?.close()
        URL.revokeObjectURL(url)
        if (cancelled) return
        if (e instanceof AnalysisError && e.kind === 'aborted') {
          setStage('idle')
          return
        }
        setErrorMsg(e instanceof AnalysisError ? e.message : 'Something went wrong while analyzing the video. Please try again.')
        setStage('error')
        if (!(e instanceof AnalysisError)) console.error('[upload] analysis failed', e)
      }
    })()

    return () => {
      cancelled = true
      abort.abort()
    }
  }, [stage, file])

  // Save as soon as there is something to save.
  useEffect(() => {
    if (stage !== 'done' || !report || !file || save.kind !== 'idle' || !ready) return
    if (!token) {
      setSave({ kind: 'failed', message: 'Sign in to save this session.' })
      return
    }
    void doSave(token, file, report)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, report, file, token, ready])

  async function doSave(tok: string, f: File, rep: SessionReport) {
    try {
      // Storage takes files up to 50 MB, so a bigger upload is saved as a smaller copy (lib/upload/shrink.ts).
      if (f.size > SAVE_LIMIT_BYTES) setSave({ kind: 'shrinking', progress: 0 })
      const video = await shrinkForSaving(f, (p) => setSave({ kind: 'shrinking', progress: p }))
      setSave({ kind: 'saving' })
      const parts = pendingSave.current ?? { thumb: null, pose: null }
      const saved = await saveSession(tok, { video, report: rep, ...parts })
      setSave({ kind: 'saved', id: saved.id })
    } catch (e) {
      setSave({ kind: 'failed', message: e instanceof Error ? e.message : 'Saving failed.' })
    }
  }

  function start() {
    if (!file) return
    setErrorMsg(null)
    setProgress(null)
    setReport(null)
    setTrack(null)
    setSave({ kind: 'idle' })
    setStage('analyzing')
  }

  function reset() {
    abortRef.current?.abort()
    setStage('idle')
    setFile(null)
    setFileError(null)
    setProgress(null)
    setReport(null)
    setTrack(null)
    setVideoUrl(null)
    setSave({ kind: 'idle' })
    pendingSave.current = null
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // ── Results ─────────────────────────────────────────────────────────────────────────────
  if (stage === 'done' && report) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">Results</p>
            <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
              Your <span className="text-rose-deep">coaching</span>
            </h1>
            {file && <p className="mt-1 truncate text-muted">{file.name}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SaveStatus save={save} onRetry={() => token && file && doSave(token, file, report)} />
            <button onClick={reset} className="btn btn-dark btn-sm">
              <Icon name="upload" size={16} /> Analyze another
            </button>
          </div>
        </div>
        <Results report={report} videoSrc={videoUrl} track={track} />
      </div>
    )
  }

  // ── Analysing ───────────────────────────────────────────────────────────────────────────
  if (stage === 'analyzing') {
    const pct = Math.round((progress?.fraction ?? 0) * 100)
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="card space-y-5 p-4 sm:p-6">
          <div className="flex items-end justify-between gap-4 px-1">
            <div>
              <p className="eyebrow">{progress ? 'Analyzing' : 'Getting ready'}</p>
              <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Analyzing your dancing.</h1>
            </div>
            <p className="text-4xl font-extrabold">{pct}%</p>
          </div>
          <div
            className="h-3 overflow-hidden rounded-full bg-sunken"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Analysis progress"
          >
            <div className="h-full rounded-full bg-sun transition-[width] duration-200" style={{ width: `${pct}%` }} />
          </div>
          <p className="px-1 text-sm text-muted">
            {progress
              ? `${progress.mediaS.toFixed(1)} s of ${progress.durationS.toFixed(1)} s · ${progress.moves} move${progress.moves === 1 ? '' : 's'} found so far`
              : 'Loading the pose tracker.'}
          </p>
          <div className="relative overflow-hidden rounded-[1.25rem] bg-ink">
            <video ref={videoRef} muted playsInline className="block max-h-[60vh] w-full" />
            <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="flex items-center gap-2 text-sm text-muted">
              <Icon name="info" size={16} className="shrink-0" />
              Don’t close this tab till the analysis finishes.
            </p>
            <button onClick={() => abortRef.current?.abort()} className="btn btn-quiet btn-sm">Cancel</button>
          </div>
        </div>
      </div>
    )
  }

  // ── Home: the two ways in, side by side and the same size, then what the coach knows ─────
  return (
    <div className="mx-auto w-full max-w-5xl animate-enter px-3.5 pt-2 sm:px-6">
      <div className="mx-1.5 mb-6 mt-3.5">
        <p className="eyebrow mb-2 min-h-6">{today ? `${today.greeting} · ${today.date}` : ''}</p>
        <h1 className="font-display text-[clamp(2.4rem,5.6vw,4rem)] leading-[1.05]">Ready to dance?</h1>
      </div>

      {stage === 'error' && errorMsg && (
        <div className="mb-3.5 flex items-start gap-3 rounded-[2rem] bg-blush p-5">
          <Icon name="info" size={22} className="mt-0.5 shrink-0 text-berry" />
          <div>
            <p className="font-semibold text-berry">That didn&rsquo;t work</p>
            <p className="text-sm">{errorMsg}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3.5 [grid-auto-rows:420px] min-[901px]:grid-cols-2 min-[901px]:[grid-auto-rows:clamp(400px,56vh,520px)]">
        {/* Analyze a clip: the page's one pink band, with the cream sheet pulled up over it and Pip peeking. */}
        <section id="upload" className="band flex scroll-mt-24 flex-col overflow-hidden rounded-[2.25rem] shadow-[var(--shadow)]" aria-label="Analyze a clip">
          <div className="flex items-end justify-between gap-3 px-[22px] pt-[22px] sm:px-[26px]">
            <div>
              <h2 className="font-display text-[1.3rem] font-medium leading-tight">Analyze a clip</h2>
              <p className="text-[0.95rem]">Upload a clip for me to analyze! I&rsquo;ll provide technique-backed critiques and scoring.</p>
            </div>
            <Mascot width={86} className="mb-[-6px] h-auto w-[70px] shrink-0 animate-bob sm:w-[86px]" />
          </div>

          <div className="relative z-[1] flex min-h-0 flex-1 flex-col gap-2.5 rounded-t-[26px] bg-surface p-4">
            <label
              htmlFor="video-input"
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                pickFile(e.dataTransfer.files?.[0] ?? null)
              }}
              className={`group grid min-h-0 flex-1 cursor-pointer place-items-center content-center gap-2 rounded-[22px] border-[1.5px] border-dashed p-5 text-center transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink ${
                dragging ? 'is-over border-ink bg-white/60' : 'border-ink/30 bg-white/35 hover:border-ink hover:bg-white/60'
              }`}
            >
              {/* Three stills of the user's own moves, fanned; they spread when a video is over them. */}
              <span aria-hidden className="relative mb-1 h-24 w-60 scale-[0.85] [@media(min-width:701px)]:scale-100">
                {[
                  ['/media/me/session-3.jpg', '-translate-x-[110%] translate-y-2 -rotate-[9deg] group-hover:-translate-x-[124%] group-hover:translate-y-2.5 group-hover:-rotate-[13deg] group-[.is-over]:-translate-x-[124%] group-[.is-over]:-rotate-[13deg]'],
                  ['/media/me/session-1.jpg', 'z-[1] -translate-x-1/2 group-hover:-translate-y-1.5 group-[.is-over]:-translate-y-1.5'],
                  ['/media/me/session-5.jpg', 'translate-x-[10%] translate-y-2 rotate-[9deg] group-hover:translate-x-[24%] group-hover:translate-y-2.5 group-hover:rotate-[13deg] group-[.is-over]:translate-x-[24%] group-[.is-over]:rotate-[13deg]'],
                ].map(([src, move]) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={src} src={src} alt="" className={`absolute left-1/2 top-3 h-[72px] w-[116px] rounded-[10px] border-[3px] border-[#FBF3EA] object-cover shadow-[0_14px_26px_-16px_rgb(28_47_77/0.7)] transition-transform duration-500 ease-[var(--ease)] ${move}`} />
                ))}
              </span>
              {file ? (
                <>
                  <b className="max-w-full truncate font-semibold">{file.name}</b>
                  <small className="text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB · tap to choose another</small>
                </>
              ) : (
                <>
                  <b className="font-semibold">
                    <span className="[@media(hover:none)]:hidden">Drop your video here</span>
                    <span className="hidden [@media(hover:none)]:inline">Pick a clip from your camera roll</span>
                  </b>
                  <small className="text-balance text-muted">
                    <span className="[@media(hover:none)]:hidden">or browse your files. </span>
                    MP4, MOV or WebM · up to {MAX_DURATION_S} seconds · {MAX_FILE_BYTES / 1024 / 1024} MB
                  </small>
                  <span className="btn btn-dark mt-2">Choose a video</span>
                </>
              )}
              <input
                id="video-input"
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/*"
                className="sr-only"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
            </label>

            {fileError && (
              <p className="flex items-start gap-2 rounded-2xl bg-blush px-3 py-2 text-sm font-medium text-berry">
                <Icon name="info" size={16} className="mt-0.5 shrink-0" /> {fileError}
              </p>
            )}
            {file && (
              <button onClick={start} className="btn btn-dark min-h-[52px] w-full text-base">
                Analyze my dancing <Icon name="arrowRight" size={18} />
              </button>
            )}
          </div>
        </section>

        <LiveTile />
      </div>

      <div className="mt-3.5 space-y-3.5">
        <CoachedMoves />
        <Tips />
      </div>
    </div>
  )
}

function SaveStatus({ save, onRetry }: { save: SaveState; onRetry: () => void }) {
  switch (save.kind) {
    case 'shrinking':
      return (
        <span className="chip bg-surface text-muted">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted border-t-transparent" />
          Shrinking your video to save it… {Math.round(save.progress * 100)}%
        </span>
      )
    case 'saving':
      return (
        <span className="chip bg-surface text-muted">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted border-t-transparent" />
          Saving…
        </span>
      )
    case 'saved':
      return (
        <Link href={`/session/${save.id}`} className="chip chip-btn bg-olive-soft text-olive-deep hover:brightness-95">
          <Icon name="check" size={14} strokeWidth={3} /> Saved to your sessions
        </Link>
      )
    case 'failed':
      return (
        <span className="chip bg-blush text-berry" title={save.message}>
          Not saved
          <button onClick={onRetry} className="underline underline-offset-2">Retry</button>
        </span>
      )
    default:
      return null
  }
}
