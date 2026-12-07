import { gsap, SplitText, reducedMotion } from "./reveal.js";
import { fitText, observeFit } from "./fit-text.js";

const CARD_DROP = 0.7;
const CARD_TEXT_IN = 0.7;
const CARD_TEXT_IN_DURATION = 0.5;
const CARD_TEXT_OUT = 1.45;
const CARD_TEXT_OUT_DURATION = 0.4;
const CARD_LIFT = 1.75;
const CARD_LIFT_DURATION = 0.9;
const MENU_LINK_OUT = 0.35;
const REDUCED_DURATION = 0.3;

function readableInk(color) {
  const hex = String(color || "#e0e2db").replace("#", "");
  const channels =
    hex.length === 3
      ? hex.split("").map((part) => parseInt(part + part, 16))
      : [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const luminance = channels.reduce(
    (sum, value, index) => sum + [0.2126, 0.7152, 0.0722][index] * value,
    0,
  );
  return luminance < 130 ? "#f4efe8" : "#141414";
}

export function createTransitionManager(
  pageLayer,
  card = document.querySelector("#menu-card"),
) {
  const title = card.querySelector(".transition-card-title");
  const loading = document.createElement("div");
  loading.className = "transition-loading";
  loading.setAttribute("aria-live", "off");
  loading.innerHTML = '<span class="transition-loading-mask"><span class="transition-loading-copy"><span>LOADING</span><span class="transition-loading-number">000</span></span></span>';
  card.append(loading);
  let timeline = null;
  let split = null;
  let stopTitleFit = null;
  let active = false;

  async function preloadPhase(preload, setupPromise = Promise.resolve()) {
    if (typeof preload !== "function") { await setupPromise; return; }
    let loadedFraction = 0;
    let timedOut = false;
    const work = Promise.resolve(setupPromise).then(() => preload((value) => {
      loadedFraction = Math.max(loadedFraction, Math.max(0, Math.min(1, Number(value) || 0)));
    })).then(() => { loadedFraction = 1; }, (error) => { throw error; });
    if (reducedMotion) {
      await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 10000))]);
      return;
    }

    loading.style.display = "block";
    const copy = loading.querySelector(".transition-loading-copy");
    const number = loading.querySelector(".transition-loading-number");
    gsap.set(copy, { yPercent: 0 });
    const startedAt = performance.now();
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error = null) => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        error ? reject(error) : resolve();
      };
      const safetyTimer = setTimeout(() => {
        timedOut = true;
        number.textContent = "100";
        finish();
      }, 10000);
      work.catch((error) => finish(error));
      const tick = () => {
        if (settled) return;
        const elapsed = performance.now() - startedAt;
        const timeProgress = Math.min(1, elapsed / 3000);
        const easedTime = 1 - Math.pow(1 - timeProgress, 3);
        const displayed = timedOut ? 1 : Math.min(easedTime, loadedFraction);
        number.textContent = String(Math.floor(displayed * 100)).padStart(3, "0");
        if (elapsed >= 3000 && loadedFraction >= 1) {
          number.textContent = "100";
          finish();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await new Promise((resolve) => gsap.to(copy, { yPercent: -110, duration: .25, ease: "hop2", onComplete: resolve }));
    loading.style.display = "none";
  }

  function clearTitle() {
    stopTitleFit?.(); stopTitleFit = null;
    split?.revert();
    split = null;
    title.textContent = "";
    title.style.visibility = "hidden";
  }

  function run({
    label,
    color = "#e0e2db",
    fromMenu = false,
    onCovered = () => {},
    preload = null,
    onLiftStart = () => {},
    onComplete = () => {},
    onError = () => {},
  }) {
    if (active) return Promise.resolve(false);
    active = true;
    timeline?.kill();
    split?.revert();
    title.textContent = label || "";
    title.style.visibility = "visible";
    split = SplitText.create(title, {
      type: "words,chars",
      mask: "chars",
      wordsClass: "transition-title-word",
      charsClass: "transition-title-char",
    });
    const chars = split.chars;
    const ink = readableInk(color);

    card.style.display = "block";
    const fitCardTitle = () => fitText(title, { maxWidth: window.innerWidth * .88, maxHeight: window.innerHeight * .8, minPx: 22, maxPx: matchMedia("(max-width: 768px)").matches ? window.innerWidth * .24 : Math.min(window.innerWidth * .15, 280), maxLines: 2 });
    stopTitleFit = observeFit(title, fitCardTitle);
    fitCardTitle();
    card.setAttribute("aria-hidden", "false");
    card.inert = true;
    card.classList.add("is-transitioning");
    pageLayer.classList.add("is-transition-moving");
    if (!fromMenu) card.style.backgroundColor = color;
    card.style.color = ink;
    if (!fromMenu)
      gsap.set(
        card.querySelectorAll(".menu-columns,.menu-mobile-actions,.menu-url"),
        { visibility: "hidden" },
      );
    gsap.set(chars, { yPercent: 110, force3D: true });

    const durationScale = reducedMotion ? REDUCED_DURATION : 1;
    const timelinePromise = new Promise((resolve) => {
      const finish = (ok = true) => {
        clearTitle();
        loading.style.display = "none";
        card.classList.remove("is-transitioning");
        pageLayer.classList.remove("is-transition-moving");
        card.style.pointerEvents = "none";
        gsap.set(
          card.querySelectorAll(".menu-columns,.menu-mobile-actions,.menu-url"),
          { clearProps: "visibility" },
        );
        gsap.set(card.querySelectorAll(".menu-link"), { yPercent: 0 });
        gsap.set(card.querySelector(".menu-mobile-actions"), { autoAlpha: 1 });
        gsap.set(card, {
          display: "none",
          autoAlpha: 0,
          yPercent: -110,
          rotate: -10,
          clearProps: "backgroundColor,color,pointerEvents",
        });
        active = false;
        try {
          onComplete();
        } finally {
          resolve(ok);
        }
      };

      timeline = gsap.timeline({
        paused: true,
        onComplete: () => finish(true),
      });
      if (reducedMotion) {
        if (fromMenu) {
          timeline
            .to(
              card,
              { backgroundColor: color, duration: durationScale, ease: "none" },
              0,
            )
            .to(
              card.querySelectorAll(".menu-link"),
              {
                yPercent: -110,
                duration: durationScale,
                ease: "none",
                stagger: 0,
              },
              0,
            );
        } else {
          gsap.set(card, {
            yPercent: -110,
            rotate: 0,
            transformOrigin: "0% 100%",
            autoAlpha: 1,
            force3D: true,
          });
          timeline
            .to(card, { yPercent: 0, duration: durationScale, ease: "none" }, 0)
            .to(
              pageLayer,
              {
                scale: 1,
                rotate: 0,
                yPercent: 0,
                duration: durationScale,
                ease: "none",
              },
              0,
            );
        }
        timeline.addPause(durationScale, () => {
          const setup = Promise.resolve().then(() => onCovered(timeline));
          preloadPhase(preload, setup)
            .then(
              () => timeline?.resume(),
              (error) => {
                onError(error);
                timeline?.resume();
              },
            );
        });
        timeline
          .set(chars, { yPercent: 0 }, durationScale)
          .to(
            chars,
            {
              yPercent: -110,
              duration: durationScale,
              ease: "none",
              stagger: 0,
            },
            durationScale + 0.2,
          )
          .add(() => onLiftStart(), durationScale + 0.35)
          .to(
            card,
            { autoAlpha: 0, duration: durationScale, ease: "none" },
            durationScale + 0.35,
          )
          .to(
            pageLayer,
            {
              scale: 1,
              rotate: 0,
              yPercent: 0,
              duration: durationScale,
              ease: "none",
            },
            durationScale + 0.35,
          );
      } else {
        if (fromMenu) {
          gsap.set(card, {
            yPercent: 0,
            rotate: 0,
            autoAlpha: 1,
            transformOrigin: "0% 100%",
            force3D: true,
          });
          timeline
            .to(
              card,
              {
                backgroundColor: color,
                duration: MENU_LINK_OUT,
                ease: "power2.out",
              },
              0,
            )
            .to(
              card.querySelectorAll(".menu-link"),
              {
                yPercent: -110,
                duration: MENU_LINK_OUT,
                ease: "hop2",
                stagger: 0.03,
                force3D: true,
              },
              0,
            )
            .set(
              card.querySelector(".menu-columns"),
              { visibility: "hidden" },
              MENU_LINK_OUT,
            )
            .set(
              card.querySelector(".menu-mobile-actions"),
              { autoAlpha: 0 },
              MENU_LINK_OUT,
            );
        } else {
          gsap.set(card, {
            yPercent: -110,
            rotate: -10,
            transformOrigin: "0% 100%",
            autoAlpha: 1,
            force3D: true,
          });
          gsap.set(pageLayer, {
            visibility: "visible",
            rotate: 0,
            transformOrigin: "50% 100%",
            force3D: true,
          });
          timeline
            .to(
              card,
              {
                yPercent: 0,
                rotate: 0,
                duration: CARD_DROP,
                ease: "hop",
                force3D: true,
              },
              0,
            )
            .to(
              pageLayer,
              {
                scale: 1.08,
                rotate: 0,
                yPercent: -4,
                duration: CARD_DROP,
                ease: "hop",
                force3D: true,
              },
              0,
            ); // the page behind stays level; only the card is tilted
        }

        // Pause at full cover until the new view is ready and mounted underneath.
        timeline.addPause(CARD_DROP, () => {
          const setup = Promise.resolve().then(() => onCovered(timeline));
          preloadPhase(preload, setup)
            .then(
              () => timeline?.resume(),
              (error) => {
                onError(error);
                timeline?.resume();
              },
            );
        });
        timeline
          .to(
            chars,
            {
              yPercent: 0,
              duration: CARD_TEXT_IN_DURATION,
              ease: "hop2",
              stagger: { each: 0.03, from: "random" },
              force3D: true,
            },
            CARD_TEXT_IN,
          )
          .to(
            chars,
            {
              yPercent: -110,
              duration: CARD_TEXT_OUT_DURATION,
              ease: "hop2",
              stagger: { each: 0.015, from: "random" },
              force3D: true,
            },
            CARD_TEXT_OUT,
          )
          .add(() => onLiftStart(), CARD_LIFT)
          .to(
            card,
            {
              yPercent: -110,
              rotate: -10,
              duration: CARD_LIFT_DURATION,
              ease: "hop",
              force3D: true,
            },
            CARD_LIFT,
          )
          .fromTo(
            pageLayer,
            { scale: 1.1, rotate: 0, yPercent: 6 },
            {
              scale: 1,
              rotate: 0,
              yPercent: 0,
              duration: CARD_LIFT_DURATION,
              ease: "hop",
              force3D: true,
            },
            CARD_LIFT,
          );
      }
      timeline.play(0);
    });
    return timelinePromise;
  }

  return {
    run,
    get card() {
      return card;
    },
    kill() {
      timeline?.kill();
      clearTitle();
      card.classList.remove("is-transitioning");
      pageLayer.classList.remove("is-transition-moving");
      active = false;
    },
  };
}
