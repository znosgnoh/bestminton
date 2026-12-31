"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sparkles, Trophy, TreePine, WandSparkles } from "lucide-react";
import { useI18n } from "@/contexts/LocaleContext";
import {
  applySkin,
  persistSkinPreference,
  readSkinPreference,
  resolveSkin,
  SKIN_OPTIONS,
  type SkinPreference,
} from "@/lib/theme";

const ICONS: Record<SkinPreference, typeof Trophy> = {
  auto: WandSparkles,
  arena: Trophy,
  christmas: TreePine,
  newyear: Sparkles,
};

export default function ThemePicker() {
  const { t } = useI18n();
  const [preference, setPreference] = useState<SkinPreference>("auto");
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stored = readSkinPreference();
    applySkin(resolveSkin(stored));
    persistSkinPreference(stored);
    setPreference(stored);
    setMounted(true);
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function pick(next: SkinPreference) {
    setPreference(next);
    applySkin(resolveSkin(next));
    persistSkinPreference(next);
    setOpen(false);
  }

  if (!mounted) return <div className="h-9 w-9" aria-hidden />;

  const CurrentIcon = ICONS[preference];
  const labels: Record<SkinPreference, string> = {
    auto: t("theme.auto"),
    arena: t("theme.arena"),
    christmas: t("theme.christmas"),
    newyear: t("theme.newyear"),
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("theme.label")}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="tet-btn-icon flex h-9 w-9 items-center justify-center hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:focus-visible:outline-amber-500"
      >
        <CurrentIcon size={18} aria-hidden />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-[45] bg-black/25 dark:bg-black/45"
            aria-hidden
            onClick={() => setOpen(false)}
          />
          <ul
            role="listbox"
            aria-label={t("theme.label")}
            className="absolute right-0 top-full z-[50] mt-1 min-w-[11rem] overflow-hidden rounded-xl border border-amber-200/60 bg-white py-1 shadow-xl ring-1 ring-amber-200/55 dark:border-gray-700 dark:bg-gray-900 dark:ring-amber-900/35"
          >
            {SKIN_OPTIONS.map((option) => {
              const Icon = ICONS[option];
              const selected = option === preference;
              return (
                <li key={option} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => pick(option)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors duration-200 ${
                      selected
                        ? "bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "text-gray-700 hover:bg-amber-50 dark:text-gray-300 dark:hover:bg-gray-800"
                    }`}
                  >
                    <Icon size={16} aria-hidden />
                    <span>{labels[option]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
