/**
 * DayStarius spoken blessing: the recording library.
 *
 * Every blessing is assembled from these pre-recorded pieces, so each piece is
 * voiced once (female and male) and shared by every user: no per-user cost.
 * Order:  greeting → [milestone line, on milestone days] → verse → prayer → closing
 *
 * No names are spoken. The exact day count always appears on screen; it is
 * spoken only on milestone days.
 *
 * STATUS: DRAFT, awaiting review by the owner and pastor. Edit freely: change
 * the wording, delete lines, or add new ones (keep each id unique and never
 * reuse an id for different words, because the id names the recording).
 * Pastor contributions go in the PASTOR_* lists at the end.
 */

export interface Line { id: string; text: string }

/** Opens every blessing. Chosen by the day, so it changes daily. */
export const GREETINGS: Line[] = [
  { id: "g01", text: "Good morning, beloved. Welcome to a brand new day." },
  { id: "g02", text: "Peace be with you, beloved. Here is today, fresh from the hand of God." },
  { id: "g03", text: "Welcome, beloved. This day has never been lived before." },
  { id: "g04", text: "Grace to you, beloved. Another light has risen in your sky." },
  { id: "g05", text: "Good day, beloved. Take a breath. You are held, and you are here." },
  { id: "g06", text: "Welcome back, beloved. The mercies of the Lord are new this morning." },
  { id: "g07", text: "Be still for a moment, beloved. Today is a gift." },
  { id: "g08", text: "Hello, beloved. One more day of your story has begun." },
  { id: "g09", text: "Rise and shine, beloved. Your light has come." },
  { id: "g10", text: "Peace to you, beloved. Let us begin this day with God." },
];

/** Spoken after the greeting on ordinary days (instead of a number). */
export const DAY_LINES: Line[] = [
  { id: "d01", text: "Every one of your days has been numbered, known, and loved." },
  { id: "d02", text: "None of your days has been wasted, and none of them is lost." },
  { id: "d03", text: "Thousands of days lie behind you, and each one was held by grace." },
  { id: "d04", text: "You did not arrive here alone. Every step was seen." },
  { id: "d05", text: "Today is one more star in the sky of your life." },
  { id: "d06", text: "The God who began a good work in you is still at work today." },
];

/**
 * Milestone days. {words} is filled in by the recording script for each
 * milestone (e.g. "twenty thousand"), producing one recording per milestone.
 */
export const MILESTONE_LINES = {
  round: { id: "m-round", text: "Today is a special day. You have reached {words} days of life." },
  pattern: { id: "m-pattern", text: "Today is a rare and beautiful day: day {words} of your life." },
  time: { id: "m-time", text: "Today you reach {title}. Every moment of it, held by grace." },
};

/** Read before the verse: "A word for today, from Psalm 90, verse 12." */
export const VERSE_INTRO: Line = { id: "v-intro", text: "Here is a word for you today." };

/** Closes the blessing after the verse. Rotates so it rarely repeats. */
export const PRAYERS: Line[] = [
  { id: "p01", text: "May you walk gently through this day, with a grateful heart and open hands." },
  { id: "p02", text: "May the Lord go before you, walk beside you, and keep you in perfect peace." },
  { id: "p03", text: "May you notice the light today, and may you become light for someone else." },
  { id: "p04", text: "Whatever this day holds, may you know you are never alone in it." },
  { id: "p05", text: "May your words be kind, your work be blessed, and your rest be sweet." },
  { id: "p06", text: "May the joy of the Lord be your strength today." },
  { id: "p07", text: "May you have wisdom for every choice, and courage for every step." },
  { id: "p08", text: "May God's grace be sufficient for every need you meet today." },
  { id: "p09", text: "May you love well today, and may you know how deeply you are loved." },
  { id: "p10", text: "May your heart be at rest, knowing your times are in His hands." },
  { id: "p11", text: "May you find a quiet moment today to give thanks." },
  { id: "p12", text: "May the Lord bless the work of your hands and the people you meet." },
  { id: "p13", text: "May every worry you carry today be lighter for having been prayed over." },
  { id: "p14", text: "May you see God's faithfulness in small things today." },
  { id: "p15", text: "May you be patient with others, and gentle with yourself." },
  { id: "p16", text: "May the peace that passes understanding guard your heart and mind." },
  { id: "p17", text: "May you use this day well, for it will never come again." },
  { id: "p18", text: "May you be a blessing to your family, your friends, and the stranger at your door." },
  { id: "p19", text: "May you walk in faith today, not in fear." },
  { id: "p20", text: "May this day add a bright star to your story." },
  { id: "p21", text: "May you hear God's voice clearly, and follow it gladly." },
  { id: "p22", text: "May you forgive quickly, and be quickly forgiven." },
  { id: "p23", text: "May you have enough today: enough strength, enough peace, enough joy." },
  { id: "p24", text: "May the Lord renew your strength, so you run and are not weary." },
  { id: "p25", text: "May hope rise in you, whatever this day brings." },
  { id: "p26", text: "May you rest in the knowledge that you are fearfully and wonderfully made." },
  { id: "p27", text: "May His goodness and mercy follow you all the days of your life." },
  { id: "p28", text: "May your home be filled with peace, and your table with thanksgiving." },
  { id: "p29", text: "May you take each step today in the light of His love." },
  { id: "p30", text: "May you number your days, and gain a heart of wisdom." },
];

/** Extra prayer spoken only on milestone days, before the closing. */
export const MILESTONE_PRAYERS: Line[] = [
  { id: "mp01", text: "Thank God for every day that brought you here, and for every day still to come." },
  { id: "mp02", text: "Look back with gratitude, look up with faith, and look ahead with hope." },
  { id: "mp03", text: "What a gift it is to have come this far. Celebrate it, beloved." },
];

/** Always last: the app's anchor verse. */
export const CLOSINGS: Line[] = [
  { id: "c01", text: "Go in peace, until the day dawn, and the day star arise in your heart. Amen." },
  { id: "c02", text: "Grace and peace be with you, until the day dawn, and the day star arise in your heart. Amen." },
];

// --- Pastor's contributions ----------------------------------------------------
// Add new lines here (or replace any above). They join the rotation automatically.
export const PASTOR_GREETINGS: Line[] = [];
export const PASTOR_PRAYERS: Line[] = [];
export const PASTOR_CLOSINGS: Line[] = [];
