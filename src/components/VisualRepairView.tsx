import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Camera,
  CameraOff,
  CheckCircle2,
  ListPlus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { DiagnosticReport, TaskPriority } from '../types/kestrel.ts';

interface VisualRepairViewProps {
  diagnostics: DiagnosticReport[];
  onDiagnoseSuccess: (report: DiagnosticReport) => void;
  onToggleStep: (reportId: string, stepNumber: number) => Promise<void>;
  onDeleteDiagnostic: (id: string) => Promise<void>;
  onAddFixTasks: (report: DiagnosticReport) => Promise<void>;
  onScheduleRepair: (report: DiagnosticReport) => Promise<void>;
  autoStartSignal: number;
}

export function VisualRepairView({
  diagnostics,
  onDiagnoseSuccess,
  onToggleStep,
  onDeleteDiagnostic,
  onAddFixTasks,
  onScheduleRepair,
  autoStartSignal,
}: VisualRepairViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [contextPrompt, setContextPrompt] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [autoInspect, setAutoInspect] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(diagnostics[0]?.id ?? null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const activeReport =
    diagnostics.find((d) => d.id === selectedId) || diagnostics[0] || null;

  const stopCamera = () => {
    setAutoInspect(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser context. You can upload a photo directly below.'
      );
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Could not access camera (${err.message}). Allow camera permissions or upload a photo.`
          : 'Could not access camera. Allow permissions or upload a photo.'
      );
      setCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (autoStartSignal > 0 && !cameraActive) {
      startCamera(facingMode);
    }
  }, [autoStartSignal]);

  const sendImageForDiagnosis = async (imageDataUrl: string) => {
    if (analyzing) return;
    setAnalyzing(true);
    setCameraError(null);
    try {
      const res = await fetch('/api/assistant/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          prompt: contextPrompt.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Visual diagnosis failed');
      }
      onDiagnoseSuccess(data.report);
      setSelectedId(data.report.id);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Visual diagnosis failed');
      setAutoInspect(false);
    } finally {
      setAnalyzing(false);
    }
  };

  const captureAndDiagnose = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const maxW = 1024;
    const scale = width > maxW ? maxW / width : 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    await sendImageForDiagnosis(dataUrl);
  };

  useEffect(() => {
    if (!autoInspect || !cameraActive) return;
    const timer = setInterval(() => {
      if (!analyzing) {
        captureAndDiagnose();
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [autoInspect, cameraActive, analyzing, contextPrompt]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        sendImageForDiagnosis(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSpeakSteps = (report: DiagnosticReport) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const stepsText = report.fixSteps
      .map((s) => `Step ${s.stepNumber}: ${s.title}. ${s.instruction}`)
      .join(' ');
    const text = `Detected ${report.objectIdentified}. Issue: ${report.issueDetected}. ${
      report.safetyWarnings.length > 0 ? `Safety note: ${report.safetyWarnings[0]}. ` : ''
    }${stepsText}`;
    const utterance = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utterance);
  };

  const handleSwitchCamera = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      await startCamera(next);
    }
  };

  const severityMeta: Record<
    TaskPriority,
    { label: string; className: string }
  > = {
    high: {
      label: 'High Severity',
      className: 'text-red-600 dark:text-red-400',
    },
    medium: {
      label: 'Moderate Issue',
      className: 'text-amber-600 dark:text-amber-400',
    },
    low: {
      label: 'Minor / Nominal',
      className: 'text-emerald-600 dark:text-emerald-400',
    },
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live Camera Feed & Controls */}
          <div className="lg:col-span-6 space-y-4">
            <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  {cameraActive && (
                    <span
                      className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-medium">
                    {cameraActive ? 'Live Camera Feed' : 'Camera Standby'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {cameraActive && (
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Flip</span>
                    </button>
                  )}
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-400 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                    >
                      <CameraOff className="h-3 w-3" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                    >
                      <Camera className="h-3 w-3" />
                      <span>Start Camera</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative aspect-video w-full bg-slate-950 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <Camera className="mx-auto h-8 w-8 text-slate-500" />
                    <div className="text-sm font-medium text-slate-200">
                      Point camera at anything that needs repair or troubleshooting
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Works with circuit boards, bike drivetrains, plumbing traps, router LEDs,
                      appliances, or workspace clutter.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => startCamera()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Enable Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload Photo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {/* Context Input & Capture Controls */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Optional Context or Symptom
                </label>
                <input
                  type="text"
                  value={contextPrompt}
                  onChange={(e) => setContextPrompt(e.target.value)}
                  placeholder="e.g. Rear derailleur clicks in 4th gear, or router shows amber LED"
                  className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!cameraActive || analyzing}
                    onClick={captureAndDiagnose}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{analyzing ? 'Inspecting Frame...' : 'Capture & Diagnose'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Image</span>
                  </button>
                </div>

                {cameraActive && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoInspect}
                      onChange={(e) => setAutoInspect(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 cursor-pointer"
                    />
                    <span>Auto-scan every 8s</span>
                  </label>
                )}
              </div>

              {cameraError && (
                <div className="rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {cameraError}
                </div>
              )}
            </div>
          </div>

          {/* Right: Structured Diagnostic Report */}
          <div className="lg:col-span-6 space-y-4">
            {!activeReport ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center space-y-2">
                <Wrench className="mx-auto h-7 w-7 text-slate-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  No Inspection Captured Yet
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Start your camera and click Capture &amp; Diagnose—or upload a photo—to identify
                  faults, safety precautions, required tools, and step-by-step repair actions.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-200 dark:divide-slate-800">
                {/* Report Header */}
                <div className="p-5 flex items-start gap-4">
                  <img
                    src={activeReport.imageDataUrl}
                    alt={activeReport.objectIdentified}
                    referrerPolicy="no-referrer"
                    className="h-20 w-28 rounded-md object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          severityMeta[activeReport.severity].className
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>{severityMeta[activeReport.severity].label}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {new Date(activeReport.capturedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      {activeReport.objectIdentified}
                    </h2>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {activeReport.issueDetected}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {activeReport.confidenceSummary}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="px-5 py-3 flex flex-wrap items-center gap-2 bg-slate-50/70 dark:bg-[#0F141F]">
                  <button
                    type="button"
                    onClick={async () => {
                      await onAddFixTasks(activeReport);
                      setActionFeedback('Repair task added to Tasks.');
                      setTimeout(() => setActionFeedback(null), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    <span>Add Fix to Tasks</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onScheduleRepair(activeReport);
                      setActionFeedback('Repair time block added to Schedule.');
                      setTimeout(() => setActionFeedback(null), 3000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Schedule Repair</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeakSteps(activeReport)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Read Aloud</span>
                  </button>
                  {actionFeedback && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {actionFeedback}
                    </span>
                  )}
                </div>

                {/* Safety Warnings */}
                {activeReport.safetyWarnings.length > 0 && (
                  <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>Safety Precautions</span>
                    </div>
                    <ul className="space-y-1 pl-5 list-disc text-xs text-amber-900 dark:text-amber-200">
                      {activeReport.safetyWarnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Tools & Parts */}
                {activeReport.toolsAndParts.length > 0 && (
                  <div className="p-4 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Tools &amp; Parts Required
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activeReport.toolsAndParts.join(' · ')}
                    </div>
                  </div>
                )}

                {/* Step-by-Step Repair Checklist */}
                <div className="p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Repair Checklist ({activeReport.fixSteps.filter((s) => s.completed).length}/
                    {activeReport.fixSteps.length})
                  </div>
                  <div className="space-y-2.5">
                    {activeReport.fixSteps.map((step) => (
                      <label
                        key={step.stepNumber}
                        className="flex items-start gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(step.completed)}
                          onChange={() => onToggleStep(activeReport.id, step.stepNumber)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-sm font-medium ${
                                step.completed
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {step.stepNumber}. {step.title}
                            </span>
                            <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                              ~{step.estimatedMinutes}m
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            {step.instruction}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Inspection History */}
        {diagnostics.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Inspections ({diagnostics.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {diagnostics.map((item) => {
                const isSelected = activeReport?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <img
                        src={item.imageDataUrl}
                        alt={item.objectIdentified}
                        referrerPolicy="no-referrer"
                        className="h-14 w-16 rounded object-cover border border-slate-200 dark:border-slate-800 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {item.objectIdentified}
                        </div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.issueDetected}
                        </div>
                        <div className="text-xs font-mono text-slate-400 tabular-nums">
                          {new Date(item.capturedAt).toLocaleDateString()}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDiagnostic(item.id)}
                      aria-label={`Delete inspection for ${item.objectIdentified}`}
                      className="rounded p-1 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
