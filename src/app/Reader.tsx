"use client";

import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type Mode = "input" | "reader";

function tokenize(text: string): string[] {
  if (!text) return [];
  // Split on whitespace, keep punctuation attached. Also break very long words.
  const raw = text
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  // Break extremely long tokens (e.g., URLs) into chunks of 14 chars
  const out: string[] = [];
  for (const w of raw) {
    if (w.length <= 14) {
      out.push(w);
    } else {
      for (let i = 0; i < w.length; i += 13) {
        out.push(w.slice(i, i + 13) + (i + 13 < w.length ? "-" : ""));
      }
    }
  }
  return out;
}

// Compute the middle character index for a word
function orpIndex(word: string): number {
  const len = word.length;
  if (len <= 1) return 0;
  return Math.floor(len / 2);
}

// Stripped-down word for ORP highlighting (ignore leading punctuation)
function getDisplayParts(word: string) {
  const idx = orpIndex(word);
  const safeIdx = Math.min(idx, Math.max(0, word.length - 1));
  return {
    before: word.slice(0, safeIdx),
    pivot: word.slice(safeIdx, safeIdx + 1),
    after: word.slice(safeIdx + 1),
  };
}

// Words that should pause slightly longer (end of sentence/clause)
function pauseMultiplier(word: string): number {
  const last = word.slice(-1);
  if (/[.!?]/.test(last)) return 2.2;
  if (/[,;:)\]]/.test(last)) return 1.5;
  return 1;
}

// Format a millisecond duration as "Xh Ym Zs" / "Xm Ys" / "Xs"
function formatDuration(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return "0s";
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export default function Reader() {
  const [mode, setMode] = useState<Mode>("input");
  const [pasted, setPasted] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [words, setWords] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [wpm, setWpm] = useState(300);
  const [fontSize, setFontSize] = useState(72); // px
  const [fullscreen, setFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastTapAtRef = useRef(0);
  const fullTextRef = useRef<HTMLDivElement | null>(null);

  // Client-side PDF reader using pdfjs-dist
  async function readPDF(file: File) {
    // Dynamically import pdfjs only when needed on the client
    const pdfjsLib = await import("pdfjs-dist");
    
    // Set up worker for first use - use local worker from package
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url
      ).toString();
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let text = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item: any) => item.str).join(" ");
    }
    return text;
  }

  // ---- File handling ----
  const handleFile = useCallback(async (file: File) => {
    setParseError(null);
    setParsing(true);
    try {
      const name = file.name.toLowerCase();
      const type = file.type.toLowerCase();

      let text = "";
      if (name.endsWith(".pdf") || type === "application/pdf") {
        // Parse PDFs on the client because pdfjs relies on browser APIs
        text = await readPDF(file);
      } else {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/parse", { method: "POST", body: fd });
        const data = (await res.json()) as { text?: string; error?: string };
        if (!res.ok || !data.text) {
          throw new Error(data.error || "Failed to parse file");
        }
        text = data.text;
      }

      const tokens = tokenize(text);
      if (tokens.length === 0) throw new Error("No readable text found in file.");
      setWords(tokens);
      setIndex(0);
      setMode("reader");
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Failed to parse file");
    } finally {
      setParsing(false);
    }
  }, []);

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const startWithPasted = () => {
    setParseError(null);
    const tokens = tokenize(pasted);
    if (tokens.length === 0) {
      setParseError("Please paste some text first.");
      return;
    }
    setWords(tokens);
    setIndex(0);
    setMode("reader");
  };

  // ---- Playback ----
  const baseDelay = useMemo(() => 60000 / wpm, [wpm]);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!playing) {
      stopTimer();
      return;
    }
    if (index >= words.length) {
      setPlaying(false);
      return;
    }
    const word = words[index] ?? "";
    const delay = baseDelay * pauseMultiplier(word);
    timerRef.current = window.setTimeout(() => {
      setIndex((i) => {
        if (i + 1 >= words.length) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, delay);
    return () => stopTimer();
  }, [playing, index, baseDelay, words, stopTimer]);

  const togglePlay = useCallback(() => {
    if (words.length === 0) return;
    setPlaying((p) => {
      // If at end, restart from beginning when pressing play
      if (!p && index >= words.length - 1) {
        setIndex(0);
      }
      return !p;
    });
  }, [words.length, index]);

  const restart = useCallback(() => {
    setIndex(0);
  }, []);

  const pausePlayback = useCallback(() => {
    setPlaying(false);
  }, []);

  const skip = useCallback(
    (delta: number) => {
      setIndex((i) => Math.min(words.length - 1, Math.max(0, i + delta)));
    },
    [words.length]
  );

  // ---- Fullscreen ----
  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const onReaderTouchEnd = useCallback(() => {
    if (!fullscreen) return;
    const now = Date.now();
    if (now - lastTapAtRef.current < 280) {
      togglePlay();
    }
    lastTapAtRef.current = now;
  }, [fullscreen, togglePlay]);

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    if (mode !== "reader") return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        skip(-10);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skip(10);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setWpm((w) => Math.min(1000, w + 25));
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setWpm((w) => Math.max(100, w - 25));
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === "Escape" && document.fullscreenElement) {
        // browser handles
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, togglePlay, skip, toggleFullscreen]);

  // Auto-scroll the full text display to keep current word visible
  useEffect(() => {
    if (fullTextRef.current && words.length > 0) {
      const currentWords = fullTextRef.current.querySelectorAll('span');
      if (currentWords[index]) {
        const word = currentWords[index] as HTMLElement;
        const container = fullTextRef.current;
        const wordTop = word.offsetTop;
        const wordBottom = wordTop + word.offsetHeight;
        const containerTop = container.scrollTop;
        const containerBottom = containerTop + container.clientHeight;
        
        if (wordTop < containerTop) {
          container.scrollTop = wordTop - 20;
        } else if (wordBottom > containerBottom) {
          container.scrollTop = wordBottom - container.clientHeight + 20;
        }
      }
    }
  }, [index, words]);

  // ---- Compute reader values (must be before conditional render) ----
  // Sum of pause multipliers (caches to avoid O(n) every render of slider)
  const totalUnits = useMemo(
    () => words.reduce((s, w) => s + pauseMultiplier(w), 0),
    [words]
  );
  const remainingUnits = useMemo(() => {
    let s = 0;
    for (let i = index; i < words.length; i++) s += pauseMultiplier(words[i]);
    return s;
  }, [words, index]);

  // ---- Render ----
  if (mode === "input") {
    return (
      <InputView
        pasted={pasted}
        setPasted={setPasted}
        onStart={startWithPasted}
        onDrop={onDrop}
        dragOver={dragOver}
        setDragOver={setDragOver}
        onPickFile={() => fileInputRef.current?.click()}
        fileInputRef={fileInputRef}
        onFileInput={onFileInput}
        parsing={parsing}
        error={parseError}
      />
    );
  }

  const current = words[Math.min(index, words.length - 1)] ?? "";
  const { before, pivot, after } = getDisplayParts(current);
  const progress = words.length ? ((index + 1) / words.length) * 100 : 0;

  const totalMs = totalUnits * baseDelay;
  const remainingMs = remainingUnits * baseDelay;

  return (
    <div
      ref={containerRef}
      className="flex flex-col w-full min-h-screen bg-[#0b0f0d] text-slate-100 select-none"
    >
      {!fullscreen && (
        <header className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/5">
          <div className="flex items-center gap-2">
            <LogoMark />
            <span className="font-semibold tracking-tight text-lg">SpeedRead</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setPlaying(false);
                setMode("input");
              }}
              className="text-sm text-slate-400 hover:text-white transition px-3 py-1.5 rounded-md hover:bg-white/5"
            >
              New text
            </button>
            <button
              onClick={toggleFullscreen}
              title="Toggle fullscreen (F)"
              className="text-sm text-slate-400 hover:text-white transition px-3 py-1.5 rounded-md hover:bg-white/5 flex items-center gap-1.5"
            >
              {fullscreen ? <IconMinimize /> : <IconMaximize />}
              <span className="hidden sm:inline">
                {fullscreen ? "Exit fullscreen" : "Fullscreen"}
              </span>
            </button>
          </div>
        </header>
      )}

      {/* Reader area */}
      <main
        className={`flex-1 flex flex-col items-center justify-center relative ${fullscreen ? "px-2" : "px-4"}`}
        onDoubleClick={togglePlay}
        onTouchEnd={onReaderTouchEnd}
      >
        <div className="relative w-full max-w-5xl flex flex-col items-center justify-center gap-8">
          {!fullscreen && (
            <div className="absolute inset-x-0 top-0 bottom-0 flex items-center justify-center pointer-events-none">
              <div className="w-px h-12 sm:h-20 bg-transparent" />
            </div>
          )}
          
          {/* Full text box */}
          {!fullscreen && (
            <div ref={fullTextRef} className="w-full max-w-2xl bg-white/[0.03] border border-white/10 rounded-lg p-4 sm:p-6 text-sm text-slate-300 leading-relaxed max-h-48 overflow-y-auto scroll-smooth" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              <FullTextDisplay words={words} currentIndex={index} />
            </div>
          )}
          
          <WordDisplay
            before={before}
            pivot={pivot}
            after={after}
            fontSize={fontSize}
          />
        </div>

        {!fullscreen && (
          <div className="w-full max-w-3xl mt-12 px-2">
            <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-xs text-slate-400 mt-2 tabular-nums">
              <span>
                {Math.min(index + 1, words.length)} / {words.length} words
              </span>
              <span className="text-slate-300">
                <span className="text-emerald-400">{formatDuration(remainingMs)}</span>
                <span className="text-slate-500"> left · </span>
                <span>{formatDuration(totalMs)}</span>
                <span className="text-slate-500"> total</span>
              </span>
              <span>{Math.round(progress)}%</span>
            </div>
          </div>
        )}
      </main>

      {!fullscreen && (
        <footer className="px-4 sm:px-8 py-5 border-t border-white/5 bg-black/30 backdrop-blur">
          <div className="max-w-5xl mx-auto flex flex-col gap-4">
            <div className="flex items-center justify-center gap-3">
              <ControlButton title="Restart" onClick={restart}>
                <IconRestart />
              </ControlButton>
              <ControlButton title="Back 10 words (←)" onClick={() => skip(-10)}>
                <IconBack />
              </ControlButton>
              <button
                onClick={togglePlay}
                title="Play / Pause (Space)"
                className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition flex items-center justify-center text-black shadow-lg shadow-emerald-500/20"
              >
                {playing ? <IconPause /> : <IconPlay />}
              </button>
              <ControlButton title="Forward 10 words (→)" onClick={() => skip(10)}>
                <IconForward />
              </ControlButton>
              <ControlButton title="Toggle fullscreen (F)" onClick={toggleFullscreen}>
                {fullscreen ? <IconMinimize /> : <IconMaximize />}
              </ControlButton>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <SliderRow
                  label="Speed"
                  value={wpm}
                  suffix="WPM"
                  min={100}
                  max={1000}
                  step={10}
                  onChange={setWpm}
                />
                <div className="mt-1.5 ml-[5.5rem] text-[11px] text-slate-400 tabular-nums">
                  Estimated read time:{" "}
                  <span className="text-emerald-400 font-medium">
                    {formatDuration(totalMs)}
                  </span>
                  <span className="text-slate-500">
                    {" "}
                    · {formatDuration(remainingMs)} remaining
                  </span>
                </div>
              </div>
              <SliderRow
                label="Text size"
                value={fontSize}
                suffix="px"
                min={28}
                max={220}
                step={2}
                onChange={setFontSize}
              />
            </div>

            <div className="text-[11px] text-slate-500 text-center">
              Space: play / pause · ← / → : skip 10 · + / − : speed · F: fullscreen · Double tap/click: play / pause
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

/* ---------- Subcomponents ---------- */

function WordDisplay({
  before,
  pivot,
  after,
  fontSize,
}: {
  before: string;
  pivot: string;
  after: string;
  fontSize: number;
}) {
  // Use a monospace-like layout by aligning the pivot to center via grid
  return (
    <div
      className="font-bold tracking-tight w-full text-center leading-none"
      style={{
        fontSize: `${fontSize}px`,
        fontFamily:
          'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
      }}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center w-full">
        <span className="text-right text-slate-100 whitespace-pre pr-0">
          {before}
        </span>
        <span className="text-emerald-400 whitespace-pre">{pivot}</span>
        <span className="text-left text-slate-100 whitespace-pre pl-0">
          {after}
        </span>
      </div>
    </div>
  );
}

function FullTextDisplay({
  words,
  currentIndex,
}: {
  words: string[];
  currentIndex: number;
}) {
  return (
    <div className="w-full">
      {words.map((word, idx) => (
        <span
          key={idx}
          className={`${
            idx === currentIndex
              ? "text-emerald-400 font-semibold bg-emerald-500/10 px-1 py-0.5 rounded"
              : idx < currentIndex
              ? "text-slate-500"
              : "text-slate-300"
          } transition-all`}
        >
          {word}{" "}
        </span>
      ))}
    </div>
  );
}

function ControlButton({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="w-11 h-11 rounded-full bg-white/5 hover:bg-white/10 active:scale-95 transition flex items-center justify-center text-slate-200"
    >
      {children}
    </button>
  );
}

function SliderRow({
  label,
  value,
  suffix,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  suffix: string;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs uppercase tracking-wider text-slate-400 w-20 shrink-0">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-emerald-500"
      />
      <span className="text-sm tabular-nums text-slate-200 w-20 text-right">
        {value} {suffix}
      </span>
    </div>
  );
}

/* ---------- Input view ---------- */

function InputView({
  pasted,
  setPasted,
  onStart,
  onDrop,
  dragOver,
  setDragOver,
  onPickFile,
  fileInputRef,
  onFileInput,
  parsing,
  error,
}: {
  pasted: string;
  setPasted: (s: string) => void;
  onStart: () => void;
  onDrop: (e: DragEvent<HTMLDivElement>) => void;
  dragOver: boolean;
  setDragOver: (b: boolean) => void;
  onPickFile: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileInput: (e: ChangeEvent<HTMLInputElement>) => void;
  parsing: boolean;
  error: string | null;
}) {
  return (
    <div className="min-h-screen w-full flex flex-col">
      <header className="flex items-center justify-between px-6 sm:px-10 py-5">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="font-semibold tracking-tight text-xl">SpeedRead</span>
        </div>
        <a
          href="https://en.wikipedia.org/wiki/Rapid_serial_visual_presentation"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-slate-400 hover:text-white transition"
        >
          What is RSVP?
        </a>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-3xl">
          <h1 className="text-center text-4xl sm:text-5xl font-bold tracking-tight">
            Read <span className="text-emerald-400">faster</span>.
          </h1>
          <p className="text-center mt-3 text-slate-400">
            Upload a PDF, DOCX, or paste text. SpeedRead shows one word at a
            time so your eyes barely have to move.
          </p>

          {/* Drop zone */}
          <div
            onDrop={onDrop}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            className={`mt-10 rounded-2xl border-2 border-dashed transition p-8 sm:p-10 text-center ${
              dragOver
                ? "border-emerald-400 bg-emerald-500/5"
                : "border-white/10 bg-white/[0.02] hover:border-white/20"
            }`}
          >
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4">
              <IconUpload />
            </div>
            <p className="text-slate-200 font-medium">
              Drag &amp; drop a file here
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Supports PDF, DOCX, DOC, and TXT
            </p>
            <button
              onClick={onPickFile}
              disabled={parsing}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-medium text-sm transition"
            >
              {parsing ? "Parsing…" : "Choose file"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.doc,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={onFileInput}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-3 my-8">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs uppercase tracking-wider text-slate-500">
              or paste text
            </span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="Paste your text here…"
            className="w-full h-44 rounded-xl bg-white/[0.03] border border-white/10 focus:border-emerald-500/60 focus:outline-none p-4 text-slate-100 placeholder:text-slate-500 resize-y"
          />

          {error && (
            <div className="mt-4 text-sm text-red-400 text-center">{error}</div>
          )}

          <div className="mt-6 flex justify-center">
            <button
              onClick={onStart}
              disabled={parsing}
              className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold transition"
            >
              Start reading →
            </button>
          </div>
        </div>
      </main>

      <footer className="text-center text-xs text-slate-600 py-6">
        Built for distraction-free speed reading.
      </footer>
    </div>
  );
}

/* ---------- Icons ---------- */

function LogoMark() {
  return (
    <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-black font-black text-sm shadow-md shadow-emerald-500/30">
      SR
    </div>
  );
}

function IconPlay() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
function IconPause() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
    </svg>
  );
}
function IconBack() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M11 6 4 12l7 6V6zm9 0-7 6 7 6V6z" />
    </svg>
  );
}
function IconForward() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13 6v12l7-6-7-6zM4 6v12l7-6L4 6z" />
    </svg>
  );
}
function IconRestart() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
function IconMaximize() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}
function IconMinimize() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
    </svg>
  );
}
function IconUpload() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
    </svg>
  );
}
