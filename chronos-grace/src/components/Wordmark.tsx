/**
 * The aSTARinUS wordmark, "a star in us": "a" and "in" step back in soft gold,
 * STAR and US shine in star-white. Used where the name stands as the logo;
 * everywhere else the name is plain text (APP_NAME).
 */
export function Wordmark({ className = "" }: { className?: string }) {
  const soft = "font-light text-[#E8C98A]";
  return (
    <span className={className} aria-label="aSTARinUS">
      <span aria-hidden="true"><span className={soft}>a</span><span className="text-star">STAR</span><span className={soft}>in</span><span className="text-star">US</span></span>
    </span>
  );
}
