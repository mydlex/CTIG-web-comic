/**
 * Complete structural metadata for "The Legend of Maleu" (Comic1.pdf)
 *
 * Book slot layout (30 physical book sides = 16 spreads):
 *   0      : Front Cover (PDF p. 01) — single side
 *   1 | 2  : Inside Front Cover (PDF p. 02) | Chapter 1: The Beginning (PDF p. 03, printed p. 1)
 *   3 | 4  : The Realm of Maleu — Double-page Lore & Map Spread (PDF p. 04–05)
 *   5 | 6  : PDF p. 06–07 (printed p. 4–5)
 *   7 | 8  : Chapter 2: The Encounter (PDF p. 08–09, printed p. 6–7)
 *   9 | 10 : PDF p. 10–11 (printed p. 8–9)
 *  11 | 12 : PDF p. 12–13 (printed p. 10–11)
 *  13 | 14 : Chapter 3: Quest for Xiao's Ruby (PDF p. 14–15, printed p. 12–13)
 *  15 | 16 : PDF p. 16 (p. 14) | Chapter 4: Dharma's Amethyst (PDF p. 17, p. 15)
 *  17 | 18 : PDF p. 18–19 (printed p. 16–17)
 *  19 | 20 : PDF p. 20 (p. 18) | Chapter 5: Tanggungjawab's Emerald (PDF p. 21, p. 19)
 *  21 | 22 : PDF p. 22 (p. 20) | Chapter 6: Unity (PDF p. 23, p. 21)
 *  23 | 24 : PDF p. 24–25 (printed p. 22–23)
 *  25 | 26 : PDF p. 26–27 (printed p. 24–25)
 *  27 | 28 : Finale "END." (PDF p. 28, p. 26) | Inside Back Cover Colophon
 *  29      : Back Cover — single side
 */

export const CHAPTERS = [
  {
    id: 'cover',
    number: 'Cover',
    title: 'The Legend of Maleu',
    subtitle: 'Front Cover',
    pageIndex: 0,
    spreadIndex: 0,
    printedPage: 'Cover',
    color: '#f4c55b',
    thumb: './thumbs/page-01.jpg',
  },
  {
    id: 'ch1',
    number: 'Chapter 1',
    title: 'The Beginning',
    subtitle: 'A story beneath the pavilion',
    pageIndex: 2,
    spreadIndex: 1,
    printedPage: 'Page 1',
    color: '#e8873c',
    thumb: './thumbs/page-03.jpg',
  },
  {
    id: 'lore',
    number: 'World Map',
    title: 'The Realm of Maleu',
    subtitle: 'Three tribes divided by mist',
    pageIndex: 3,
    spreadIndex: 2,
    printedPage: 'Pages 2–3',
    color: '#d4a24c',
    thumb: './thumbs/page-04.jpg',
  },
  {
    id: 'ch2',
    number: 'Chapter 2',
    title: 'The Encounter',
    subtitle: 'Gasing, friendship & Guardian Ka',
    pageIndex: 7,
    spreadIndex: 4,
    printedPage: 'Page 6',
    color: '#4fa8b8',
    thumb: './thumbs/page-08.jpg',
  },
  {
    id: 'ch3',
    number: 'Chapter 3',
    title: "Quest for Xiao's Ruby",
    subtitle: 'Trial of care & filial respect',
    pageIndex: 13,
    spreadIndex: 7,
    printedPage: 'Page 12',
    color: '#e0485a',
    thumb: './thumbs/page-14.jpg',
  },
  {
    id: 'ch4',
    number: 'Chapter 4',
    title: "Dharma's Amethyst",
    subtitle: 'Trial of forgiveness & trust',
    pageIndex: 16,
    spreadIndex: 8,
    printedPage: 'Page 15',
    color: '#9b63d9',
    thumb: './thumbs/page-17.jpg',
  },
  {
    id: 'ch5',
    number: 'Chapter 5',
    title: "Tanggungjawab's Emerald",
    subtitle: 'Trial of responsibility',
    pageIndex: 20,
    spreadIndex: 10,
    printedPage: 'Page 19',
    color: '#36b37e',
    thumb: './thumbs/page-21.jpg',
  },
  {
    id: 'ch6',
    number: 'Chapter 6',
    title: 'Unity',
    subtitle: 'The three emblems & the final trial',
    pageIndex: 22,
    spreadIndex: 11,
    printedPage: 'Page 21',
    color: '#f4c55b',
    thumb: './thumbs/page-23.jpg',
  },
];

// Build the 30 physical book sides
export const BOOK_PAGES = Array.from({ length: 30 }, (_, index) => {
  if (index === 0) {
    return {
      index,
      kind: 'cover',
      pdfPage: 1,
      src: './pages/page-01.jpg',
      thumb: './thumbs/page-01.jpg',
      label: 'Front Cover',
      alt: 'The Legend of Maleu — Front Cover',
    };
  }
  if (index === 1) {
    return {
      index,
      kind: 'inside-front',
      pdfPage: 2,
      src: './pages/page-02.jpg',
      thumb: './thumbs/page-02.jpg',
      label: 'Inside Cover',
      alt: 'Inside Front Cover',
    };
  }
  if (index <= 27) {
    const pdfPage = index + 1;
    const padded = String(pdfPage).padStart(2, '0');
    const printedNumber =
      pdfPage === 3
        ? 'Page 1'
        : pdfPage === 4
          ? 'Map Left'
          : pdfPage === 5
            ? 'Map Right'
            : `Page ${pdfPage - 2}`;
    return {
      index,
      kind: pdfPage === 4 || pdfPage === 5 ? 'map-spread' : 'comic',
      pdfPage,
      src: `./pages/page-${padded}.jpg`,
      thumb: `./thumbs/page-${padded}.jpg`,
      label: printedNumber,
      alt: `The Legend of Maleu — ${printedNumber} (PDF page ${pdfPage})`,
    };
  }
  if (index === 28) {
    return {
      index,
      kind: 'inside-back',
      pdfPage: null,
      src: null,
      thumb: null,
      label: 'Colophon',
      alt: 'Inside Back Cover',
    };
  }
  return {
    index,
    kind: 'back-cover',
    pdfPage: null,
    src: null,
    thumb: null,
    label: 'Back Cover',
    alt: 'The Legend of Maleu — Back Cover',
  };
});

export const TOTAL_SPREADS = 16; // 0 (front cover), 1..14 (two-page spreads), 15 (back cover)

/**
 * Convert a PageFlip page index (0..29) to a spread index (0..15)
 */
export function pageIndexToSpread(pageIndex) {
  if (pageIndex <= 0) return 0;
  if (pageIndex >= 29) return 15;
  return Math.floor((pageIndex + 1) / 2);
}

/**
 * Convert a spread index (0..15) to the left-most page index for PageFlip
 */
export function spreadToPageIndex(spreadIndex) {
  if (spreadIndex <= 0) return 0;
  if (spreadIndex >= 15) return 29;
  return spreadIndex * 2 - 1;
}

/**
 * Find the active chapter for any given page index
 */
export function getChapterForPage(pageIndex) {
  if (pageIndex === 0) return CHAPTERS[0];
  // In a two-page spread [left, right], check the right page too so chapters starting on the right page highlight immediately
  const spread = pageIndexToSpread(pageIndex);
  if (spread === 2) {
    return CHAPTERS.find((c) => c.id === 'lore') ?? CHAPTERS[1];
  }
  const spreadRightPage = spread === 0 ? 0 : spread >= 15 ? 29 : spread * 2;

  let active = CHAPTERS[0];
  for (const ch of CHAPTERS) {
    if (ch.id === 'lore') continue;
    if (ch.pageIndex <= spreadRightPage) {
      active = ch;
    }
  }
  return active;
}

/**
 * Find the active chapter for a single-page mobile index
 */
export function getChapterForSinglePage(pageIndex) {
  if (pageIndex === 0) return CHAPTERS[0];
  if (pageIndex === 3 || pageIndex === 4) {
    return CHAPTERS.find((c) => c.id === 'lore') ?? CHAPTERS[1];
  }
  let active = CHAPTERS[0];
  for (const ch of CHAPTERS) {
    if (ch.id === 'lore') continue;
    if (ch.pageIndex <= pageIndex) {
      active = ch;
    }
  }
  return active;
}

/**
 * Friendly human-readable single-page label (for mobile reader)
 */
export function formatSinglePageLabel(pageIndex) {
  const page = BOOK_PAGES[pageIndex];
  if (!page) return '';
  if (page.kind === 'cover') return 'Front Cover';
  if (page.kind === 'back-cover') return 'Back Cover';
  if (page.kind === 'inside-back') return 'Fin · Colophon';
  if (page.pdfPage === 4) return 'Realm of Maleu · Map (Left)';
  if (page.pdfPage === 5) return 'Realm of Maleu · Map (Right)';
  if (page.pdfPage === 28) return 'Page 26 (The End)';
  return page.label;
}

/**
 * Friendly human-readable spread label
 */
export function formatSpreadLabel(pageIndex) {
  const spread = pageIndexToSpread(pageIndex);
  if (spread === 0) return 'Front Cover';
  if (spread === 15) return 'Back Cover';
  if (spread === 1) return 'Inside Cover · Page 1';
  if (spread === 2) return 'The Realm of Maleu · Map Spread';
  if (spread === 14) return 'Page 26 (The End)';

  const leftIdx = spread * 2 - 1;
  const rightIdx = spread * 2;
  const leftLabel = BOOK_PAGES[leftIdx]?.label ?? '';
  const rightLabel = BOOK_PAGES[rightIdx]?.label ?? '';
  return `${leftLabel} – ${rightLabel.replace(/^Page\s+/, '')}`;
}
