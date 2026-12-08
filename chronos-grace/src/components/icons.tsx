import type { SVGProps } from "react";

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});

export const IconCircle = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="9" cy="9" r="3" /><circle cx="16.5" cy="10.5" r="2.4" /><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /><path d="M14.5 15.3c.6-.2 1.3-.3 2-.3 2 0 3.6 1.2 4.2 3.5" /></svg>
);
export const IconSettings = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);
export const IconPlay = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" /></svg>
);
export const IconStop = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none" /></svg>
);
export const IconShare = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 15V3.5" /><path d="M7.5 8 12 3.5 16.5 8" /><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></svg>
);
export const IconClose = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconList = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const IconTrash = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);
export const IconSound = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6" /><path d="M18 6.5a7.8 7.8 0 0 1 0 11" /></svg>
);
export const IconSoundOff = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>
);
export const IconHome = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></svg>
);
export const IconBible = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 3.5h11.5a1 1 0 0 1 1 1V18H7a2 2 0 0 0-2 2V5a1.5 1.5 0 0 1 1-1.5z" /><path d="M5 20a2 2 0 0 0 2 1h11.5v-3" /><path d="M11.75 7v6M9.25 9.25h5" /></svg>
);
export const IconSongs = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9 18V5.5l11-2V16" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></svg>
);
export const IconPause = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" /></svg>
);
export const IconNext = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M5 5.5v13L14.5 12z" fill="currentColor" stroke="none" /><path d="M18 5v14" strokeWidth={2} /></svg>
);
export const IconPrev = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M19 5.5v13L9.5 12z" fill="currentColor" stroke="none" /><path d="M6 5v14" strokeWidth={2} /></svg>
);
export const IconShuffle = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M3 6h3.5c4.5 0 6 12 10.5 12H21M3 18h3.5c1.9 0 3.2-2 4.3-4.5M13.2 10.5C14.3 8 15.6 6 17.5 6H21M18 3l3 3-3 3M18 15l3 3-3 3" /></svg>
);
export const IconYou = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.9-3.6 3.7-5.5 7-5.5s6.1 1.9 7 5.5" /></svg>
);
export const IconSearch = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const IconBookmark = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" /></svg>
);
export const IconText = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M3 18 7.5 6h1L13 18M4.6 14h6.8" /><path d="M14.5 18l3-8h1l3 8M15.4 15.5h5.2" /></svg>
);
export const IconChevronLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M14.5 5.5 8 12l6.5 6.5" /></svg>
);
export const IconChevronRight = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9.5 5.5 16 12l-6.5 6.5" /></svg>
);
export const IconChevronDown = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 9.5 12 15l6-5.5" /></svg>
);
export const IconCopy = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></svg>
);
export const IconHeadphones = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3.5" y="14" width="4" height="6.5" rx="1.5" /><rect x="16.5" y="14" width="4" height="6.5" rx="1.5" /></svg>
);
/** One star, close up: the "my newest star" view. */
export const IconViewStar = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 3.5c.5 5 1.6 6.6 6.5 8.5-4.9 1.9-6 3.5-6.5 8.5-.5-5-1.6-6.6-6.5-8.5 4.9-1.9 6-3.5 6.5-8.5z" /></svg>
);
/** A whole cluster: the "whole life" view. */
export const IconViewCluster = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8.5" strokeDasharray="1.2 2.6" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="8" cy="9.5" r=".8" fill="currentColor" /><circle cx="15.5" cy="9" r=".8" fill="currentColor" /><circle cx="14.5" cy="15.5" r=".8" fill="currentColor" /><circle cx="8.8" cy="14.8" r=".8" fill="currentColor" /></svg>
);
export const IconChevronUp = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 14.5 12 9l6 5.5" /></svg>
);
export const Mark = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 32" width={28} height={28} role="img" aria-label="aSTARinUS" {...p}>
    <defs>
      <radialGradient id="ds-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#FFF3D6" stopOpacity=".9" />
        <stop offset=".35" stopColor="#F5B041" stopOpacity=".35" />
        <stop offset="1" stopColor="#F5B041" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="16" cy="16" r="14" fill="url(#ds-glow)" />
    {/* Four-point day star: long vertical rays, shorter horizontal ones. */}
    <path d="M16 2.5 C16.7 11.6 17.4 14.6 24.5 16 C17.4 17.4 16.7 20.4 16 29.5 C15.3 20.4 14.6 17.4 7.5 16 C14.6 14.6 15.3 11.6 16 2.5 Z" fill="#FFEFC9" />
    <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
  </svg>
);
/** A heart: support / give a gift. */
export const IconHeart = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.1a4.2 4.2 0 0 1 7.5 2.4c0 5.4-7.5 10-7.5 10z" />
  </svg>
);
/** A coin stamped with the aSTARinUS star (no longer used on Home). */
export const IconCoin = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="6.2" strokeOpacity="0.45" strokeWidth="1" />
    <path d="M12 8c.3 2.6.9 3.4 3.4 4-2.5.6-3.1 1.4-3.4 4-.3-2.6-.9-3.4-3.4-4 2.5-.6 3.1-1.4 3.4-4z" fill="currentColor" fillOpacity="0.9" strokeWidth="1" />
  </svg>
);
