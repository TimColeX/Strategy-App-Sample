import { bookName, type Translation } from "../../lib/bible";

/** Small print at the end of a chapter, like the Songs tab's: opens astarinus.com/bible at this chapter and translation. */
export function BibleSiteLink({ b, c, t, className = "" }: { b: number; c: number; t: Translation; className?: string }) {
  const href = `https://astarinus.com/bible/?ref=${encodeURIComponent(`${bookName(b)} ${c}`)}&t=${t}`;
  return (
    <p className={`text-[12.5px] text-slate-500 ${className}`}>
      Just the Bible, nothing else: <a href={href} target="_blank" rel="noopener" className="text-[#E8D5A8]">astarinus.com/bible</a>
    </p>
  );
}
