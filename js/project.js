import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { SplitText, reducedMotion } from "./reveal.js";
import { siteConfig } from "./config.js";
import { themeForProject, visualForImage } from "./theme.js";
import { getCursor } from "./cursor.js";
import { createBackdrop } from "./backdrop.js";
import { fitText, observeFit } from "./fit-text.js";

gsap.registerPlugin(ScrollTrigger, SplitText);
const projects = siteConfig.photography.projects;
const pad = (n) => String(n).padStart(2, "0");
const INITIAL_IMAGE_COUNT = 3;
const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function createProjectView(root, slug, { navigate } = {}) {
  const index = Math.max(0, projects.findIndex((p) => p.slug === slug));
  const project = projects[index];
  const next = projects[(index + 1) % projects.length];
  let images = [...project.images];
  const configuredGalleryImages = [...images];
  let projectCoverSrc = project.cover;
  let nextCoverSrc = next.cover;
  let portraitSource = images[1] || images[0] || project.cover;
  let viewerImages = [];
  let viewerVisuals = [];
  let projectTheme = project.theme || "#2a1612";
  let nextTheme = next.theme || "#2a1612";
  let imageVisuals = [];
  let awaitVisualCover = null;
  let savedTheme = null;
  let lenis = null;
  let lenisTicker = null;
  let viewer = null;
  let viewerOpening = false;
  let cursor = getCursor();
  let detailSplits = [];
  let scrollTriggers = [];
  let started = false;
  let disposed = false;
  let endDelta = 0;
  let nextProgress = 0;
  let handoffStarted = false;
  let touchStartY = null;
  let fallbackOverflow = "";

  root.innerHTML = `<main class="project-page">
    <div class="project-scroll-counter utility">[ <span>00</span> ]</div>
    <button class="project-mobile-close utility" type="button">${siteConfig.photography.backLabel} ×</button>
    <section class="project-intro">
      <figure class="project-intro-image"><img data-project-image alt="${escapeHTML(project.title)} project cover" decoding="async"></figure>
      <div class="project-info utility"><div><span>PROJECT</span><p>${escapeHTML(project.title)}<br>${escapeHTML(project.category)}<br>${escapeHTML(project.location)}<br>${project.year}</p></div><div><span>SERVICES</span><p>${project.services.map(escapeHTML).join("<br>")}</p></div></div>
      <h1 class="project-title">${escapeHTML(project.title)}</h1><p class="project-scroll-hint">SCROLL TO SEE MORE</p>
      <figure class="project-intro-portrait"><img data-project-image alt="${escapeHTML(project.title)} portrait" decoding="async"></figure>
    </section>
    <section class="project-details">${[
      ["ABOUT THE WORK", `<p>${escapeHTML(project.about)}</p>`],
      ["MODELS", project.models.map((m) => `<p>${escapeHTML(m.name)}<br><a href="${escapeHTML(m.url)}" target="_blank" rel="noreferrer">${escapeHTML(m.handle)}</a></p>`).join("")],
      ["GEAR USED", project.gear.map((v) => `<p>${escapeHTML(v)}</p>`).join("")],
      ["SERVICES PROVIDED", project.services.map((v) => `<p>${escapeHTML(v)}</p>`).join("")],
    ].map(([label, body]) => `<div class="project-detail-col"><h2 class="utility" data-detail-reveal>${label}</h2><div data-detail-reveal>${body}</div></div>`).join("")}</section>
    <section class="project-gallery">${images.map((src, i) => `<figure class="project-gallery-item gallery-item-${i % 6}" data-gallery-index="${i}"><div class="project-image-mask"><img data-src="${src}" alt="${escapeHTML(project.title)} photograph ${i + 1}" loading="${i < INITIAL_IMAGE_COUNT ? "eager" : "lazy"}" decoding="async"></div></figure>`).join("")}</section>
    <section class="next-project"><img class="next-project-bg" alt="" decoding="async"><div class="next-shade"></div><span class="next-number next-number-left">${pad(index + 2 > projects.length ? 1 : index + 2)}</span><span class="next-number next-number-right">${pad(index + 2 > projects.length ? 1 : index + 2)}</span><button class="next-project-open" type="button" aria-label="Open ${escapeHTML(next.title)} project"><span class="next-project-label utility">NEXT PROJECT</span><span class="next-project-title">${escapeHTML(next.title)}</span></button><div class="next-project-footer"><a href="mailto:${siteConfig.contact.email}">${escapeHTML(siteConfig.contact.email)}</a><button class="back-to-top">BACK TO TOP</button><span>${escapeHTML(next.location)}</span></div><div class="next-progress"><span></span></div></section>
  </main>
  <section class="image-viewer" aria-hidden="true" inert>
    <div class="viewer-backdrop viewer-backdrop-a"></div><div class="viewer-backdrop viewer-backdrop-b"></div><div class="viewer-theme-wash"></div>
    <div class="viewer-scrim"></div><div class="viewer-label utility"><span class="viewer-label-count"></span><span>${escapeHTML(project.title)}</span></div><button class="viewer-close utility" type="button">CLOSE</button>
    <div class="viewer-current"><div class="viewer-image viewer-image-a"><img alt=""></div><div class="viewer-image viewer-image-b"><img alt=""></div></div>
    <div class="viewer-counter viewer-counter-left"><span class="viewer-number-a">01</span><span class="viewer-number-b">01</span></div><div class="viewer-counter viewer-counter-right">${pad(images.length)}</div>
    <button class="viewer-next-thumb" type="button" aria-label="Next photograph"><img alt="Next photograph"></button>
    <div class="viewer-zones"><button class="viewer-zone viewer-prev" aria-label="Previous photograph"></button><button class="viewer-zone viewer-next" aria-label="Next photograph"></button></div>
    <div class="viewer-mobile-arrows"><button class="viewer-prev-button" aria-label="Previous photograph">‹</button><button class="viewer-next-button" aria-label="Next photograph">›</button></div>
  </section>`;

  const projectPage = root.querySelector(".project-page");
  const scrollCounter = root.querySelector(".project-scroll-counter span");
  const introTitle = root.querySelector(".project-title");
  const introTitleSplit = SplitText.create(introTitle, { type: "words,chars", mask: "chars", wordsClass: "fit-title-word", charsClass: "project-title-char" });
  const stopIntroFit = observeFit(introTitle, fitIntroTitle);
  function fitIntroTitle() { const mobile = matchMedia("(max-width: 768px)").matches; const intro = root.querySelector(".project-intro"); const portrait = root.querySelector(".project-intro-portrait"); const hint = root.querySelector(".project-scroll-hint"); const padding = parseFloat(getComputedStyle(intro).paddingLeft) || 0; const columnWidth = intro.clientWidth * .51 - (portrait?.offsetWidth || 0) - window.innerWidth * .032; const width = mobile ? window.innerWidth - padding * 2 : Math.max(80, Math.min(introTitle.clientWidth - window.innerWidth * .016 || columnWidth, columnWidth)); const top = mobile ? introTitle.offsetTop : root.querySelector(".project-info").offsetTop + root.querySelector(".project-info").offsetHeight; const height = mobile ? Math.max(60, hint.offsetTop - top - 16) : Math.max(60, intro.clientHeight - top - hint.offsetHeight - window.innerWidth * .016); fitText(introTitle, { maxWidth: width, maxHeight: height, minPx: 22, maxPx: mobile ? window.innerWidth * .16 : 144, maxLines: mobile ? 3 : 2 }); }
  const nextTitle = root.querySelector(".next-project-title");
  const nextTitleSplit = SplitText.create(nextTitle, { type: "words,chars", mask: "chars", wordsClass: "fit-title-word", charsClass: "next-project-char" });
  const fitNextTitle = () => fitText(nextTitle, { maxWidth: window.innerWidth * .88, maxHeight: window.innerHeight * .65, minPx: 22, maxPx: matchMedia("(max-width: 768px)").matches ? window.innerWidth * .16 : 144, maxLines: 2 });
  const stopNextFit = observeFit(nextTitle, fitNextTitle);
  fitNextTitle();
  const nextTitlePairs = nextTitleSplit.chars.map((char) => {
    const value = char.textContent === " " ? "\u00a0" : char.textContent;
    const mask = document.createElement("span");
    const first = document.createElement("span");
    const second = document.createElement("span");
    mask.className = "next-project-char-mask";
    first.className = "next-project-char-copy";
    second.className = "next-project-char-copy next-project-char-copy-in";
    first.textContent = value;
    second.textContent = value;
    mask.append(first, second);
    char.replaceChildren(mask);
    return { rest: first, incoming: second };
  });
  gsap.set(nextTitlePairs.map((pair) => pair.rest), { yPercent: 0 });
  gsap.set(nextTitlePairs.map((pair) => pair.incoming), { yPercent: 100 });
  const nextTitleRoll = { busy: false, queued: 0 };
  let gallery = [...root.querySelectorAll(".project-gallery-item")];
  const viewerEl = root.querySelector(".image-viewer");
  const viewerLayers = {
    a: { wrap: viewerEl.querySelector(".viewer-image-a"), img: viewerEl.querySelector(".viewer-image-a img"), backdrop: viewerEl.querySelector(".viewer-backdrop-a") },
    b: { wrap: viewerEl.querySelector(".viewer-image-b"), img: viewerEl.querySelector(".viewer-image-b img"), backdrop: viewerEl.querySelector(".viewer-backdrop-b") },
  };
  const viewerCounter = viewerEl.querySelector(".viewer-counter-left");
  const viewerCounterTotal = viewerEl.querySelector(".viewer-counter-right");
  const numberCopies = [viewerEl.querySelector(".viewer-number-a"), viewerEl.querySelector(".viewer-number-b")];
  const viewerLabelCount = viewerEl.querySelector(".viewer-label-count");
  const viewerThumb = viewerEl.querySelector(".viewer-next-thumb img");
  const viewerWash = viewerEl.querySelector(".viewer-theme-wash");
  let numberRest = numberCopies[0];
  let numberIncoming = numberCopies[1];
  let viewerFront = "a";
  let viewerTimeline = null;
  let viewerTouchX = null;
  let detailTitleSplit = null;
  let galleryListeners = [];
  let backdropCentres = [];
  let backdropIndex = 0;
  let backdropFrame = 0;
  let resizeFrame = 0;
  let imageLoadListeners = [];
  let nativeScrollBound = false;
  let lenisScrollHandler = null;

  function createCounterState() {
    return { busy: false, queued: null, pairs: [{ rest: numberRest, incoming: numberIncoming }] };
  }

  function rollCounter(value) {
    if (reducedMotion) { numberRest.textContent = value; numberIncoming.textContent = value; return; }
    const state = viewer?.counterState || (viewer.counterState = createCounterState());
    if (state.busy) { state.queued = value; return; }
    state.busy = true;
    state.pairs[0].incoming.textContent = value;
    gsap.set(state.pairs[0].rest, { yPercent: 0 });
    gsap.set(state.pairs[0].incoming, { yPercent: 100 });
    gsap.timeline({ onComplete: () => {
      [state.pairs[0].rest, state.pairs[0].incoming] = [state.pairs[0].incoming, state.pairs[0].rest];
      numberRest = state.pairs[0].rest;
      numberIncoming = state.pairs[0].incoming;
      state.busy = false;
      if (state.queued != null) { const queued = state.queued; state.queued = null; rollCounter(queued); }
    } }).to(state.pairs[0].rest, { yPercent: -100, duration: .5, ease: "hop2" }, 0)
      .to(state.pairs[0].incoming, { yPercent: 0, duration: .5, ease: "hop2" }, 0);
  }

  function setViewerImage(layer, imageIndex, visual) {
    const asset = layer.img;
    asset.src = visual.src;
    asset.alt = `${project.title} photograph ${imageIndex + 1}`;
    visual.portrait = visual.height > visual.width;
    visual.objectFit = !matchMedia("(max-width: 768px)").matches && visual.portrait ? "contain" : "cover";
    asset.style.objectFit = visual.objectFit;
    layer.backdrop.style.backgroundImage = `url("${visual.backdrop}")`;
    layer.backdrop.style.setProperty("--viewer-tint", visual.color);
  }

  function syncViewerMeta(imageIndex, { roll = true } = {}) {
    viewerLabelCount.textContent = `${pad(imageIndex + 1)}–${pad(viewerImages.length)}`;
    viewerThumb.src = viewerImages[(imageIndex + 1) % viewerImages.length] || viewerImages[imageIndex];
    viewerThumb.alt = `Next photograph: ${pad((imageIndex + 2) % viewerImages.length || viewerImages.length)}`;
    if (roll) rollCounter(pad(imageIndex + 1));
  }

  async function changeViewer(direction) {
    if (!viewer || viewer.closing) return;
    if (viewer.moving) { viewer.queuedDirection = direction; return; }
    viewer.moving = true;
    let oldLayer, incomingLayer, incomingKey, nextIndex, timelineStarted = false;
    try {
      const oldIndex = viewer.imageIndex;
      nextIndex = (oldIndex + direction + viewerImages.length) % viewerImages.length;
      const incomingVisual = viewerVisuals[nextIndex] || (viewerVisuals[nextIndex] = await visualForImage(viewerImages[nextIndex], projectTheme));
      if (!viewer || viewer.closing) return;
      incomingKey = viewerFront === "a" ? "b" : "a";
      oldLayer = viewerLayers[viewerFront]; incomingLayer = viewerLayers[incomingKey];
      gsap.set(incomingLayer.wrap, { clipPath: "inset(50% 0 50% 0)", opacity: 1, visibility: "visible", xPercent: 0, scale: 1, zIndex: 2 });
      setViewerImage(incomingLayer, nextIndex, incomingVisual);
      const decode = incomingLayer.img.decode?.().then(() => true, () => false) || Promise.resolve(false);
      const decoded = await Promise.race([decode, new Promise(resolve => setTimeout(() => resolve(null), 1500))]);
      if (decoded !== true && !incomingLayer.img.complete) await new Promise(resolve => { incomingLayer.img.addEventListener("load", resolve, { once: true }); incomingLayer.img.addEventListener("error", resolve, { once: true }); });
      if (!incomingLayer.img.naturalWidth) throw new Error(`Viewer image failed to load: ${viewerImages[nextIndex]}`);
      if (!viewer || viewer.closing) return;
      gsap.set(oldLayer.wrap, { clipPath: "inset(0)", opacity: 1, visibility: "visible", zIndex: 2 });
      gsap.set(incomingLayer.wrap, { zIndex: 1 });
      oldLayer.img.style.willChange = "transform"; incomingLayer.img.style.willChange = "transform";
      incomingLayer.wrap.style.willChange = "clip-path";
      const sign = direction > 0 ? 1 : -1;
      viewerTimeline?.kill();
      viewerTimeline = gsap.timeline({ onComplete: () => {
        viewerFront = incomingKey; viewer.imageIndex = nextIndex; viewerTimeline = null;
        gsap.set(oldLayer.wrap, { visibility: "hidden", opacity: 0, clipPath: "inset(50% 0 50% 0)" });
        gsap.set(oldLayer.img, { xPercent: 0, scale: 1 });
        [oldLayer.img, incomingLayer.img, incomingLayer.wrap].forEach(el => el.style.willChange = "auto");
        if (viewer) viewer.moving = false;
        if (viewer?.queuedDirection) { const queued = viewer.queuedDirection; viewer.queuedDirection = 0; changeViewer(queued); }
      }});
      timelineStarted = true;
      if (reducedMotion) {
        viewerTimeline.to(oldLayer.wrap, { opacity: 0, duration: .15, ease: "none" }, 0)
          .set(oldLayer.wrap, { visibility: "hidden" }, .15)
          .set(incomingLayer.wrap, { zIndex: 2, clipPath: "inset(50% 0 50% 0)" }, .15)
          .to(incomingLayer.wrap, { clipPath: "inset(0)", duration: .15, ease: "none" }, .15)
          .to(oldLayer.backdrop, { opacity: 0, duration: .3, ease: "none" }, 0)
          .to(incomingLayer.backdrop, { opacity: 1, duration: .3, ease: "none" }, 0)
          .to(viewerWash, { backgroundColor: incomingVisual.color, duration: .3, ease: "none" }, 0)
          .add(() => { viewer.imageIndex = nextIndex; syncViewerMeta(nextIndex); }, .15);
      } else {
        viewerTimeline.to(oldLayer.wrap, { clipPath: "inset(50% 0 50% 0)", duration: .42, ease: "power3.in" }, 0)
          .to(oldLayer.img, { xPercent: -sign * 4, scale: 1.04, duration: .42, ease: "power3.in" }, 0)
          .set(oldLayer.wrap, { visibility: "hidden" }, .42)
          .set(incomingLayer.wrap, { zIndex: 2 }, .42)
          .to(incomingLayer.wrap, { clipPath: "inset(0)", duration: .78, ease: "hop" }, .42)
          .fromTo(incomingLayer.img, { xPercent: sign * 6, scale: 1.1 }, { xPercent: 0, scale: 1, duration: 1.1, ease: "power3.out" }, .42)
          .to(oldLayer.backdrop, { opacity: 0, duration: .65, ease: "none" }, .25)
          .to(incomingLayer.backdrop, { opacity: 1, duration: .65, ease: "none" }, .25)
          .to(viewerWash, { backgroundColor: incomingVisual.color, duration: .65, ease: "sine.inOut" }, .25)
          .add(() => { if (viewer && !viewer.closing) rollCounter(pad(nextIndex + 1)); }, .3)
          .add(() => { if (viewer && !viewer.closing) { viewer.imageIndex = nextIndex; syncViewerMeta(nextIndex, { roll: false }); } }, .42);
      }
    } finally {
      if (!timelineStarted || !viewer || viewer.closing) {
        if (viewer) viewer.moving = false;
      }
    }
  }

  function updateProgress() {
    const max = root.scrollHeight - root.clientHeight;
    const value = max > 0 ? Math.round(root.scrollTop / max * 100) : 0;
    scrollCounter.textContent = pad(value);
  }

  function resetEndProgress() {
    endDelta = 0;
    nextProgress = 0;
    gsap.to(root.querySelector(".next-progress span"), { scaleX: 0, duration: reducedMotion ? .01 : .2, ease: "power1.out" });
  }

  function rollNextTitle() {
    if (nextTitleRoll.busy) { nextTitleRoll.queued = 1; return; }
    nextTitleRoll.busy = true;
    const rest = nextTitlePairs.map((pair) => pair.rest);
    const incoming = nextTitlePairs.map((pair) => pair.incoming);
    gsap.killTweensOf([...rest, ...incoming]);
    gsap.set(rest, { yPercent: 0 }); gsap.set(incoming, { yPercent: 100 });
    gsap.timeline({ onComplete: () => {
      nextTitlePairs.forEach((pair) => [pair.rest, pair.incoming] = [pair.incoming, pair.rest]);
      nextTitleRoll.busy = false;
      if (nextTitleRoll.queued) { nextTitleRoll.queued = 0; rollNextTitle(); }
    } }).to(rest, { yPercent: -100, duration: reducedMotion ? .01 : .5, ease: "hop2", stagger: reducedMotion ? 0 : .015 }, 0)
      .to(incoming, { yPercent: 0, duration: reducedMotion ? .01 : .5, ease: "hop2", stagger: reducedMotion ? 0 : .015 }, 0);
  }

  function openNext() {
    if (handoffStarted) return;
    handoffStarted = true;
    navigate?.(`/photography/${next.slug}`, { cardTitle: next.title, cardTheme: nextTheme });
  }

  function progressHandoff(delta) {
    const bottom = root.scrollTop + root.clientHeight >= root.scrollHeight - 8;
    if (!bottom || delta < 0) { if (delta < 0) resetEndProgress(); return; }
    endDelta += delta;
    nextProgress = Math.min(1, endDelta / (window.innerHeight * 1.2));
    gsap.to(root.querySelector(".next-progress span"), { scaleX: nextProgress, duration: reducedMotion ? .01 : .12, ease: "none" });
    if (nextProgress >= 1) openNext();
  }
  const onNextWheel = (event) => progressHandoff(event.deltaY);
  const onNextTouchStart = (event) => { touchStartY = event.touches[0].clientY; };
  const onNextTouchEnd = (event) => {
    if (touchStartY == null) return;
    const delta = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;
    progressHandoff(delta);
  };

  function bindViewerControls() {
    viewerEl.querySelector(".viewer-close").addEventListener("click", () => closeViewer());
    viewerEl.querySelector(".viewer-prev").addEventListener("click", () => changeViewer(-1));
    viewerEl.querySelector(".viewer-next").addEventListener("click", () => changeViewer(1));
    viewerEl.querySelector(".viewer-prev-button").addEventListener("click", () => changeViewer(-1));
    viewerEl.querySelector(".viewer-next-button").addEventListener("click", () => changeViewer(1));
    viewerEl.querySelector(".viewer-next-thumb").addEventListener("click", () => changeViewer(1));
    viewerEl.querySelector(".viewer-prev").addEventListener("pointerenter", () => cursor?.show("←"));
    viewerEl.querySelector(".viewer-next").addEventListener("pointerenter", () => cursor?.show("→"));
    viewerEl.querySelectorAll(".viewer-zone").forEach((zone) => zone.addEventListener("pointerleave", () => cursor?.hide()));
    viewerEl.addEventListener("touchstart", (event) => { viewerTouchX = event.touches[0].clientX; }, { passive: true });
    viewerEl.addEventListener("touchend", (event) => {
      if (viewerTouchX == null) return;
      const delta = viewerTouchX - event.changedTouches[0].clientX;
      viewerTouchX = null;
      if (Math.abs(delta) > 40) changeViewer(delta > 0 ? 1 : -1);
    }, { passive: true });
  }

  let readyPromise = null;
  function ready(onProgress) {
    if (readyPromise) return readyPromise.then(() => onProgress?.(1));
    readyPromise = (async () => {
      let finished = 0;
      const total = Math.max(1, configuredGalleryImages.length + 2);
      const tickProgress = () => onProgress?.(++finished / total);
      onProgress?.(0);
      const galleryVisualPromise = Promise.all(configuredGalleryImages.map(async (src) => {
        const visual = await visualForImage(src, project.theme || "#2a1612");
        tickProgress();
        return visual;
      }));
      const coverVisualPromise = visualForImage(project.cover, project.theme || "#2a1612").then((visual) => { tickProgress(); return visual; });
      const nextCoverPromise = visualForImage(next.cover, next.theme || "#2a1612").then((visual) => { tickProgress(); return visual; });
      const [coverTheme, followingTheme, rawVisuals, nextCoverVisual, coverVisual] = await Promise.all([
        themeForProject(project),
        themeForProject(next),
        galleryVisualPromise,
        nextCoverPromise,
        coverVisualPromise,
      ]);
    projectTheme = coverTheme;
    nextTheme = followingTheme;
    const validSources = new Set();
    rawVisuals.forEach((visual) => { if (visual.image) validSources.add(visual.src); });
    images = configuredGalleryImages.filter((src) => validSources.has(src));
    imageVisuals = images.map((src) => rawVisuals[configuredGalleryImages.indexOf(src)]);
    imageVisuals.forEach((visual) => { visual.portrait = visual.height > visual.width; visual.objectFit = !matchMedia("(max-width: 768px)").matches && visual.portrait ? "contain" : "cover"; });
    awaitVisualCover = coverVisual;
    if (!awaitVisualCover.image) {
      if (images.length) {
        projectCoverSrc = images[0];
        awaitVisualCover = imageVisuals[0];
      } else if (nextCoverVisual.image) {
        projectCoverSrc = next.cover;
        awaitVisualCover = nextCoverVisual;
      } else {
        projectCoverSrc = "";
        awaitVisualCover = { src: "", backdrop: "", color: projectTheme, image: null, width: 1, height: 1 };
      }
    }
    portraitSource = images[1] || images[0] || projectCoverSrc;
    const introImage = root.querySelector(".project-intro-image img");
    const portraitImage = root.querySelector(".project-intro-portrait img");
    const galleryNodes = [...root.querySelectorAll(".project-gallery-item")];
    galleryNodes.forEach((figure) => {
      const sourceIndex = Number(figure.dataset.galleryIndex);
      const source = configuredGalleryImages[sourceIndex];
      const validIndex = images.indexOf(source);
      if (validIndex < 0) { figure.remove(); return; }
      figure.dataset.galleryIndex = String(validIndex);
      const image = figure.querySelector("img");
      image.alt = `${project.title} photograph ${validIndex + 1}`;
      image.src = source;
    });
    gallery = [...root.querySelectorAll(".project-gallery-item")];
    nextCoverSrc = nextCoverVisual.image ? next.cover : (awaitVisualCover?.src || images[0] || "");
    if (nextCoverSrc) root.querySelector(".next-project-bg").src = nextCoverSrc;
    viewerImages = [projectCoverSrc, ...images];
    viewerVisuals = [awaitVisualCover, ...imageVisuals];
    viewerCounterTotal.textContent = pad(viewerImages.length);
    introImage.src = projectCoverSrc;
    portraitImage.src = portraitSource;
    const imagePromises = [...root.querySelectorAll("img")]
      .filter((img) => img.loading !== "lazy")
      .map((img) => img.decode?.().catch(() => {}) || Promise.resolve());
      await Promise.all([document.fonts.ready, ...imagePromises]);
      if (pageBackdrop) {
        pageBackdrop.destroy();
        pageBackdrop = createBackdrop(projectPage, { visuals: [awaitVisualCover, ...imageVisuals], initial: 0 });
      }
      measureBackdropCentres();
      onProgress?.(1);
    })();
    return readyPromise;
  }

  function preload(onProgress = () => {}) { return ready(onProgress); }

  let pageBackdrop = null;
  function measureBackdropCentres() {
    const intro = root.querySelector(".project-intro");
    const galleryTop = root.querySelector(".project-gallery")?.offsetTop || 0;
    backdropCentres = [
      { index: 0, centre: intro.offsetTop + intro.offsetHeight / 2 },
      ...gallery.map((figure) => ({
        index: Number(figure.dataset.galleryIndex) + 1,
        centre: galleryTop + figure.offsetTop + figure.offsetHeight / 2,
      })),
    ];
  }

  function updateBackdrop() {
    if (!pageBackdrop || !backdropCentres.length) return;
    cancelAnimationFrame(backdropFrame);
    backdropFrame = requestAnimationFrame(() => {
      const viewportCenter = (lenis ? lenis.scroll : root.scrollTop) + root.clientHeight / 2;
      const details = root.querySelector(".project-details");
      const gallerySection = root.querySelector(".project-gallery");
      const nextSection = root.querySelector(".next-project");
      const inDetails = details.offsetTop <= viewportCenter && viewportCenter < gallerySection.offsetTop;
      if (inDetails || viewportCenter >= nextSection.offsetTop) return;
      const ranked = backdropCentres
        .map((item) => ({ ...item, distance: Math.abs(item.centre - viewportCenter) }))
        .sort((a, b) => a.distance - b.distance);
      const candidate = ranked[0];
      if (!candidate || candidate.index === backdropIndex) return;
      const current = ranked.find((item) => item.index === backdropIndex);
      if (!current || current.distance - candidate.distance >= 40) {
        backdropIndex = candidate.index;
        pageBackdrop.set(backdropIndex, { duration: .9 });
      }
    });
  }

  function onProjectResize() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      fitIntroTitle();
      measureBackdropCentres();
      updateBackdrop();
      ScrollTrigger.refresh();
    });
  }

  function onProjectImageLoad() {
    measureBackdropCentres();
    updateBackdrop();
  }

  function show() {
    savedTheme ||= { bg: document.documentElement.style.getPropertyValue("--bg"), ink: document.documentElement.style.getPropertyValue("--ink"), bar: document.documentElement.style.getPropertyValue("--bar-ink"), themeColor: document.querySelector('meta[name="theme-color"]')?.content };
    document.documentElement.classList.add("is-dark-page");
    document.documentElement.style.setProperty("--bg", projectTheme);
    document.documentElement.style.setProperty("--ink", "#f4efe8");
    document.documentElement.style.setProperty("--bar-ink", "#f4efe8");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", projectTheme);
    pageBackdrop?.destroy();
    pageBackdrop = createBackdrop(projectPage, { visuals: [awaitVisualCover, ...imageVisuals], initial: 0 });
    backdropIndex = 0;
    fitIntroTitle();
    root.scrollTop = 0;
    gsap.set(root.querySelectorAll("img"), { clipPath: "inset(0)", scale: 1 });
    gsap.set(introTitleSplit.chars, { yPercent: 0 });
    gsap.set(nextTitleSplit.chars, { yPercent: reducedMotion ? 0 : 110 });
    root.querySelectorAll("[data-detail-reveal]").forEach((el) => { el.style.visibility = "visible"; });
    measureBackdropCentres();
  }

  function start() {
    if (started || disposed) return;
    started = true;
    window.addEventListener("resize", onProjectResize, { passive: true });
    imageLoadListeners = [...projectPage.querySelectorAll("img")].map((image) => {
      image.addEventListener("load", onProjectImageLoad);
      return () => image.removeEventListener("load", onProjectImageLoad);
    });
    document.documentElement.classList.add("is-dark-page");
    document.documentElement.style.setProperty("--bg", projectTheme);
    document.documentElement.style.setProperty("--ink", "#f4efe8");
    document.documentElement.style.setProperty("--bar-ink", "#f4efe8");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", projectTheme);
    bindViewerControls();
    try {
      lenis = new Lenis({ wrapper: root, content: projectPage, autoRaf: false, smoothWheel: true });
      lenisTicker = (time) => { try { lenis?.raf(time * 1000); } catch (error) { console.error(error); } };
      gsap.ticker.add(lenisTicker);
      lenisScrollHandler = () => { ScrollTrigger.update(); updateProgress(); updateBackdrop(); };
      lenis.on("scroll", lenisScrollHandler);
      lenis.start();
    } catch (error) {
      console.warn("Lenis unavailable; using native project scrolling.", error);
      lenis = null;
      root.style.overflowY = "auto";
      root.addEventListener("scroll", updateBackdrop, { passive: true });
      nativeScrollBound = true;
    }
    const progressTrigger = ScrollTrigger.create({ trigger: projectPage, scroller: root, start: "top top", end: "bottom bottom", onUpdate: (self) => { scrollCounter.textContent = pad(Math.round(self.progress * 100)); } });
    scrollTriggers.push(progressTrigger);
    detailSplits = [...root.querySelectorAll("[data-detail-reveal]")].map((el) => {
      const split = SplitText.create(el, { type: "words", mask: "words" });
      gsap.set(split.words, { yPercent: reducedMotion ? 0 : 110 });
      const trigger = ScrollTrigger.create({ trigger: el, scroller: root, start: "top 90%", once: true, onEnter: () => gsap.to(split.words, { yPercent: 0, duration: reducedMotion ? .01 : .7, ease: "hop2", stagger: reducedMotion ? 0 : .035 }) });
      scrollTriggers.push(trigger);
      return split;
    });
    gallery.forEach((figure, i) => {
      const image = figure.querySelector("img");
      const reveal = ScrollTrigger.create({ trigger: figure, scroller: root, start: "top 90%", once: true, onEnter: () => gsap.fromTo(figure.querySelector(".project-image-mask"), { clipPath: reducedMotion ? "inset(0)" : "inset(10% 10% 10% 10%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: reducedMotion ? .01 : .8, ease: "hop" }) });
      scrollTriggers.push(reveal);
      if (!reducedMotion) {
        const parallax = gsap.to(image, { yPercent: i % 2 ? -6 : 6, ease: "none", scrollTrigger: { trigger: figure, scroller: root, start: "top bottom", end: "bottom top", scrub: true, onToggle: (self) => { image.style.willChange = self.isActive ? "transform" : "auto"; } } });
        scrollTriggers.push(parallax.scrollTrigger);
      }
      const enter = () => cursor?.show("VIEW");
      const leave = () => cursor?.hide();
      const open = () => openViewer(i + 1);
      figure.addEventListener("pointerenter", enter); figure.addEventListener("pointerleave", leave); figure.addEventListener("click", open);
      galleryListeners.push(() => { figure.removeEventListener("pointerenter", enter); figure.removeEventListener("pointerleave", leave); figure.removeEventListener("click", open); });
    });
    const introOpen = () => openViewer(0);
    const portraitOpen = () => openViewer(Math.max(0, viewerImages.indexOf(portraitSource)));
    const nextOpen = () => openNext();
    const sectionOpen = (event) => { if (!event.target.closest("a,button")) openNext(); };
    const backToTop = () => lenis?.scrollTo(0, { duration: 1.2 }) ?? root.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
    const hoverIn = () => cursor?.show("OPEN");
    const hoverOut = () => cursor?.hide();
    const nextSection = root.querySelector(".next-project");
    const nextButton = root.querySelector(".next-project-open");
    const topButton = root.querySelector(".back-to-top");
    const mobileBack = root.querySelector(".project-mobile-close");
    root.querySelector(".project-intro-image").addEventListener("click", introOpen);
    root.querySelector(".project-intro-portrait")?.addEventListener("click", portraitOpen);
    nextButton.addEventListener("click", nextOpen);
    nextSection.addEventListener("click", sectionOpen);
    nextSection.addEventListener("pointerenter", hoverIn);
    nextSection.addEventListener("pointerleave", hoverOut);
    nextButton.addEventListener("pointerenter", rollNextTitle);
    nextButton.addEventListener("pointerleave", rollNextTitle);
    topButton.addEventListener("click", backToTop);
    mobileBack.addEventListener("click", () => navigate?.("/photography", { cardTitle: siteConfig.photography.backLabel, cardTheme: projectTheme }));
    const nextTitleTrigger = ScrollTrigger.create({ trigger: nextSection, scroller: root, start: "top 85%", once: true, onEnter: () => { if (reducedMotion) gsap.set(nextTitleSplit.chars, { yPercent: 0 }); else gsap.to(nextTitleSplit.chars, { yPercent: 0, duration: .7, ease: "hop2", stagger: { each: .025, from: "random" } }); } });
    scrollTriggers.push(nextTitleTrigger);
    root.addEventListener("wheel", onNextWheel, { passive: true });
    root.addEventListener("touchstart", onNextTouchStart, { passive: true });
    root.addEventListener("touchend", onNextTouchEnd, { passive: true });
    window.addEventListener("popstate", onPop, true);
    ScrollTrigger.refresh();
  }

  function stop() {
    if (!started) return;
    started = false;
    if (viewer) closeViewer({ instant: true });
    if (lenis && lenisScrollHandler) lenis.off?.("scroll", lenisScrollHandler);
    lenisScrollHandler = null;
    if (lenisTicker) gsap.ticker.remove(lenisTicker);
    lenisTicker = null;
    lenis?.destroy(); lenis = null;
    if (nativeScrollBound) root.removeEventListener("scroll", updateBackdrop);
    nativeScrollBound = false;
    imageLoadListeners.forEach((remove) => remove()); imageLoadListeners = [];
    cancelAnimationFrame(backdropFrame); cancelAnimationFrame(resizeFrame);
    scrollTriggers.forEach((trigger) => trigger?.kill()); scrollTriggers = [];
    detailSplits.forEach((split) => split.revert()); detailSplits = [];
    galleryListeners.forEach((remove) => remove()); galleryListeners = [];
    window.removeEventListener("popstate", onPop, true);
    root.removeEventListener("wheel", onNextWheel);
    window.removeEventListener("resize", onProjectResize);
    root.removeEventListener("touchstart", onNextTouchStart);
    root.removeEventListener("touchend", onNextTouchEnd);
    cursor?.hide();
    handoffStarted = false;
  }

  async function openViewer(startAt) {
    if (viewer || viewerOpening || !started) return;
    viewerOpening = true;
    try {
      if (!viewerImages.length) return;
      let imageIndex = ((startAt % viewerImages.length) + viewerImages.length) % viewerImages.length;
      let visual = viewerVisuals[imageIndex] || (viewerVisuals[imageIndex] = await visualForImage(viewerImages[imageIndex], projectTheme));
      viewerFront = "a";
      setViewerImage(viewerLayers.a, imageIndex, visual);
      const firstImage = viewerLayers.a.img;
      try { await firstImage.decode?.(); } catch {
        if (!firstImage.complete) await new Promise(resolve => { firstImage.addEventListener("load", resolve, { once: true }); firstImage.addEventListener("error", resolve, { once: true }); });
      }
      if (!firstImage.naturalWidth && imageIndex !== 0) {
        imageIndex = 0;
        visual = viewerVisuals[0];
        setViewerImage(viewerLayers.a, imageIndex, visual);
        try { await firstImage.decode?.(); } catch { /* use the predecoded visual image as the final fallback */ }
      }
      if (!firstImage.naturalWidth || viewer || !started || disposed) return;

      setViewerImage(viewerLayers.b, imageIndex, visual);
      gsap.set(viewerLayers.a.wrap, { opacity: 1, visibility: "visible", xPercent: 0, scale: 1, clipPath: "inset(0)" });
      gsap.set(viewerLayers.a.wrap, { zIndex: 2 });
      gsap.set(viewerLayers.b.wrap, { opacity: 0, visibility: "hidden", xPercent: 0, scale: 1, clipPath: "inset(50% 0 50% 0)", zIndex: 1 });
      gsap.set(viewerLayers.a.backdrop, { opacity: 1 }); gsap.set(viewerLayers.b.backdrop, { opacity: 0 });
      viewerEl.style.backgroundColor = visual.color;
      viewerWash.style.backgroundColor = visual.color;
      viewerEl.classList.add("is-open"); viewerEl.inert = false; viewerEl.setAttribute("aria-hidden", "false");
      document.documentElement.style.setProperty("--bar-ink", "#f4efe8");
      viewer = { imageIndex, moving: false, closing: false, queuedDirection: 0, route: location.hash, counterState: null };
      numberRest = numberCopies[0]; numberIncoming = numberCopies[1];
      numberRest.textContent = pad(imageIndex + 1); numberIncoming.textContent = pad(imageIndex + 1);
      gsap.set(numberRest, { yPercent: 0 }); gsap.set(numberIncoming, { yPercent: 100 });
      viewerLabelCount.textContent = `${pad(imageIndex + 1)}–${pad(viewerImages.length)}`;
      viewerCounterTotal.textContent = pad(viewerImages.length);
      viewerThumb.src = viewerImages[(imageIndex + 1) % viewerImages.length] || viewerImages[imageIndex];
      projectPage.inert = true;
      fallbackOverflow = root.style.overflowY;
      root.style.overflowY = "hidden";
      lenis?.stop();
      history.pushState({ nnekaViewer: true }, "", location.hash);
      window.addEventListener("keydown", viewerKey);
      viewerTimeline?.kill();
      viewerEl.style.willChange = "transform";
      viewerLayers.a.img.style.willChange = "transform, opacity";
      viewerTimeline = gsap.timeline();
      viewerTimeline.fromTo(viewerEl, { yPercent: 100 }, { yPercent: 0, duration: reducedMotion ? .3 : .9, ease: reducedMotion ? "none" : "hop", force3D: true }, 0)
        .fromTo(viewerLayers.a.img, { scale: reducedMotion ? 1 : 1.15, opacity: 0 }, { scale: 1, opacity: 1, duration: reducedMotion ? .3 : .9, ease: reducedMotion ? "none" : "hop", force3D: true }, 0)
        .add(() => { viewerEl.style.willChange = "auto"; viewerLayers.a.img.style.willChange = "auto"; }, reducedMotion ? .3 : .9);
      cursor?.hide();
    } finally {
      viewerOpening = false;
    }
  }

  function viewerKey(event) {
    if (event.key === "ArrowRight") changeViewer(1);
    else if (event.key === "ArrowLeft") changeViewer(-1);
    else if (event.key === "Escape") closeViewer();
  }

  function closeViewer({ fromPop = false, instant = false } = {}) {
    if (!viewer || viewer.closing) return;
    const closing = viewer;
    closing.closing = true;
    closing.queuedDirection = 0;
    window.removeEventListener("keydown", viewerKey);
    viewerTimeline?.kill();
    const finish = () => {
      viewerEl.classList.remove("is-open"); viewerEl.inert = true; viewerEl.setAttribute("aria-hidden", "true");
      viewerEl.style.willChange = "auto";
      projectPage.inert = false; root.style.overflowY = fallbackOverflow;
      document.documentElement.style.setProperty("--bar-ink", "#f4efe8");
      if (lenis && started) lenis.start();
      if (history.state?.nnekaViewer) history.replaceState(null, "", location.href);
      viewer = null; viewerTimeline = null; cursor?.hide();
    };
    if (instant || reducedMotion) { gsap.set(viewerEl, { yPercent: 100 }); finish(); return; }
    viewerEl.style.willChange = "transform";
    viewerTimeline = gsap.timeline({ onComplete: finish }).to(viewerEl, { yPercent: 100, duration: reducedMotion ? .3 : .9, ease: reducedMotion ? "none" : "hop", force3D: true });
  }

  const onPop = (event) => {
    if (!viewer) return;
    event.stopImmediatePropagation();
    // Restore the viewer URL after the browser traverses its same-document entry,
    // so the route itself remains in place while the overlay slides closed.
    history.pushState({ nnekaViewer: true }, "", viewer.route);
    closeViewer({ fromPop: true });
  };

  return {
    ready,
    preload,
    show,
    play() {},
    start,
    stop,
    destroy() { disposed = true; stop(); stopIntroFit(); stopNextFit(); pageBackdrop?.destroy(); document.documentElement.classList.remove("is-dark-page"); if (savedTheme) { document.documentElement.style.setProperty("--bg", savedTheme.bg); document.documentElement.style.setProperty("--ink", savedTheme.ink); document.documentElement.style.setProperty("--bar-ink", savedTheme.bar || "#f4efe8"); document.querySelector('meta[name="theme-color"]')?.setAttribute("content", savedTheme.themeColor || "#e0e2db"); } introTitleSplit.revert(); nextTitleSplit.revert(); root.remove(); },
  };
}
