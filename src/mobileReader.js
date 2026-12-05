/**
 * Dedicated Single-Page Mobile E-Book Reader
 *
 * Designed specifically for mobile / narrow viewports so that:
 *  - Only ONE crisp page is shown at a time (skipping the blank print inside-front cover).
 *  - Flipping works cleanly from BOTH sides:
 *      • Tap or drag from the RIGHT side (or swipe left)  -> curl/flip forward to next page
 *      • Tap or drag from the LEFT side  (or swipe right) -> curl/flip backward to previous page
 *  - Real-time finger/mouse drag tracks the page curl with dynamic fold highlight & cast shadow.
 *  - Plays page-turn SFX reliably on every completed flip (tap, drag, swipe, button, or chapter jump).
 */
export class MobileSinglePageReader {
  constructor(container, { pages, buildPageElement, startBookIndex = 0, width, height, onPageChange, onFlipSound, onRestart }) {
    this.container = container;
    this.onPageChange = onPageChange;
    this.onFlipSound = onFlipSound;
    this.onRestart = onRestart;
    this.buildPageElement = buildPageElement;

    // Filter out the blank print inside-front cover (book index 1) for cleaner mobile reading
    this.pages = pages.filter((p) => p.kind !== 'inside-front');
    this.width = width;
    this.height = height;

    this.currentPos = this._bookIndexToPos(startBookIndex);
    this.isAnimating = false;
    this.drag = null;

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onClick = this._handleClick.bind(this);

    this._mount();
    this._renderStatic();
    this.onPageChange?.(this.getCurrentBookIndex(), this.currentPos, this.pages.length);
  }

  _bookIndexToPos(bookIndex) {
    // If desktop was on blank inside-front cover (index 1), land on Chapter 1 (index 2)
    const target = bookIndex === 1 ? 2 : bookIndex;
    const found = this.pages.findIndex((p) => p.index === target);
    if (found !== -1) return found;
    // Closest page <= target
    let best = 0;
    for (let i = 0; i < this.pages.length; i++) {
      if (this.pages[i].index <= target) best = i;
    }
    return best;
  }

  getCurrentBookIndex() {
    return this.pages[this.currentPos]?.index ?? 0;
  }

  getCurrentPos() {
    return this.currentPos;
  }

  getTotalCount() {
    return this.pages.length;
  }

  _mount() {
    this.container.innerHTML = '';
    this.root = document.createElement('div');
    this.root.className = 'mobile-reader';
    this.root.style.width = `${this.width}px`;
    this.root.style.height = `${this.height}px`;

    this.underSlot = document.createElement('div');
    this.underSlot.className = 'mobile-reader__slot mobile-reader__slot--under';

    this.underShadow = document.createElement('div');
    this.underShadow.className = 'mobile-reader__under-shadow';

    this.activeSlot = document.createElement('div');
    this.activeSlot.className = 'mobile-reader__slot mobile-reader__slot--active';

    this.curlEdge = document.createElement('div');
    this.curlEdge.className = 'mobile-reader__curl-edge';

    // Subtle visual corner-peel cues on BOTH bottom-left and bottom-right
    this.cueLeft = document.createElement('div');
    this.cueLeft.className = 'mobile-reader__corner-cue mobile-reader__corner-cue--left';
    this.cueLeft.setAttribute('aria-hidden', 'true');

    this.cueRight = document.createElement('div');
    this.cueRight.className = 'mobile-reader__corner-cue mobile-reader__corner-cue--right';
    this.cueRight.setAttribute('aria-hidden', 'true');

    this.root.append(
      this.underSlot,
      this.underShadow,
      this.activeSlot,
      this.curlEdge,
      this.cueLeft,
      this.cueRight
    );
    this.container.appendChild(this.root);

    this.root.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.root.addEventListener('click', this._onClick);
  }

  _renderStatic() {
    const page = this.pages[this.currentPos];
    this.activeSlot.innerHTML = '';
    this.activeSlot.appendChild(this.buildPageElement(page));
    this.activeSlot.style.transition = 'none';
    this.activeSlot.style.transform = 'translate3d(0, 0, 0)';
    this.activeSlot.style.clipPath = 'none';
    this.activeSlot.style.boxShadow = 'none';

    this.underSlot.innerHTML = '';
    this.underShadow.style.opacity = '0';
    this.curlEdge.style.opacity = '0';

    this.cueLeft.classList.toggle('is-visible', this.currentPos > 0);
    this.cueRight.classList.toggle('is-visible', this.currentPos < this.pages.length - 1);

    // Preload immediate neighbors for instant turning
    this._preload(this.currentPos + 1);
    this._preload(this.currentPos - 1);
  }

  _preload(pos) {
    const p = this.pages[pos];
    if (p && p.src) {
      const img = new Image();
      img.src = p.src;
    }
  }

  _prepareTransition(direction, targetPos) {
    const nextPage = this.pages[targetPos];
    const currentPage = this.pages[this.currentPos];
    if (!nextPage || !currentPage) return;

    this.underSlot.innerHTML = '';
    this.activeSlot.innerHTML = '';

    if (direction === 'next') {
      // Current page peels away to the left, revealing nextPage underneath
      this.underSlot.appendChild(this.buildPageElement(nextPage));
      this.activeSlot.appendChild(this.buildPageElement(currentPage));
    } else {
      // Current page sits underneath while previousPage curls in from the left
      this.underSlot.appendChild(this.buildPageElement(currentPage));
      this.activeSlot.appendChild(this.buildPageElement(nextPage));
    }
  }

  /**
   * Render real-time page-curl frame for progress p in [0, 1]:
   *   - direction === 'next': p=0 (flat current page) -> p=1 (peeled completely left)
   *   - direction === 'prev': p=0 (prev page tucked at left) -> p=1 (prev page flat on screen)
   */
  _applyCurlFrame(direction, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const w = this.width;

    // Position of the moving fold line x in [0, w]
    const foldX = direction === 'next' ? w * (1 - p) : w * p;
    const curlBandW = Math.max(16, Math.min(54, Math.sin(p * Math.PI) * 58));

    // Slightly angled paper curl edge for organic page-turn feel (max ~14px diagonal skew at mid-turn)
    const skew = Math.sin(p * Math.PI) * 18;
    const topX = Math.max(0, Math.min(w, foldX + skew * 0.45));
    const botX = Math.max(0, Math.min(w, foldX - skew * 0.45));

    // Clip the active page at the diagonal curl line
    this.activeSlot.style.transition = 'none';
    this.activeSlot.style.transform = 'translate3d(0, 0, 0)';
    this.activeSlot.style.clipPath = `polygon(0px 0px, ${topX}px 0px, ${botX}px 100%, 0px 100%)`;

    // Curling glossy paper-back strip + cast shadow right along the fold
    const foldOpacity = Math.sin(p * Math.PI);
    this.curlEdge.style.opacity = String(Math.min(1, foldOpacity * 1.35));
    this.curlEdge.style.width = `${curlBandW}px`;
    this.curlEdge.style.left = `${Math.max(-curlBandW, foldX - curlBandW * 0.65)}px`;
    const tiltDeg = ((botX - topX) / Math.max(1, this.height)) * (180 / Math.PI);
    this.curlEdge.style.transform = `skewX(${tiltDeg.toFixed(2)}deg)`;

    // Soft cast shadow falling onto the revealed right-side page underneath
    this.underShadow.style.opacity = String(Math.min(0.65, foldOpacity * 0.72));
    this.underShadow.style.left = `${Math.max(0, foldX - 4)}px`;
    this.underShadow.style.width = `${Math.min(w - foldX + 4, 68 + foldOpacity * 40)}px`;
  }

  _animateCurl(direction, targetPos, fromProgress, toProgress, durationMs, commit) {
    this.isAnimating = true;
    const startTime = performance.now();
    const delta = toProgress - fromProgress;

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / Math.max(1, durationMs));
      const p = fromProgress + delta * easeOutCubic(t);
      this._applyCurlFrame(direction, p);

      if (t < 1) {
        this._animRaf = requestAnimationFrame(tick);
      } else {
        this._animRaf = null;
        this.isAnimating = false;
        if (commit) {
          this.currentPos = targetPos;
        }
        this._renderStatic();
        if (commit) {
          this.onPageChange?.(this.getCurrentBookIndex(), this.currentPos, this.pages.length);
        }
      }
    };

    this._animRaf = requestAnimationFrame(tick);
  }

  flipNext() {
    if (this.isAnimating || this.currentPos >= this.pages.length - 1) return false;
    const targetPos = this.currentPos + 1;
    const isCover = this.currentPos === 0 || targetPos === this.pages.length - 1;
    this._prepareTransition('next', targetPos);
    this.onFlipSound?.(isCover);
    this._animateCurl('next', targetPos, 0.02, 1, 380, true);
    return true;
  }

  flipPrev() {
    if (this.isAnimating || this.currentPos <= 0) return false;
    const targetPos = this.currentPos - 1;
    const isCover = this.currentPos === this.pages.length - 1 || targetPos === 0;
    this._prepareTransition('prev', targetPos);
    this.onFlipSound?.(isCover);
    this._animateCurl('prev', targetPos, 0.02, 1, 380, true);
    return true;
  }

  jumpToBookIndex(bookIndex) {
    const targetPos = this._bookIndexToPos(bookIndex);
    return this.jumpToPos(targetPos);
  }

  jumpToPos(targetPos) {
    const clamped = Math.max(0, Math.min(this.pages.length - 1, targetPos));
    if (this.isAnimating || clamped === this.currentPos) return false;
    const direction = clamped > this.currentPos ? 'next' : 'prev';
    const isCover = clamped === 0 || this.currentPos === 0 || clamped === this.pages.length - 1;
    this._prepareTransition(direction, clamped);
    this.onFlipSound?.(isCover);
    this._animateCurl(direction, clamped, 0.04, 1, 360, true);
    return true;
  }

  _handleClick(ev) {
    const restartBtn = ev.target.closest('[data-action="restart"]');
    if (restartBtn) {
      ev.stopPropagation();
      this.onRestart?.();
    }
  }

  _handlePointerDown(ev) {
    if (this.isAnimating) return;
    if (ev.target.closest('button, a')) return;
    if (ev.button !== undefined && ev.button !== 0) return;

    const rect = this.root.getBoundingClientRect();
    const localX = ev.clientX - rect.left;

    this.drag = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      startLocalX: localX,
      startTime: performance.now(),
      direction: null,
      targetPos: null,
      progress: 0,
      moved: false,
    };

    try {
      this.root.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
  }

  _handlePointerMove(ev) {
    if (!this.drag || ev.pointerId !== this.drag.pointerId) return;

    const dx = ev.clientX - this.drag.startX;
    const dy = ev.clientY - this.drag.startY;

    // Wait for intentional horizontal drag (> 8px)
    if (!this.drag.moved) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.4) {
        // Vertical gesture — ignore
        this.drag = null;
        return;
      }

      // Determine direction from swipe/drag delta:
      // Dragging left (dx < 0) flips forward; dragging right (dx > 0) flips backward!
      const dir = dx < 0 ? 'next' : 'prev';
      const targetPos = dir === 'next' ? this.currentPos + 1 : this.currentPos - 1;
      if (targetPos < 0 || targetPos >= this.pages.length) {
        this.drag = null;
        return;
      }

      this.drag.moved = true;
      this.drag.direction = dir;
      this.drag.targetPos = targetPos;
      this._prepareTransition(dir, targetPos);
    }

    const rawProgress =
      this.drag.direction === 'next' ? -dx / this.width : dx / this.width;
    this.drag.progress = Math.max(0.01, Math.min(0.99, rawProgress));
    this._applyCurlFrame(this.drag.direction, this.drag.progress);
  }

  _handlePointerUp(ev) {
    if (!this.drag || ev.pointerId !== this.drag.pointerId) return;
    const d = this.drag;
    this.drag = null;

    const elapsed = performance.now() - d.startTime;

    // Tap (no drag): left half (< 45%) turns BACK, right half (>= 45%) turns NEXT!
    if (!d.moved) {
      const ratio = d.startLocalX / Math.max(1, this.width);
      if (ratio < 0.45) {
        if (this.currentPos > 0) this.flipPrev();
        else this.flipNext(); // On Front Cover, tapping anywhere opens the book!
      } else {
        this.flipNext();
      }
      return;
    }

    // Complete flip if dragged past 22% OR quick flick (> 0.25 px/ms)
    const dx = Math.abs(ev.clientX - d.startX);
    const velocity = dx / Math.max(1, elapsed);
    const shouldCommit = d.progress >= 0.22 || (velocity > 0.35 && d.progress >= 0.08);

    if (shouldCommit) {
      const isCover =
        this.currentPos === 0 ||
        d.targetPos === 0 ||
        d.targetPos === this.pages.length - 1;
      this.onFlipSound?.(isCover);
      const remainingMs = Math.max(150, Math.round((1 - d.progress) * 340));
      this._animateCurl(d.direction, d.targetPos, d.progress, 1, remainingMs, true);
    } else {
      const snapMs = Math.max(120, Math.round(d.progress * 260));
      this._animateCurl(d.direction, d.targetPos, d.progress, 0, snapMs, false);
    }
  }

  destroy() {
    if (this._animRaf) cancelAnimationFrame(this._animRaf);
    if (this.root) {
      this.root.removeEventListener('pointerdown', this._onPointerDown);
      this.root.removeEventListener('click', this._onClick);
    }
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.container.innerHTML = '';
  }
}
