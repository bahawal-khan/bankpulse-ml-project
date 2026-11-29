"use client";
import { useEffect, useState } from "react";

/** Types phrases one after another. With loop=false it types the first phrase once and stops. */
export default function Typewriter({
  phrases, loop = true, speed = 55, pause = 1700, className = "", cursor = true,
}: { phrases: string[]; loop?: boolean; speed?: number; pause?: number; className?: string; cursor?: boolean }) {
  const [text, setText] = useState("");
  const [i, setI] = useState(0);
  const [del, setDel] = useState(false);
  const key = phrases.join("|");

  useEffect(() => { setText(""); setI(0); setDel(false); }, [key]);

  useEffect(() => {
    const full = phrases[i % phrases.length] ?? "";
    let t: ReturnType<typeof setTimeout>;
    if (!del && text === full) {
      if (!loop) return;
      t = setTimeout(() => setDel(true), pause);
    } else if (del && text === "") {
      t = setTimeout(() => { setDel(false); setI((n) => n + 1); }, 250);
    } else {
      t = setTimeout(() => setText(del ? full.slice(0, text.length - 1) : full.slice(0, text.length + 1)), del ? speed / 2 : speed);
    }
    return () => clearTimeout(t);
  }, [text, del, i, phrases, loop, speed, pause]);

  return (
    <span className={className} aria-label={phrases[0]}>
      {text}{cursor && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-blink bg-brand align-middle" />}
    </span>
  );
}
