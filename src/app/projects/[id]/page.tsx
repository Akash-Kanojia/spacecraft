"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  MessageSquare,
  Image as ImageIcon,
  FileText,
  Users,
  ArrowLeft,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { DesignChatPanel } from "@/components/DesignChatPanel";
import { PreviewStudio } from "@/components/PreviewStudio";
import { ProjectBriefView } from "@/components/ProjectBriefView";
import { MatchingView } from "@/components/MatchingView";
import type { DesignOption, MatchMode, Project } from "@/lib/types";

type Stage = "chat" | "preview" | "brief" | "match";

const STAGES: Array<{ id: Stage; label: string; icon: typeof MessageSquare }> = [
  { id: "chat", label: "Design Chat", icon: MessageSquare },
  { id: "preview", label: "Visual Preview", icon: ImageIcon },
  { id: "brief", label: "Project Brief", icon: FileText },
  { id: "match", label: "Match & Quotes", icon: Users },
];

export default function ProjectStudioPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<Project | null>(null);
  const [stage, setStage] = useState<Stage>("chat");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isChatBusy, setIsChatBusy] = useState(false);
  const [isSendingInitial, setIsSendingInitial] = useState(false);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false);
  const [isMatching, setIsMatching] = useState(false);

  const initialSentRef = useRef(false);

  const sendMessage = useCallback(
    async (
      text: string,
      source: "text" | "transcribe_live" | "voice_live" = "text",
      isInitial = false
    ) => {
      setError(null);
      setIsChatBusy(true);
      if (isInitial) setIsSendingInitial(true);
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, userMessage: text, source }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Assistant request failed");
        setProject(data.project);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Assistant error");
      } finally {
        setIsChatBusy(false);
        setIsSendingInitial(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    let active = true;
    fetch(`/api/projects/${encodeURIComponent(projectId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Project not found");
        return data.project as Project;
      })
      .then((proj) => {
        if (!active) return;
        setProject(proj);
        if (
          proj.status === "booked" ||
          proj.status === "matched" ||
          proj.status === "awaiting_carpenter"
        ) {
          setStage("match");
        } else if (proj.status === "briefed") {
          setStage("brief");
        } else if (proj.status === "previewed") {
          setStage("preview");
        }
        setLoading(false);

        if (proj.messages.length === 0 && !initialSentRef.current) {
          initialSentRef.current = true;
          sendMessage(proj.initialPrompt, "text", true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load project");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, sendMessage]);

  const handleGeneratePreview = async (opts: {
    selectedOption?: DesignOption;
    tweakInstruction?: string;
    maskImageDataUrl?: string;
    baseFromLatestPreview?: boolean;
    imageSize?: "1K" | "2K";
  }) => {
    setError(null);
    setStage("preview");
    setIsGeneratingPreview(true);
    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, ...opts }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Preview generation failed");
      setProject(data.project);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nano Banana 3 preview failed"
      );
    } finally {
      setIsGeneratingPreview(false);
    }
  };

  const handleGenerateBrief = async () => {
    setError(null);
    setIsGeneratingBrief(true);
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Brief generation failed");
      setProject(data.project);
      setStage("brief");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Brief generation failed");
    } finally {
      setIsGeneratingBrief(false);
    }
  };

  const handleRunMatch = async (mode: MatchMode) => {
    setError(null);
    setStage("match");
    setIsMatching(true);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Matching failed");
      setProject(data.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Matching failed");
    } finally {
      setIsMatching(false);
    }
  };

  const handlePitchQuote = async (
    quoteId: string,
    action: "pitch" | "confirm_counter" = "pitch"
  ) => {
    setError(null);
    try {
      const res = await fetch(
        `/api/quotes/${encodeURIComponent(quoteId)}/accept`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, action }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send pitch");
      setProject(data.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pitch request failed");
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
        {/* Back + Stepper */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6DFD5] bg-white text-[#5E554D] transition hover:text-[#1F1B18]"
              title="Back to spaces"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-semibold text-[#1F1B18]">
                {project?.title || "Loading Studio..."}
              </h1>
              {project && (
                <p className="text-xs text-[#5E554D]">
                  {project.location.area}, {project.location.city} · Status:{" "}
                  <span className="capitalize font-medium text-[#B4653A]">
                    {project.status}
                  </span>
                </p>
              )}
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E6DFD5] bg-white p-1.5 shadow-xs">
            {STAGES.map((s, idx) => {
              const Icon = s.icon;
              const isActive = stage === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStage(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-[#1F1B18] text-white"
                      : "text-[#5E554D] hover:bg-[#F3EFE8] hover:text-[#1F1B18]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>
                    {idx + 1}. {s.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Error banner */}
        {error && (
          <div className="no-print mb-5 flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading || !project ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E6DFD5] bg-white p-16 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#B4653A]" />
            <p className="mt-3 text-sm text-[#5E554D]">
              Opening your Spacecraft design studio...
            </p>
          </div>
        ) : stage === "chat" ? (
          <DesignChatPanel
            project={project}
            onProjectUpdate={setProject}
            onVisualizeOption={(option) =>
              handleGeneratePreview({ selectedOption: option })
            }
            isSendingInitial={isSendingInitial}
            onSendMessage={(text, source) => sendMessage(text, source)}
            isBusy={isChatBusy}
          />
        ) : stage === "preview" ? (
          <PreviewStudio
            project={project}
            isGenerating={isGeneratingPreview}
            isGeneratingBrief={isGeneratingBrief}
            onGeneratePreview={handleGeneratePreview}
            onApproveAndGenerateBrief={handleGenerateBrief}
          />
        ) : stage === "brief" ? (
          <ProjectBriefView
            project={project}
            isMatching={isMatching}
            onRunMatch={handleRunMatch}
            onProjectUpdate={setProject}
          />
        ) : (
          <MatchingView
            project={project}
            isMatching={isMatching}
            onRunMatch={handleRunMatch}
            onPitchQuote={handlePitchQuote}
            onProjectUpdate={setProject}
          />
        )}
      </main>
    </div>
  );
}
