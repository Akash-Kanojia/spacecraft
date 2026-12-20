"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, Sparkles, UserCheck, LogIn, Hammer } from "lucide-react";
import {
  ensureAnonymousSession,
  isFirebaseClientConfigured,
  signInWithGoogleOptional,
} from "@/lib/firebase-client";

export function Navbar() {
  const [sessionLabel, setSessionLabel] = useState<string>("Guest Studio");
  const [canUpgradeGoogle, setCanUpgradeGoogle] = useState(false);

  useEffect(() => {
    let mounted = true;
    ensureAnonymousSession()
      .then((res) => {
        if (!mounted) return;
        if (res.displayName) {
          setSessionLabel(res.displayName);
        } else {
          setSessionLabel(`Guest · ${res.uid.slice(-5)}`);
          setCanUpgradeGoogle(isFirebaseClientConfigured());
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleGoogleSignIn = async () => {
    try {
      const user = await signInWithGoogleOptional();
      if (user?.displayName) {
        setSessionLabel(user.displayName);
        setCanUpgradeGoogle(false);
      }
    } catch {
      // Non-blocking optional sign-in
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E6DFD5] bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F1B18] text-[#FAF8F5] shadow-sm transition group-hover:bg-[#B4653A]">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold tracking-tight text-[#1F1B18]">
                spacecraft
              </span>
              <span className="rounded-full bg-[#B4653A]/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#B4653A]">
                Bengaluru Beta
              </span>
            </div>
            <p className="hidden text-xs text-[#5E554D] sm:block">
              Your vision. Local talent. Limitless possibilities.
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-full border border-[#E6DFD5] bg-white px-3 py-1 text-xs text-[#5E554D] md:flex">
            <Sparkles className="h-3.5 w-3.5 text-[#B4653A]" />
            <span>Gemini 4 · Nano Banana 3 · Live</span>
          </div>

          <Link
            href="/carpenter"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#B4653A]/35 bg-[#B4653A]/8 px-3 py-1 text-xs font-semibold text-[#B4653A] transition hover:bg-[#B4653A] hover:text-white"
          >
            <Hammer className="h-3.5 w-3.5" />
            <span>Carpenter Portal</span>
          </Link>

          <div className="flex items-center gap-1.5 rounded-full border border-[#E6DFD5] bg-white px-3 py-1 text-xs font-medium text-[#1F1B18]">
            <UserCheck className="h-3.5 w-3.5 text-[#4A6B5B]" />
            <span>{sessionLabel}</span>
          </div>

          {canUpgradeGoogle && (
            <button
              onClick={handleGoogleSignIn}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1F1B18]/15 bg-white px-3 py-1 text-xs font-medium text-[#1F1B18] transition hover:bg-[#F3EFE8]"
              title="Optional: Save projects to your Google account"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
