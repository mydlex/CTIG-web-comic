import './styles.css';
import { PageFlip } from 'page-flip';
import {
  BOOK_PAGES,
  CHAPTERS,
  TOTAL_SPREADS,
  formatSinglePageLabel,
  formatSpreadLabel,
  getChapterForPage,
  getChapterForSinglePage,
  pageIndexToSpread,
  spreadToPageIndex,
} from './chapters.js';
import { bgmPlayer, paperSound } from './audio.js';
import { MobileSinglePageReader } from './mobileReader.js';

// Exact A4 portrait aspect ratio of Comic1.pdf (595.32 x 841.92)
const PAGE_ASPECT = 595.32 / 841.92;
const MOBILE_BREAKPOINT = 760;

// DOM references
const stageViewport = document.getElementById('stage-viewport');
const zoomLayer = document.getElementById('zoom-layer');
const bookWrapper = document.getElementById('book-wrapper');
const stackLeft = document.getElementById('stack-left');
const stackRight = document.getElementById('stack-right');
const coverHint = document.getElementById('cover-hint');
const coverHintText = coverHint.querySelector('span:last-child');
const zoomHint = document.getElementById('zoom-hint');

const btnChapters = document.getElementById('btn-chapters');
const btnHome = document.getElementById('btn-home');
const btnCloseDrawer = document.getElementById('btn-close-drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const chapterDrawer = document.getElementById('chapter-drawer');
const tabChapters = document.getElementById('tab-chapters');
const tabPages = document.getElementById('tab-pages');
const panelChapters = document.getElementById('panel-chapters');
const panelPages = document.getElementById('panel-pages');
const chapterListEl = document.getElementById('chapter-list');
const pageGridEl = document.getElementById('page-grid');

const currentChapterDot = document.getElementById('current-chapter-dot');
const currentChapterText = document.getElementById('current-chapter-text');
const pageIndicator = document.getElementById('page-indicator');
const spreadProgress = document.getElementById('spread-progress');
const pageScrubber = document.getElementById('page-scrubber');
const scrubberMarkers = document.getElementById('scrubber-markers');

const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnNextLabel = document.getElementById('btn-next-label');
const btnPrevSide = document.getElementById('btn-prev-side');
const btnNextSide = document.getElementById('btn-next-side');

const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnZoomReset = document.getElementById('btn-zoom-reset');

const btnMusic = document.getElementById('btn-music');
const iconMusicOn = document.getElementById('icon-music-on');
const iconMusicOff = document.getElementById('icon-music-off');
const bgmVolumeSlider = document.getElementById('bgm-volume');

const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const btnFullscreen = document.getElementById('btn-fullscreen');
const iconFsEnter = document.getElementById('icon-fs-enter');
const iconFsExit = document.getElementById('icon-fs-exit');

// Application State
let pageFlip = null;
let mobileReader = null;
let currentPageIndex = 0;
let isMobileMode = false;
let sfxPlayedForFlip = false;
let isDrawerOpen = false;
let zoomScale = 1;
let panX = 0;
let panY = 0;
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let panOriginX = 0;
let panOriginY = 0;
let resizeTimer = null;

/**
 * Create a single physical comic page DOM element (shared by both Desktop & Mobile modes)
 */
function createPageElement(p, includeSideGutter = true) {
  const pageEl = document.createElement('div');
  const sideClass =
    includeSideGutter && p.index > 0 && p.index < BOOK_PAGES.length - 1
      ? p.index % 2 === 1
        ? ' book-page--left'
        : ' book-page--right'
      : '';
  pageEl.className = `book-page book-page--${p.kind}${sideClass}`;
  pageEl.dataset.density = 'soft';
  pageEl.dataset.pageIndex = String(p.index);

  if (p.src) {
    const img = document.createElement('img');
    img.src = p.src;
    img.alt = p.alt;
    img.decoding = 'async';
    img.loading = p.index < 6 ? 'eager' : 'lazy';
    img.draggable = false;
    pageEl.appendChild(img);
  } else if (p.kind === 'inside-back') {
    pageEl.innerHTML = `
      <div class="colophon-card">
        <div class="colophon-emblems" aria-hidden="true">
          <span class="emblem-gem emblem-gem--ruby"></span>
          <span class="emblem-gem emblem-gem--amethyst"></span>
          <span class="emblem-gem emblem-gem--emerald"></span>
        </div>
        <p class="colophon-kicker">Fin · End of Comic</p>
        <h3 class="colophon-title">The Legend of Maleu</h3>
        <div class="colophon-divider"></div>
        <p class="colophon-quote">
          “No longer divided by borders, they grew up as neighbours, sharing their lives and adventures for many years to come.”
        </p>
        <div class="colophon-values">
          <span class="colophon-pill">Xiao · Care</span>
          <span class="colophon-pill">Dharma · Forgiveness</span>
          <span class="colophon-pill">Tanggungjawab · Responsibility</span>
        </div>
      </div>
    `;
  } else if (p.kind === 'back-cover') {
    pageEl.innerHTML = `
      <div class="back-cover-frame">
        <div class="back-cover-eyebrow">Three Tribes · One Sky</div>
        <div class="back-cover-center">
          <div class="colophon-emblems" aria-hidden="true">
            <span class="emblem-gem emblem-gem--ruby"></span>
            <span class="emblem-gem emblem-gem--amethyst"></span>
            <span class="emblem-gem emblem-gem--emerald"></span>
          </div>
          <h2 class="back-cover-title">THE LEGEND OF MALEU</h2>
          <p class="back-cover-blurb">
            Thank you for reading the tale of Ameh, Muthu, and Hong across the Realm of Maleu.
          </p>
          <div class="back-cover-actions">
            <button type="button" class="back-action-btn back-action-btn--gold" data-action="restart">
              Read Again from Cover
            </button>
            <a class="back-action-btn back-action-btn--ghost" href="./Comic1.pdf" download="The-Legend-of-Maleu.pdf">
              Download Full PDF
            </a>
          </div>
        </div>
        <div class="back-cover-eyebrow">28-Page Graphic Novel</div>
      </div>
    `;
  }

  return pageEl;
}

/**
 * Compute optimal single-page dimensions for the current viewport
 */
function computePageDimensions() {
  const rect = stageViewport.getBoundingClientRect();
  const isNarrow = window.innerWidth < MOBILE_BREAKPOINT;

  const padX = isNarrow ? 24 : 136;
  const padY = isNarrow ? 56 : 74;

  const availW = Math.max(240, rect.width - padX);
  const availH = Math.max(300, rect.height - padY);

  let pageW;
  let pageH;

  if (isNarrow) {
    // Dedicated single-page mobile fit
    pageH = availH;
    pageW = pageH * PAGE_ASPECT;
    if (pageW > availW) {
      pageW = availW;
      pageH = pageW / PAGE_ASPECT;
    }
  } else {
    // Two-page landscape spread fit (total width = 2 * pageW)
    pageH = availH;
    pageW = pageH * PAGE_ASPECT;
    if (pageW * 2 > availW) {
      pageW = availW / 2;
      pageH = pageW / PAGE_ASPECT;
    }
  }

  return {
    width: Math.floor(pageW),
    height: Math.floor(pageH),
    mobile: isNarrow,
  };
}

/**
 * Destroy whichever reader instance is currently active
 */
function destroyActiveReader() {
  if (pageFlip) {
    try {
      pageFlip.destroy();
    } catch {
      // Ignore cleanup issues on rapid resize
    }
    pageFlip = null;
  }
  if (mobileReader) {
    mobileReader.destroy();
    mobileReader = null;
  }
}

/**
 * Ensure a fresh #flipbook mount element exists inside #book-wrapper
 */
function ensureMount() {
  let mount = document.getElementById('flipbook');
  if (!mount) {
    mount = document.createElement('div');
    mount.id = 'flipbook';
    mount.className = 'flipbook';
    bookWrapper.appendChild(mount);
  }
  mount.innerHTML = '';
  mount.className = 'flipbook';
  mount.removeAttribute('style');
  return mount;
}

/**
 * Render chapter tick markers along the bottom scrubber (adapts to desktop spreads vs mobile pages)
 */
function renderScrubberMarkers() {
  scrubberMarkers.innerHTML = '';
  const maxVal = isMobileMode && mobileReader ? mobileReader.getTotalCount() - 1 : TOTAL_SPREADS - 1;
  pageScrubber.max = String(Math.max(1, maxVal));

  for (const ch of CHAPTERS) {
    if (ch.pageIndex === 0) continue;
    let pos;
    if (isMobileMode && mobileReader) {
      pos = mobileReader._bookIndexToPos(ch.pageIndex);
    } else {
      pos = ch.spreadIndex;
    }
    const dot = document.createElement('span');
    dot.className = 'scrubber-marker';
    dot.style.left = `${(pos / Math.max(1, maxVal)) * 100}%`;
    dot.style.background = ch.color;
    dot.style.color = ch.color;
    dot.title = `${ch.number}: ${ch.title}`;
    scrubberMarkers.appendChild(dot);
  }
}

/**
 * Initialize either the dedicated Single-Page Mobile Reader or the Desktop 2-Page Book
 */
function initReader(startPage = 0) {
  destroyActiveReader();

  const mount = ensureMount();
  const { width, height, mobile } = computePageDimensions();
  isMobileMode = mobile;
  bookWrapper.classList.toggle('is-portrait', mobile);

  if (mobile) {
    // Dedicated Single-Page Mobile E-Book Reader (flips from BOTH left and right sides)
    bookWrapper.classList.remove('is-cover', 'is-back-cover');
    stackLeft.style.width = '0px';
    stackRight.style.width = '0px';

    mobileReader = new MobileSinglePageReader(mount, {
      pages: BOOK_PAGES,
      buildPageElement: (p) => createPageElement(p, false),
      startBookIndex: startPage,
      width,
      height,
      onFlipSound: (isCover) => paperSound.playTurn(isCover),
      onRestart: () => jumpToPage(0),
      onPageChange: (bookIdx) => {
        currentPageIndex = bookIdx;
        syncUI(currentPageIndex);
      },
    });

    currentPageIndex = mobileReader.getCurrentBookIndex();
    renderScrubberMarkers();
    syncUI(currentPageIndex);
    return;
  }

  // Desktop 2-Page Spread Book with StPageFlip real diagonal page curl
  const pageEls = BOOK_PAGES.map((p) => {
    const el = createPageElement(p, true);
    mount.appendChild(el);
    return el;
  });

  sfxPlayedForFlip = false;

  pageFlip = new PageFlip(mount, {
    width,
    height,
    size: 'fixed',
    startPage,
    drawShadow: true,
    flippingTime: 820,
    usePortrait: false,
    startZIndex: 2,
    autoSize: true,
    maxShadowOpacity: 0.56,
    showCover: true,
    mobileScrollSupport: false,
    clickEventForward: true,
    useMouseEvents: true,
    swipeDistance: 24,
    showPageCorners: true,
    disableFlipByClick: false,
  });

  pageFlip.loadFromHTML(pageEls);

  // Soft density on Front & Back Cover so EVEN the cover curls with real paper curl
  const firstPage = pageFlip.getPage(0);
  const lastPage = pageFlip.getPage(BOOK_PAGES.length - 1);
  if (firstPage) firstPage.setDensity('soft');
  if (lastPage) lastPage.setDensity('soft');

  // Fire SFX reliably on EVERY manual click, drag-release, button, or scrubber flip
  pageFlip.on('flip', (e) => {
    const prevIndex = currentPageIndex;
    currentPageIndex = e.data;
    if (!sfxPlayedForFlip) {
      const isCoverTurn =
        prevIndex === 0 ||
        currentPageIndex === 0 ||
        prevIndex >= BOOK_PAGES.length - 1 ||
        currentPageIndex >= BOOK_PAGES.length - 1;
      paperSound.playTurn(isCoverTurn);
    }
    sfxPlayedForFlip = false;
    syncUI(currentPageIndex);
  });

  pageFlip.on('changeState', (e) => {
    const state = e.data;
    if (state === 'flipping') {
      if (!sfxPlayedForFlip) {
        paperSound.playTurn(currentPageIndex === 0 || currentPageIndex >= BOOK_PAGES.length - 1);
        sfxPlayedForFlip = true;
      }
      if (currentPageIndex === 0) {
        bookWrapper.classList.remove('is-cover');
      } else if (currentPageIndex >= BOOK_PAGES.length - 1) {
        bookWrapper.classList.remove('is-back-cover');
      }
    }
    if (state === 'user_fold' || state === 'flipping') {
      coverHint.classList.add('is-hidden');
    } else if (state === 'read') {
      sfxPlayedForFlip = false;
      syncUI(currentPageIndex);
    }
  });

  // Back cover "Read Again" button via delegation
  mount.addEventListener('click', (ev) => {
    const restartBtn = ev.target.closest('[data-action="restart"]');
    if (restartBtn) {
      ev.stopPropagation();
      jumpToPage(0);
    }
  });

  currentPageIndex = startPage;
  renderScrubberMarkers();
  syncUI(currentPageIndex);
}

/**
 * Synchronize centering, stacks, chapter badges, scrubber, and controls for active mode
 */
function syncUI(pageIndex) {
  const totalPages = BOOK_PAGES.length;
  const isFrontCover = pageIndex === 0;
  const isBackCover = pageIndex >= totalPages - 1;

  if (isMobileMode && mobileReader) {
    bookWrapper.classList.remove('is-cover', 'is-back-cover');
    stackLeft.style.width = '0px';
    stackRight.style.width = '0px';

    if (coverHintText) {
      coverHintText.textContent = 'Tap or swipe left/right to turn pages';
    }
    coverHint.classList.toggle('is-hidden', !isFrontCover);

    const activeChapter = getChapterForSinglePage(pageIndex);
    currentChapterDot.style.background = activeChapter.color;
    currentChapterDot.style.color = activeChapter.color;
    currentChapterText.textContent =
      activeChapter.id === 'cover'
        ? 'Front Cover'
        : `${activeChapter.number}: ${activeChapter.title}`;

    document.querySelectorAll('.chapter-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.chapterId === activeChapter.id);
    });

    document.querySelectorAll('.page-thumb-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.pageIndex) === pageIndex);
    });

    const pos = mobileReader.getCurrentPos();
    const total = mobileReader.getTotalCount();
    pageIndicator.textContent = formatSinglePageLabel(pageIndex);
    spreadProgress.textContent = `${pos + 1} / ${total}`;

    pageScrubber.value = String(pos);
    const pct = (pos / Math.max(1, total - 1)) * 100;
    pageScrubber.style.background = `linear-gradient(90deg, var(--gold) 0%, var(--gold) ${pct}%, rgba(246, 236, 217, 0.14) ${pct}%)`;

    btnPrev.disabled = pos <= 0;
    btnPrevSide.disabled = pos <= 0;
    btnNext.disabled = pos >= total - 1;
    btnNextSide.disabled = pos >= total - 1;
    btnNextLabel.textContent = isFrontCover ? 'Open Book' : 'Next';
    return;
  }

  // Desktop 2-page spread sync
  const spread = pageIndexToSpread(pageIndex);

  bookWrapper.classList.toggle('is-cover', isFrontCover);
  bookWrapper.classList.toggle('is-back-cover', isBackCover);

  const maxStack = 11;
  if (isFrontCover) {
    stackLeft.style.width = '0px';
    stackRight.style.width = `${maxStack}px`;
  } else if (isBackCover) {
    stackLeft.style.width = `${maxStack}px`;
    stackRight.style.width = '0px';
  } else {
    const ratio = spread / (TOTAL_SPREADS - 1);
    const leftW = Math.max(2, Math.round(ratio * maxStack));
    const rightW = Math.max(2, Math.round((1 - ratio) * maxStack));
    stackLeft.style.width = `${leftW}px`;
    stackRight.style.width = `${rightW}px`;
  }

  if (coverHintText) {
    coverHintText.textContent = 'Click or drag the corner to open the book';
  }
  coverHint.classList.toggle('is-hidden', !isFrontCover);

  const activeChapter = getChapterForPage(pageIndex);
  currentChapterDot.style.background = activeChapter.color;
  currentChapterDot.style.color = activeChapter.color;
  currentChapterText.textContent =
    activeChapter.id === 'cover'
      ? 'Front Cover'
      : `${activeChapter.number}: ${activeChapter.title}`;

  document.querySelectorAll('.chapter-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.chapterId === activeChapter.id);
  });

  const visibleLeft = isFrontCover ? 0 : isBackCover ? 29 : spread * 2 - 1;
  const visibleRight = isFrontCover ? 0 : isBackCover ? 29 : spread * 2;
  document.querySelectorAll('.page-thumb-btn').forEach((btn) => {
    const idx = Number(btn.dataset.pageIndex);
    btn.classList.toggle('is-active', idx === visibleLeft || idx === visibleRight);
  });

  pageIndicator.textContent = formatSpreadLabel(pageIndex);
  spreadProgress.textContent = isFrontCover
    ? 'Cover · 28 Pages'
    : isBackCover
      ? 'End · Back Cover'
      : `Spread ${spread} / ${TOTAL_SPREADS - 2}`;

  pageScrubber.value = String(spread);
  const pct = (spread / (TOTAL_SPREADS - 1)) * 100;
  pageScrubber.style.background = `linear-gradient(90deg, var(--gold) 0%, var(--gold) ${pct}%, rgba(246, 236, 217, 0.14) ${pct}%)`;

  btnPrev.disabled = isFrontCover;
  btnPrevSide.disabled = isFrontCover;
  btnNext.disabled = isBackCover;
  btnNextSide.disabled = isBackCover;
  btnNextLabel.textContent = isFrontCover ? 'Open Book' : 'Next';
}

/**
 * Jump smoothly to any book page index (works in both Desktop & Mobile modes)
 */
function jumpToPage(targetPageIndex) {
  resetZoom();
  const clamped = Math.max(0, Math.min(BOOK_PAGES.length - 1, targetPageIndex));

  if (isMobileMode && mobileReader) {
    mobileReader.jumpToBookIndex(clamped);
    return;
  }

  if (!pageFlip) return;
  const currentSpread = pageIndexToSpread(currentPageIndex);
  const targetSpread = pageIndexToSpread(clamped);
  if (currentSpread === targetSpread) return;

  if (currentPageIndex === 0 && clamped > 0) {
    bookWrapper.classList.remove('is-cover');
  }
  if (currentPageIndex >= BOOK_PAGES.length - 1 && clamped < BOOK_PAGES.length - 1) {
    bookWrapper.classList.remove('is-back-cover');
  }

  sfxPlayedForFlip = true;
  paperSound.playTurn(clamped === 0 || currentPageIndex === 0);
  pageFlip.flip(clamped, 'bottom');
}

function flipForward() {
  resetZoom();
  if (isMobileMode && mobileReader) {
    mobileReader.flipNext();
    return;
  }
  if (!pageFlip || currentPageIndex >= BOOK_PAGES.length - 1) return;
  if (currentPageIndex === 0) {
    bookWrapper.classList.remove('is-cover');
  }
  pageFlip.flipNext('bottom');
}

function flipBackward() {
  resetZoom();
  if (isMobileMode && mobileReader) {
    mobileReader.flipPrev();
    return;
  }
  if (!pageFlip || currentPageIndex <= 0) return;
  if (currentPageIndex >= BOOK_PAGES.length - 1) {
    bookWrapper.classList.remove('is-back-cover');
  }
  pageFlip.flipPrev('bottom');
}

/**
 * Populate Chapter Menu & All-Pages Grid
 */
function renderMenus() {
  chapterListEl.innerHTML = '';
  for (const ch of CHAPTERS) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chapter-item';
    btn.dataset.chapterId = ch.id;
    btn.style.setProperty('--ch-color', ch.color);
    btn.innerHTML = `
      <img class="chapter-item__thumb" src="${ch.thumb}" alt="${ch.title}" loading="lazy" />
      <div class="chapter-item__info">
        <div class="chapter-item__top">
          <span class="chapter-item__num">
            <span class="chapter-item__dot"></span>
            ${ch.number}
          </span>
          <span class="chapter-item__page">${ch.printedPage}</span>
        </div>
        <div class="chapter-item__title">${ch.title}</div>
        <div class="chapter-item__sub">${ch.subtitle}</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      jumpToPage(ch.pageIndex);
      closeDrawer();
    });
    li.appendChild(btn);
    chapterListEl.appendChild(li);
  }

  pageGridEl.innerHTML = '';
  for (const p of BOOK_PAGES) {
    if (!p.thumb) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-thumb-btn';
    btn.dataset.pageIndex = String(p.index);
    btn.innerHTML = `
      <img src="${p.thumb}" alt="${p.alt}" loading="lazy" />
      <span>${p.label}</span>
    `;
    btn.addEventListener('click', () => {
      jumpToPage(p.index);
      closeDrawer();
    });
    pageGridEl.appendChild(btn);
  }
}

/**
 * Drawer controls
 */
function openDrawer() {
  isDrawerOpen = true;
  chapterDrawer.classList.add('is-open');
  drawerBackdrop.classList.add('is-open');
  chapterDrawer.setAttribute('aria-hidden', 'false');
  btnChapters.setAttribute('aria-expanded', 'true');
}

function closeDrawer() {
  isDrawerOpen = false;
  chapterDrawer.classList.remove('is-open');
  drawerBackdrop.classList.remove('is-open');
  chapterDrawer.setAttribute('aria-hidden', 'true');
  btnChapters.setAttribute('aria-expanded', 'false');
}

function toggleDrawer() {
  if (isDrawerOpen) closeDrawer();
  else openDrawer();
}

/**
 * Zoom & Pan controls
 */
function applyZoomTransform() {
  zoomLayer.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoomScale})`;
  btnZoomReset.textContent = `${Math.round(zoomScale * 100)}%`;

  const isZoomed = zoomScale > 1.01;
  stageViewport.classList.toggle('is-zoomed', isZoomed);
  zoomHint.classList.toggle('hidden', !isZoomed);

  const flipMount = document.getElementById('flipbook');
  if (flipMount) {
    flipMount.style.pointerEvents = isZoomed ? 'none' : 'auto';
  }
}

function setZoom(nextScale) {
  const clamped = Math.max(1, Math.min(2.2, Math.round(nextScale * 100) / 100));
  zoomScale = clamped;
  if (zoomScale <= 1.01) {
    zoomScale = 1;
    panX = 0;
    panY = 0;
  }
  applyZoomTransform();
}

function resetZoom() {
  if (zoomScale !== 1 || panX !== 0 || panY !== 0) {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    applyZoomTransform();
  }
}

/**
 * Event Listeners
 */
function bindEvents() {
  btnPrev.addEventListener('click', flipBackward);
  btnNext.addEventListener('click', flipForward);
  btnPrevSide.addEventListener('click', flipBackward);
  btnNextSide.addEventListener('click', flipForward);
  btnHome.addEventListener('click', () => jumpToPage(0));

  // Bottom scrubber (spreads on desktop, single pages on mobile)
  pageScrubber.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (isMobileMode && mobileReader) {
      mobileReader.jumpToPos(val);
    } else {
      jumpToPage(spreadToPageIndex(val));
    }
  });

  // Chapter Drawer
  btnChapters.addEventListener('click', toggleDrawer);
  btnCloseDrawer.addEventListener('click', closeDrawer);
  drawerBackdrop.addEventListener('click', closeDrawer);

  tabChapters.addEventListener('click', () => {
    tabChapters.classList.add('is-active');
    tabChapters.setAttribute('aria-selected', 'true');
    tabPages.classList.remove('is-active');
    tabPages.setAttribute('aria-selected', 'false');
    panelChapters.classList.remove('hidden');
    panelPages.classList.add('hidden');
  });

  tabPages.addEventListener('click', () => {
    tabPages.classList.add('is-active');
    tabPages.setAttribute('aria-selected', 'true');
    tabChapters.classList.remove('is-active');
    tabChapters.setAttribute('aria-selected', 'false');
    panelPages.classList.remove('hidden');
    panelChapters.classList.add('hidden');
  });

  // Zoom controls
  btnZoomIn.addEventListener('click', () => setZoom(zoomScale + 0.25));
  btnZoomOut.addEventListener('click', () => setZoom(zoomScale - 0.25));
  btnZoomReset.addEventListener('click', resetZoom);

  stageViewport.addEventListener('dblclick', () => {
    if (zoomScale > 1.01) resetZoom();
  });

  stageViewport.addEventListener('pointerdown', (e) => {
    if (zoomScale <= 1.01) return;
    if (e.target.closest('button, a')) return;
    isPanning = true;
    stageViewport.classList.add('is-panning');
    panStartX = e.clientX;
    panStartY = e.clientY;
    panOriginX = panX;
    panOriginY = panY;
    stageViewport.setPointerCapture(e.pointerId);
  });

  stageViewport.addEventListener('pointermove', (e) => {
    if (!isPanning) return;
    panX = panOriginX + (e.clientX - panStartX);
    panY = panOriginY + (e.clientY - panStartY);
    applyZoomTransform();
  });

  const endPan = () => {
    if (!isPanning) return;
    isPanning = false;
    stageViewport.classList.remove('is-panning');
  };
  stageViewport.addEventListener('pointerup', endPan);
  stageViewport.addEventListener('pointercancel', endPan);

  stageViewport.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom(zoomScale + (e.deltaY < 0 ? 0.15 : -0.15));
      }
    },
    { passive: false }
  );

  // Background Music toggle + live Volume Slider (independent of SFX)
  const syncMusicUI = ({ enabled, volume }) => {
    const pct = Math.round((volume ?? 0) * 100);
    btnMusic.setAttribute('aria-pressed', String(enabled));
    btnMusic.classList.toggle('is-active', enabled);
    btnMusic.title = enabled ? `Mute Background Music (${pct}%) (B)` : 'Unmute Background Music (B)';
    iconMusicOn.classList.toggle('hidden', !enabled);
    iconMusicOff.classList.toggle('hidden', enabled);

    bgmVolumeSlider.value = String(pct);
    bgmVolumeSlider.style.background = `linear-gradient(90deg, var(--gold) 0%, var(--gold) ${pct}%, rgba(246, 236, 217, 0.16) ${pct}%)`;
  };

  bgmPlayer.init(syncMusicUI);

  btnMusic.addEventListener('click', () => {
    bgmPlayer.toggle();
  });

  bgmVolumeSlider.addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    bgmPlayer.setVolume(pct / 100);
  });

  // Page Flip SFX toggle (independent of Background Music)
  btnSound.addEventListener('click', () => {
    const next = !paperSound.isEnabled();
    paperSound.setEnabled(next);
    btnSound.setAttribute('aria-pressed', String(next));
    btnSound.classList.toggle('is-active', next);
    btnSound.title = next ? 'Mute Page Flip SFX (M)' : 'Unmute Page Flip SFX (M)';
    iconSoundOn.classList.toggle('hidden', !next);
    iconSoundOff.classList.toggle('hidden', next);
  });

  // Fullscreen toggle
  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  document.addEventListener('fullscreenchange', () => {
    const isFs = Boolean(document.fullscreenElement);
    iconFsEnter.classList.toggle('hidden', isFs);
    iconFsExit.classList.toggle('hidden', !isFs);
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target !== pageScrubber) return;

    switch (e.key) {
      case 'ArrowRight':
      case ' ':
        e.preventDefault();
        flipForward();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        flipBackward();
        break;
      case 'Home':
        e.preventDefault();
        jumpToPage(0);
        break;
      case 'End':
        e.preventDefault();
        jumpToPage(BOOK_PAGES.length - 1);
        break;
      case 'c':
      case 'C':
        e.preventDefault();
        toggleDrawer();
        break;
      case 'Escape':
        if (isDrawerOpen) closeDrawer();
        else if (zoomScale > 1.01) resetZoom();
        break;
      case '+':
      case '=':
        e.preventDefault();
        setZoom(zoomScale + 0.25);
        break;
      case '-':
      case '_':
        e.preventDefault();
        setZoom(zoomScale - 0.25);
        break;
      case '0':
        e.preventDefault();
        resetZoom();
        break;
      case 'b':
      case 'B':
        btnMusic.click();
        break;
      case 'm':
      case 'M':
        btnSound.click();
        break;
      case 'f':
      case 'F':
        btnFullscreen.click();
        break;
      default:
        break;
    }
  });

  // Responsive rebuild on window resize (seamlessly switches Desktop <-> Mobile preserving current page)
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resetZoom();
      initReader(currentPageIndex);
    }, 180);
  });
}

// Boot the Comic Book Reader
renderMenus();
bindEvents();
initReader(0);
