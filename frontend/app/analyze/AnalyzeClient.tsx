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
import Sheet from '@/components/ui/Sheet'
import { CoachedMoves, LiveTile, MovesTile, SampleClip, Tips, useToday } from './HomeParts'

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
  const [sheet, setSheet] = useState<null | 'tips' | 'moves'>(null)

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
    setSheet(null)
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
      <div className="sea-in mx-auto w-full max-w-[1180px] px-4 pt-2 sm:px-6">
        <Results
          report={report}
          videoSrc={videoUrl}
          track={track}
          head={
            <>
              <p className="text-[0.92rem] font-semibold">Results</p>
              <h1 className="mt-1 truncate font-display text-[2.2rem] leading-tight sm:text-[2.4rem]">Your coaching</h1>
            </>
          }
          side={
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SaveStatus save={save} onRetry={() => token && file && doSave(token, file, report)} />
              <button onClick={reset} className="btn btn-sea btn-sm">
                <Icon name="upload" size={16} /> Analyze another
              </button>
            </div>
          }
        />
      </div>
    )
  }

  // ── Analyzing ───────────────────────────────────────────────────────────────────────────
  if (stage === 'analyzing') {
    const pct = Math.round((progress?.fraction ?? 0) * 100)
    return (
      <div className="sea-in mx-auto w-full max-w-3xl px-4 pt-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 px-1">
          <div>
            <p className="text-[0.92rem] font-semibold">{progress ? 'Analyzing' : 'Getting ready'}</p>
            <h1 className="mt-1 font-display text-[2rem] leading-tight sm:text-[2.6rem]">Analyzing your dancing.</h1>
          </div>
          <p className="font-display text-[2.6rem] leading-none tabular-nums">{pct}%</p>
        </div>
        <div
          className="mt-4 h-3 overflow-hidden rounded-full bg-[rgb(255_255_255/0.12)]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Analysis progress"
        >
          <div className="h-full rounded-full bg-[#F3EFE4] transition-[width] duration-200" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 px-1 text-sm text-muted">
          {progress
            ? `${progress.mediaS.toFixed(1)} s of ${progress.durationS.toFixed(1)} s · ${progress.moves} move${progress.moves === 1 ? '' : 's'} found so far`
            : 'Loading the pose tracker.'}
        </p>
        <div className="relative mt-4 overflow-hidden rounded-[24px] bg-[#14233A]">
          <video ref={videoRef} muted playsInline className="block max-h-[60vh] w-full" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="flex items-center gap-2 text-sm">
            <Icon name="info" size={16} className="shrink-0" />
            Don’t close this tab till the analysis finishes.
          </p>
          <button onClick={() => abortRef.current?.abort()} className="btn btn-sea-quiet btn-sm">Cancel</button>
        </div>
      </div>
    )
  }

  // ── Home: the big tile to upload, Dance live and the moves I coach ───────────────────────
  return (
    <div className="sea-in mx-auto w-full max-w-[1180px] px-3 pt-2 sm:px-6">
      {sheet === 'tips' && (
        <Sheet title="Before you choose" onClose={() => setSheet(null)}>
          <Tips />
          <button onClick={() => fileInputRef.current?.click()} className="btn btn-dark mt-5 w-full"><Icon name="upload" size={17} />Choose a video</button>
          <p className="mt-2 text-center text-[0.8rem] text-muted">MP4, MOV or WebM · up to {MAX_DURATION_S} seconds</p>
        </Sheet>
      )}
      {sheet === 'moves' && (
        <Sheet title="Moves I can coach" onClose={() => setSheet(null)}>
          <CoachedMoves />
        </Sheet>
      )}
      <input
        id="video-input"
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
      />

      <p className="mt-3 min-h-6 px-1 text-[0.9rem] font-medium text-muted lg:mt-6 lg:text-[1rem]">{today ?? ''}</p>
      <h1 className="sea-head mt-1 px-1 text-[3.1rem] leading-[1.06] lg:text-[4.2rem] lg:leading-[1.05]">Ready to<br className="sm:hidden" /> dance?</h1>

      {stage === 'error' && errorMsg && (
        <div className="cream mt-5 flex items-start gap-3 rounded-2xl bg-blush p-4">
          <Icon name="info" size={22} className="mt-0.5 shrink-0 text-berry" />
          <div>
            <p className="font-semibold text-berry">That didn&rsquo;t work</p>
            <p className="text-sm">{errorMsg}</p>
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2.5 lg:mt-8 lg:h-[400px] lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
        {/* The big tile: the user's dancing, read by the app, then the page's one pink band. A video can be
            dropped on it. */}
        <section
          id="upload"
          aria-label="Upload a clip"
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            pickFile(e.dataTransfer.files?.[0] ?? null)
          }}
          className={`col-span-2 flex scroll-mt-24 flex-col overflow-hidden rounded-2xl transition-shadow lg:col-span-1 lg:rounded-[24px] ${dragging ? 'ring-4 ring-[#F3EFE4]' : ''}`}
        >
          <SampleClip className="h-[186px] shrink-0 lg:h-auto lg:min-h-0 lg:flex-1" />
          <div className="band p-4 lg:flex lg:items-end lg:justify-between lg:gap-6 lg:p-5">
            {file ? (
              <>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-[1.35rem] leading-tight lg:text-[1.5rem]">{file.name}</h2>
                  <p className="mt-0.5 text-[0.92rem]">
                    {(file.size / 1024 / 1024).toFixed(1)} MB ·{' '}
                    <button onClick={() => fileInputRef.current?.click()} className="font-semibold underline underline-offset-4">choose another</button>
                  </p>
                </div>
                <button onClick={start} className="btn btn-dark mt-3 w-full shrink-0 lg:mt-0 lg:w-auto">
                  Analyze my dancing <Icon name="arrowRight" size={18} />
                </button>
              </>
            ) : (
              <>
                <div>
                  <h2 className="font-display text-[1.6rem] leading-tight lg:text-[1.8rem]">Upload a clip</h2>
                  <p className="mt-0.5 text-[0.92rem] lg:text-[0.98rem]">I&rsquo;ll give you corrections on every move.</p>
                </div>
                <button onClick={() => setSheet('tips')} className="btn btn-dark mt-3 w-full shrink-0 lg:mt-0 lg:w-auto">
                  <Icon name="upload" size={17} />Choose a video
                </button>
              </>
            )}
            {fileError && (
              <p className="mt-3 flex basis-full items-start gap-2 rounded-xl bg-[#FBF3EA] px-3 py-2 text-sm font-medium text-berry lg:hidden">
                <Icon name="info" size={16} className="mt-0.5 shrink-0" /> {fileError}
              </p>
            )}
          </div>
        </section>

        <LiveTile className="aspect-[4/5] lg:aspect-auto" />
        <MovesTile onOpen={() => setSheet('moves')} className="aspect-[4/5] lg:aspect-auto" />
      </div>
      {fileError && (
        <p className="cream mt-3 hidden items-start gap-2 rounded-2xl bg-blush px-4 py-3 text-sm font-medium text-berry lg:flex">
          <Icon name="info" size={16} className="mt-0.5 shrink-0" /> {fileError}
        </p>
      )}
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
