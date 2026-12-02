"use client";

import { fx } from "@/lib/feedback";
import { haptic } from "@/lib/haptics";
import { useRef, useState, type FormEvent } from "react";
import { profile } from "@/data/portfolio";
import { unlock } from "@/lib/game";
import { play } from "@/lib/sound";
import { CssBlock } from "../ui/CssBlock";
import { Habitat } from "../three/Habitat";
import { Wire } from "../ui/Redstone";
import { Section } from "../ui/Section";

/** ink on paper: a ruled line under each field */
const field =
  "quill w-full bg-transparent px-1 py-2 font-display text-[16px] text-[#2d241a] placeholder:text-[#8a7a5e] shadow-[inset_0_-2px_0_#b8a67e] outline-none transition-[box-shadow,background-color] focus:bg-[#2d241a]/[0.05] focus:shadow-[inset_0_-3px_0_#2d241a]";

/** A pixel bell. It swings when the signal reaches it. */
function Bell({ ringing }: { ringing: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-12 ${ringing ? "bell-ring" : ""}`} shapeRendering="crispEdges" aria-hidden>
      <rect x="7" y="1" width="2" height="2" fill="#4a3a1a" />
      <rect x="5" y="3" width="6" height="2" fill="#d9b44a" />
      <rect x="4" y="5" width="8" height="5" fill="#e8c65a" />
      <rect x="4" y="5" width="2" height="5" fill="#f5dc8a" />
      <rect x="3" y="10" width="10" height="2" fill="#b8902e" />
      <rect x="7" y="12" width="2" height="2" fill="#6a4a1a" />
    </svg>
  );
}

/**
 * The post room: a book & quill. Write on its two pages, sign it, and a redstone signal
 * carries it to the bell. Sending opens the visitor's email app with the message filled in.
 */
export function Contact() {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!name || !email || !message) {
      fx("error", "warning");
      setError("Fill in your name, email and message, then sign again.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      fx("error", "warning");
      setError("That email address looks incomplete. Check it and sign again.");
      return;
    }
    setError(null);
    setSent(true);
    fx("page", "tap");
    play("bell", { delay: 0.45 });
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // the signal runs down the wire, the bell rings, then the email app opens
    setTimeout(() => {
      haptic("success");
      unlock("contact", { title: "Message in a bottle", body: "Your email app is opening", icon: "redstone_ore", kind: "goal" });
      const subject = encodeURIComponent(`Hello from ${name}`);
      const body = encodeURIComponent(`${message}\n\n${name} (${email})`);
      window.location.href = `mailto:${profile.email}?subject=${subject}&body=${body}`;
    }, reduced ? 0 : 700);
  };

  const again = () => {
    fx("page", "tap");
    form.current?.reset();
    setSent(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      fx("pop", "tap");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Section
      id="contact"
      layer="obsidian"
      depth={-56}
      title="Contact"
      lead="A side project, open source, a hackathon team or a wild ML idea? Write it in the book and sign it. I reply to every message."
      habitat={
        <>
          <p className="content-scale mx-auto mb-2 max-w-[1240px] px-5 text-[14px] text-[#8fd8d4] sm:px-8">
            Shh. This room sits in the deep dark: every click and keystroke here is a vibration, and something below is listening.
          </p>
          <Habitat
            mobs={[]}
            warden
            headroom={2.2}
            ground={{ top: "sculk", side: "sculk" }}
            label="The deep dark: sculk sensors light up at every vibration, and the warden rises if the room gets too loud"
            className="h-56 sm:h-72"
          />
        </>
      }
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:gap-12">
        <div data-place>
          {/* the book & quill */}
          <form ref={form} onSubmit={submit} noValidate className="bg-[#5a361a] p-2 shadow-[0_0_0_3px_#000,0_22px_44px_-16px_rgb(0_0_0/.8)]" aria-label="Write a message">
            <fieldset disabled={sent} className={`grid transition-opacity duration-300 sm:grid-cols-2 ${sent ? "opacity-60" : ""}`}>
              <div className="space-y-5 bg-[#efe4c8] p-5 sm:p-7">
                <p className="font-display text-[18px] text-[#2d241a]">Dear Samrat,</p>
                <label className="block">
                  <span className="block text-[14px] font-medium text-[#5a4a36]">Your name</span>
                  <input name="name" autoComplete="name" className={field} placeholder="Alex" />
                </label>
                <label className="block">
                  <span className="block text-[14px] font-medium text-[#5a4a36]">Your email, so I can reply</span>
                  <input name="email" type="email" autoComplete="email" className={field} placeholder="alex@studio.com" />
                </label>
              </div>
              <div className="flex flex-col border-t-2 border-[#d8c9a6] bg-[#f3ead3] p-5 sm:border-t-0 sm:border-l-2 sm:p-7">
                <label className="block flex-1">
                  <span className="block text-[14px] font-medium text-[#5a4a36]">Message</span>
                  <textarea
                    name="message"
                    rows={6}
                    className="quill mt-1 w-full resize-y bg-transparent px-1 font-display text-[16px] leading-[28px] text-[#2d241a] outline-none placeholder:text-[#8a7a5e] focus:bg-[#2d241a]/[0.05]"
                    style={{ backgroundImage: "repeating-linear-gradient(transparent 0 26px, #cdbb92 26px 28px)", backgroundAttachment: "local" }}
                    placeholder="Tell me about your project, timeline and budget."
                  />
                </label>
              </div>
            </fieldset>
            {error && (
              <p role="alert" className="mt-2 bg-[#3a0d0d] px-3 py-2 text-[14px] text-[#ffb4a8]">
                {error}
              </p>
            )}
          </form>

          {/* the signal: book, wire, bell */}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            {sent ? (
              <button type="button" onClick={again} className="mc-btn">
                Write another
              </button>
            ) : (
              <button type="button" onClick={() => form.current?.requestSubmit()} className="mc-btn mc-btn-grass">
                Sign and send
              </button>
            )}
            <Wire on={sent} length={72} />
            <Bell ringing={sent} />
            <p className="min-w-[16ch] flex-1 text-[14px] text-[#d7d3cc]" aria-live="polite">
              {sent ? `Signed. Your email app should open with the message ready; if it doesn't, write to ${profile.email}.` : "Signing opens your email app with the message filled in."}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div data-place className="bg-[#18181d] p-6 shadow-[0_0_0_3px_#000]">
            <p className="text-[14px] text-[#bdb8b0]">Email me directly</p>
            <p className="mt-1 font-display text-[clamp(1.2rem,2.6vw,1.6rem)] break-all text-white">{profile.email}</p>
            <button type="button" onClick={copy} className="mc-btn mt-4 !min-h-10 !text-[14px]" aria-live="polite">
              {copied ? "Copied" : "Copy email"}
            </button>
          </div>
          <div data-place>
            <p className="mb-3 text-[14px] text-[#bdb8b0]">Find me elsewhere</p>
            <ul className="grid grid-cols-2 gap-3">
              {profile.socials.map((s, i) => (
                <li key={s.label}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    onMouseEnter={() => play("hover")}
                    className="group flex items-center gap-3 bg-[#18181d] px-4 py-3 shadow-[0_0_0_3px_#000] transition-colors hover:bg-[#24242b]"
                  >
                    <span className="transition-transform group-hover:-translate-y-0.5">
                      <CssBlock block={(["coal_ore", "lapis_ore", "redstone_ore", "iron_ore"] as const)[i % 4]} size={26} />
                    </span>
                    <span className="font-display text-[15px] text-white">{s.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <p data-place className="text-[14px] text-[#bdb8b0]">
            Based in {profile.location}, on India time (UTC+5:30).
          </p>
        </div>
      </div>
    </Section>
  );
}
