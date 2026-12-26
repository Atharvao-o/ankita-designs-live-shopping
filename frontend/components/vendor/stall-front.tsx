"use client";

import { motion, useReducedMotion } from "framer-motion";

/** A drawing of the vendor's stall. The shutter rolls up when it opens. */
export function StallFront({ name, colour, photos, open }: { name: string; colour: string; photos: string[]; open: boolean }) {
  const still = useReducedMotion();
  return (
    <div className="mx-auto w-full max-w-sm" role="img" aria-label={`${name || "Your shop"}, stall ${open ? "open" : "being set up"}`}>
      <div className="relative z-10 mx-auto w-[82%] truncate rounded-t-control px-4 py-2.5 text-center text-lg font-bold text-white transition-colors duration-300" style={{ background: colour }}>
        {name || "Your shop name"}
      </div>
      <div className="relative z-10 flex">
        {Array.from({ length: 10 }, (_, index) => (
          <span key={index} className="h-12 flex-1 rounded-b-full border border-t-0 border-black/10 transition-colors duration-300" style={{ background: index % 2 ? "#ffffff" : colour }} />
        ))}
      </div>
      <div className="relative -mt-6 mx-[5%] h-40 overflow-hidden bg-[#1f1922] pt-8">
        <div className="flex h-full items-end justify-center gap-2 px-3 pb-3">
          {photos.slice(0, 3).map((photo, index) => (
            <motion.img key={photo} src={photo} alt="" initial={still ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, delay: index * 0.08 }} className="h-24 w-[30%] rounded-md object-cover" />
          ))}
          {photos.length ? null : <p className="self-center pb-3 text-sm font-medium text-white/75">Your products go here</p>}
        </div>
        <motion.div
          initial={false}
          animate={{ y: open ? "-101%" : photos.length ? "-72%" : "-60%" }}
          transition={still ? { duration: 0 } : { duration: open ? 1.1 : 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 border-b-4 border-[#8b8592]"
          style={{ background: "repeating-linear-gradient(#cfcad4 0 11px, #aca6b3 11px 13px)" }}
        />
      </div>
      <div className="relative z-10 h-12 rounded-control transition-colors duration-300" style={{ background: colour }} />
    </div>
  );
}

const petals = Array.from({ length: 26 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  delay: (index % 9) * 0.12,
  colour: ["#ffb71b", "#c2185b", "#f08a24", "#ffffff"][index % 4],
  turn: index % 2 ? 260 : -220
}));

export function Petals() {
  if (useReducedMotion()) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {petals.map((petal, index) => (
        <motion.span
          key={index}
          initial={{ y: "-5vh", opacity: 1, rotate: 0 }}
          animate={{ y: "105vh", x: index % 2 ? 40 : -40, rotate: petal.turn, opacity: [1, 1, 0] }}
          transition={{ duration: 2.6 + (index % 5) * 0.25, delay: petal.delay, ease: "easeIn" }}
          className="absolute top-0 h-4 w-3 rounded-[80%_20%_80%_20%] border border-black/10"
          style={{ left: petal.left, background: petal.colour }}
        />
      ))}
    </div>
  );
}
