"use client";

import { useEffect, useRef, useState } from "react";
import { achievements, designs, journey, photos, projects, publications, sections, type SectionId } from "@/data/portfolio";
import { earnSkull, useAltar } from "@/lib/altar";
import { fx } from "@/lib/feedback";
import { scrollToId } from "@/lib/scroll";

type Riddle = { q: string; options: string[]; answer: string; look: SectionId };

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
/** the right answer plus two others, all different, in a random order */
const choices = (answer: string, pool: string[]) => shuffle([answer, ...shuffle([...new Set(pool)].filter((x) => x !== answer)).slice(0, 2)]);
const short = (s: string, words = 7) => (s.split(" ").length > words ? `${s.split(" ").slice(0, words).join(" ")}…` : s);

/** Questions about me, built from the portfolio itself, so every answer is somewhere on this page. */
const MAKERS: (() => Riddle)[] = [
  () => {
    const p = pick(projects);
    return { q: `Which of my projects is this? “${p.blurb}”`, answer: p.title, options: choices(p.title, projects.map((x) => x.title)), look: "projects" };
  },
  () => {
    const a = pick(achievements);
    return { q: `Which achievement is this? “${a.detail}”`, answer: a.title, options: choices(a.title, achievements.map((x) => x.title)), look: "achievements" };
  },
  () => {
    const p = pick(publications);
    return { q: `Where was “${short(p.title)}” published?`, answer: p.venue, options: choices(p.venue, publications.map((x) => x.venue)), look: "publications" };
  },
  () => {
    const m = pick(journey);
    return { q: `In which year: “${m.title}”?`, answer: m.year, options: choices(m.year, journey.map((x) => x.year)), look: "journey" };
  },
  () => {
    const ph = pick(photos);
    return { q: `Where did I take the photo “${ph.title}”?`, answer: ph.place, options: choices(ph.place, photos.map((x) => x.place)), look: "hobby" };
  },
  () => {
    const quoted = designs.filter((d) => d.context.startsWith("“"));
    const d = pick(quoted);
    return { q: `Which of my letterings says ${d.context}?`, answer: d.title, options: choices(d.title, quoted.map((x) => x.title)), look: "designs" };
  },
];
/** three questions from three different parts of the site */
const newRound = () => shuffle(MAKERS).slice(0, 3).map((make) => make());

const STATUS: Record<string, string> = {
  charging: "Three skulls. The wither is forming at the altar…",
  fight: "It's awake, and it hunts your pointer (on a phone, your finger). Tap it three times to bring it down.",
  dying: "It's falling apart. Watch for what it drops.",
  star: "It dropped a nether star. Grab it before it settles.",
  gone: "You beat the wither. The altar rebuilds itself with new questions…",
};

/**
 * The altar asks three questions. Each right answer sets a wither skull on it; three wake the wither.
 * Every answer is on this site, and each question says where to look, so the puzzle is also a tour.
 */
export function AltarRiddles() {
  const { skulls, phase, round, pokes } = useAltar();
  const [riddles, setRiddles] = useState<Riddle[] | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const card = useRef<HTMLDivElement>(null);

  // a new set of questions each time the altar is (re)built; random, so only after mounting
  useEffect(() => {
    const t = setTimeout(() => {
      setRiddles(newRound());
      setWrong([]);
      setNote("");
    }, 0);
    return () => clearTimeout(t);
  }, [round]);

  // tapping the altar in the strip points here
  useEffect(() => {
    if (!pokes || !card.current) return;
    const el = card.current;
    el.classList.remove("altar-poke");
    void el.offsetWidth; // restart the nudge animation
    el.classList.add("altar-poke");
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [pokes]);

  const r = riddles?.[skulls];
  const answer = (option: string) => {
    if (!r) return;
    if (option === r.answer) {
      fx("levelup", "success");
      setWrong([]);
      setNote(skulls === 2 ? "" : "Right. A skull settles on the altar.");
      earnSkull();
    } else {
      fx("error", "warning");
      setWrong((w) => [...w, option]);
      setNote("The soul sand stays cold. Not that one.");
    }
  };
  const lookLabel = r ? sections.find((s) => s.id === r.look)?.label : "";

  return (
    <div className="content-scale relative z-[2] mx-auto mb-3 max-w-[1240px] px-5 sm:px-8">
      <div ref={card} className="grid gap-4 bg-[#15121b]/90 p-4 shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#2b2236] sm:p-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-6">
        <div>
          <p className="font-display text-[17px] leading-tight text-white">The altar asks three questions</p>
          <p className="mt-1.5 text-[14px] leading-snug text-[#b8b0c8]">Every answer is somewhere on this site. Each right one sets a wither skull on the soul sand. Three, and it wakes.</p>
          {/* not role="img": the wither finds its strip with `#bedrock [role=img]` */}
          <p data-skulls={skulls} className="sr-only">
            {skulls} of 3 skulls placed
          </p>
          <div aria-hidden className="mt-3 flex gap-2">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`size-8 shadow-[0_0_0_2px_#000] [image-rendering:pixelated] ${i < skulls ? "bg-[url(/textures/mob_wither_face.png)] bg-cover" : "bg-[#2a2433]"}`}
              />
            ))}
          </div>
        </div>

        <div aria-live="polite" className="min-w-0">
          {phase !== "build" ? (
            <p className="font-display text-[16px] leading-snug text-[#e8e2f2]">{STATUS[phase]}</p>
          ) : r ? (
            <>
              <p className="font-display text-[13px] text-[#9d8fb5]">Question {skulls + 1} of 3</p>
              <p className="mt-1 text-[16px] leading-snug text-white">{r.q}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {r.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => answer(o)}
                    disabled={wrong.includes(o)}
                    className="min-h-10 max-w-full bg-[#2a2433] px-3 py-2 text-left text-[14px] leading-snug text-[#f1ecf8] shadow-[0_0_0_2px_#000,inset_0_-3px_0_#1b1622] transition-colors hover:bg-[#3a3147] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd66b] disabled:cursor-default disabled:text-[#8d8499] disabled:line-through disabled:hover:bg-[#2a2433]"
                  >
                    {o}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                {note && <span className="text-[#d9cdea]">{note}</span>}
                <button
                  type="button"
                  onClick={() => {
                    fx("click", "tap");
                    scrollToId(r.look);
                  }}
                  className="text-[#ffd66b] underline decoration-[#ffd66b]/40 underline-offset-4 hover:decoration-[#ffd66b]"
                >
                  Not sure? Look in {lookLabel}
                </button>
              </div>
            </>
          ) : (
            <p className="text-[14px] text-[#b8b0c8]">The altar is waking up…</p>
          )}
        </div>
      </div>
    </div>
  );
}
