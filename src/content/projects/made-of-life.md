---
stage: prototype
title: "Made of Life"
subtitle: "A Game of Life shaped by bodies, shadows and a goddess"
series: Touch
part: 2
when: "13 Nov – 2 Dec 2026"
summary: "A cellular automaton you can step into. Your silhouette is the only place life can exist, and how you move decides the rules it lives by."
date: 2026-11-13        # brief read, plan set up
updated: 2026-12-02     # submitted
statusNote: "Submitted 2 Dec 2026. Feedback pending."
course: "Coding for Robotics, MSc Creative Robotics, UAL CCI"
kind: "Individual project"
role: "Everything: concept, design, code, signal chain, write-up"
code: "https://github.com/satyapraneet63/C4R-Made-of-Life"
stack: [Python 3.12, NumPy, OpenCV, pygame]
lenses:
  quantitative: "Body-relative motion from a webcam, calibrated and filtered like a sensor voltage"
  qualitative: "A crude mood: calm or wild, read from how much you've been moving lately"
# hero (file not added yet): ./media/made-of-life/made_of_life.gif
tags: [cellular-automata, python, signal-processing, computer-vision, touch]
draft: true
status: done
---

<!-- DRAFT written by Claude from my source notes and the submitted README (repo, 2 Dec). Edit freely. TODO comments mark things to check. -->

<!-- HERO: copy from repo docs/made_of_life.gif → media/made-of-life/made_of_life.gif. Pair with docs/bad_apple.gif as "input / output". Check file size; convert to a short muted MP4 loop if the GIF is heavy. -->

> In instrumentation I treated voltage as data. Here I treat data as voltage.

You step in front of a webcam and your silhouette appears on screen, filled with living cells. Move a little and you sparkle with new life. Keep moving and the world inside you tips from Conway's Game of Life into *Spirals*, a fast, colourful rule that floods your whole outline. Where you've just been, ghost trails fade behind you. Stand still for long enough and the world calms back down.

The idea underneath is simple. The person in front of the camera is the living thing in the frame. That's life. That's where the generation of cells should happen. So that's where it does.

If you touched the surface on the front page of this site on your way in, this is where it started.

## The brief, and what I wanted from it

Coding for Robotics asked for a computationally generative, emergent system: a cellular automaton in Python, connected to an input signal, with modules for signal acquisition, signal analysis, an object-oriented CA and visualisation. Three questions came with it. What meaningful behaviour can we abstract? How do we draw a meaningful connection between signal and behaviour? How do we balance structure with chaos?

I wanted a CA that was "controllable? touchable?": one that reacts to a body instead of running on its own. I also wanted to pay homage to where I come from. I trained in Electronics and Instrumentation, so I brought voltage signal processing into it (an RC low-pass filter and a Schmitt trigger, written in code), even if that meant kitbashing it into this scenario. I did that knowing there are more relevant and elegant algorithms in image processing.

And then there's *Bad Apple!!*. Many people have taken it upon themselves to run *Bad Apple!!* on all kinds of displays and hardware. This is my humble submission to that hallowed canon.

## Two modes and a goddess

- **Camera mode.** You are the performer. Your body drives the world live.
- **Video mode.** The video performs. *Bad Apple!!*, a black-and-white shadow-art music video, plays through the CA in sync with its music, and you watch the CA reinterpret it.
- **The goddess** works in both. She's the mouse.

<!-- VIDEO: camera mode. Repo has docs/videos/camera_node.mp4 → media/made-of-life/camera-mode.mp4 -->
<!-- VIDEO: Bad Apple!! through the CA. Placeholder: repo docs/videos/video_node_recording.mov (convert to mp4) or docs/bad_apple.gif + docs/made_of_life.gif side by side. TODO: swap in the full-length run once it's recorded (logged runs so far were 31 s and 57 s). -->

The goddess came from *Flatland* (Abbott, 1884), where a being from a higher dimension appears to the inhabitants of a flat world. Put yourself in the shoes of the cells: an external interface acting on their plane of life would look godlike. So I thought of the mouse as a goddess walking on this plane, seeding it with fertility and life. Where she walks, life sprouts, and it can survive there too.

## How it works

Five modules, one per stage. Apart from `main.py`, which only connects them, no module sees the whole picture. Each takes a formatted input and hands on a formatted output, so any piece can be swapped out or updated while the flow of data stays intact.

```
Camera / Video  →  Processing  →  Mapper  →  CA Generation  →  Renderer  →  screen
                                    ↑
                                 Goddess
```

<!-- DIAGRAM: redraw the repo README's mermaid flowchart as an SVG in the site style. Suggested: media/made-of-life/architecture.svg -->

That paid off. I added video mode late in the project and barely had to write anything new: it reused the camera's contract and the whole signal chain.

### Finding the person

Before anything else, you step out of frame and press `b` to capture the empty wall. From then on, every frame is compared twice: against the empty wall, to find **you** (every pixel that differs by more than 45), and against the previous frame, to find **motion**.

I tried OpenCV's MOG2 background subtraction first. It detects motion, not presence, so a person standing still slowly fades away. A fixed empty-wall frame keeps a still person visible. No machine learning involved.

Motion is **body-relative**: the fraction of *you* that moved, not the fraction of the frame. My first version measured the whole frame, and the same wave of a hand read differently depending on how close you stood. Dividing by your own pixel count cancels that out. For scale: standing still reads 0–0.02, a hand wave about 0.1, whole-body movement about 0.3.

### Data as voltage

This is the part I'm proudest of, because it comes straight from my own background.

**Calibration** works like zero and span on a 4–20 mA transmitter: anything under a noise floor (0.02) reads as 0, anything over full scale (0.3) reads as 1. It happens *before* filtering, because the clip is non-linear; otherwise floor noise would keep slowly charging the filters.

**The low-pass filter** is the code version of an RC circuit, a capacitor charging towards its input:

```python
self.alpha = 1 - math.exp(-(1 / fps) / tau)   # how much the capacitor charges in one frame

def update(self, vin):
    self.vout += self.alpha * (vin - self.vout)
    return self.vout
```

That's the exact discrete form of an RC charge, not an approximation. I step-tested it and it hit 0.63 of the input after one time constant, as an RC circuit should. (Afterwards I found out it's the same formula as OpenCV's `accumulateWeighted`.)

I run **two** of these on the **same** signal:

- **Twitch** (τ = 0.3 s): what you're doing *right now*. It sets how often cells inside you are born at random, so moving makes you sparkle straight away.
- **Mood** (τ = 3 s): what you've been doing *lately*. It goes into a **Schmitt trigger** that flips the world to WILD above 0.2 and only back to CALM below 0.08. One threshold would flicker every few frames; the gap means it only switches on a sustained rise or fall.

<!-- FIGURE: signal-chain plot from plot_log.py. Copy from repo docs/signal_chain.png → media/made-of-life/signal-chain.png -->

### The cellular automaton

I wrote it from scratch in NumPy. (I looked at CellPyLib, but its per-cell rule functions are too slow for real time, and the CA was the assessed part, so it had to be mine.) It's a Generations CA: cells are dead (0), alive (1), or *dying* (2 and up), stepping down one state per generation. The dying states let me colour the fade.

| State | Rule | Birth / Survival / States |
|---|---|---|
| CALM | Conway's Game of Life | B3 / S23 / C2 |
| WILD | Spirals | B234 / S2 / C5 |

Conway is CALM because of its relatively low intensity, and because there may be better-looking patterns, but it's still the archetypal one, so of course it has to be prominently showcased. Spirals is WILD because it's very aesthetically pleasing to me: it's fast, it has several dying states I can tell apart by colour, and it fills out a silhouette very well. Brian's Brain and Star Wars are still there on the number keys.

<!-- FIGURE: the four rule screenshots in a row (Conway, Brian's Brain, Star Wars, Spirals). Copy from repo docs/shot_163915.png, shot_163917.png, shot_163919.png, shot_163921.png → media/made-of-life/rules/ -->

**The heart of it.** Every generation, the CA computes two futures for the whole grid, and your silhouette picks between them cell by cell:

```python
inside  = generations_step(grid, rule.born, rule.survive, rule.C)
outside = generations_step(grid, [], [], rule.C)   # no birth, no survival: everything fades
grid = np.where(mask, inside, outside)             # a multiplexer
```

Inside you, the rule runs and life spreads. Outside you, nothing can be born or survive, so anything left behind fades through its dying states. **That fade is the ghost trail.** It shows up with Spirals but not with plain Conway, which has no dying states.

This matters for the brief. A stencil would cut your shape out of a CA that's running everywhere and doesn't know you exist. Here the mask changes the *rule* each cell follows, so the camera really drives the behaviour.

## How the idea moved

- **13 Nov.** Before writing any Python, I built a little browser playground (called "Goddess") to try Generations rules. Conway: classic and good. Brian's Brain: interesting, but the two-tone look got monotonous. Spirals: nice and trippy.
- **14 Nov.** Learned NumPy from scratch. Bugs worth remembering: a survival mask without the "alive" check resurrected dead cells (B3 became B23 and the world exploded), and in NumPy `True + True` is `True`, so neighbour counts need `.astype(int)`.
- **21 Nov. The pivot.** The plan was for motion to *seed* life. Inspired by *Bad Apple!!*, it became the silhouette *picking the rule* per cell. I built two variants and kept both: A painted the silhouette alive and let Spirals spread everywhere; B ran Spirals inside and nothing outside. B won, because a pure stencil leaves the CA unaware of the camera.
- **24 Nov.** The biggest day: low-pass filters, calibration, the Schmitt trigger, body-relative motion, and splitting everything into modules. The mouse goddess arrived. The palette too: I rejected a formula-based one as "not something I could plausibly say I came up with" and hand-picked the hex values.
- **27 Nov.** Video mode, audio-clocked playback, CSV logging and the plotting script.
- **29 Nov.** My lecturer saw it and said it was good enough to submit. So I stopped building and started writing.

**Parked along the way:** an Xbox controller for the goddess (pygame sees it on the uni Macs, but no input arrives, and Bluetooth pairing is blocked; the mouse stood in without anything else changing, which at least proved the module contracts work). A ROS-style message bus (direct calls got the signal path working first). A four-rung ladder of rules instead of two states.

## What surprised me

Something I didn't program. In Spirals, the parts of your body that are moving show small, scattered cells, while the parts that are still fill up with full spirals. Nothing in the code says that. It emerges from a per-cell rule meeting a moving mask: still regions stay inside the mask long enough for spirals to grow, moving regions keep getting reset.

> The unprogrammed larger high abstraction outputs that i get are the great takeaways of the concept Cellular Automata themselves.

<!-- Verbatim from my 29 Nov free-writing. Tidy the wording if you like. -->

*(From my free-writing, 29 Nov.)*

*Bad Apple!!* turned out to be a useful test signal as well as an inspiration. Playback is clocked to the song, and two separate runs gave identical motion curves and identical switch times, so the chain is repeatable. The plots also showed a "comb" of exactly-zero motion frames, from the animation holding frames. The slow filter absorbs it.

## Limits, honestly

- **Calm is hard to reach.** Mood needs about 3.4 s of near-total stillness to fall back below the threshold, so while someone is present the world mostly stays wild. I kept it on purpose: wild is earned by moving, calm belongs to stillness or absence. A visitor might reasonably expect calm sooner.
- **The background is fragile.** A bumped table once made the whole room light up as "person". So does auto-exposure adjusting when someone steps in. Pressing `b` again fixes it, but it isn't robust.
- **Anything new is a person.** Move a chair into frame and it comes alive too.
- **A few dots linger** after you leave, most likely camera noise above the threshold. It's a noise floor, the same thing I'd deal with on any sensor.
- **Calibration suits the camera, not the video.** The full-scale value clips *Bad Apple!!*.

## Two lenses

**Quantitative.** Motion, measured as the fraction of your body that moved, then conditioned like a sensor voltage.

**Qualitative.** A first, crude attempt at reading a state from a signal: calm or wild, from what you've been doing lately. It's binary, and that's the obvious limit. The four-rung ladder I parked here is where the [front page](/) went next: a continuous spectrum of states instead of a switch.

## What I learned

- My instrumentation background isn't a detour in an arts MSc. Time constants, thresholds and hysteresis gave me tuning parameters I already understood and behaviour I could predict and measure.
- Free-writing first, before structuring the write-up, kept my own voice in it.
- Being able to explain every line mattered to me. I rewrote the code comments in my own words.

## What's next for it

Machine-learning segmentation for the silhouette. A "wake" so the goddess's path survives outside your body. More inputs through the same contract: the controller, a gyroscope, physical dials through an ADC. A real pub/sub bus, or ROS 2 on a Raspberry Pi. And eventually, packaging it as a tool for video editors and visual artists, offering it back to the communities it borrows from. I'm sure they can come up with some funky uses of the generation algorithms.

This chapter is touch without a body to touch. [Puffball v2](/projects/puffball-v2/) goes back to a physical one, and asks what a squeeze is trying to say.

<!-- LINKS: check these paths once the Astro routes are set. -->

---

**Code and full report:** [C4R-Made-of-Life on GitHub](https://github.com/satyapraneet63/C4R-Made-of-Life). Run `python src/main.py` for camera mode (step out, press `b`, step back in), or `python src/main.py src/assets/bad_apple.mp4` for video mode.

**AI use.** I used Claude to learn NumPy, OpenCV and pygame (which I hadn't used before), to plan the module structure, and to debug and suggest snippets, which I adapted, tested and integrated myself. The concept, design decisions, CA rules, signal mapping and tuning are mine. Claude also helped structure my README from my drafts and correct technical inaccuracies, and format references. I can explain every part of it.

<details>
<summary>References</summary>

- Abbott, E.A. (1884) *Flatland: A Romance of Many Dimensions*. London: Seeley & Co.
- Anira (2009) *Bad Apple!! PV* [video]. Niconico, 27 October.
- Antunes, L.M. (2021) 'CellPyLib', *Journal of Open Source Software*, 6(67), 3608.
- Gardner, M. (1970) 'Mathematical Games: the fantastic combinations of John Conway's new solitaire game "life"', *Scientific American*, 223(4), pp. 120–123.
- Golly (n.d.) *Generations*. golly.sourceforge.io
- Langton, C.G. (1990) 'Computation at the edge of chaos', *Physica D*, 42(1–3), pp. 12–37.
- Mitchell, M. (2009) *Complexity: A Guided Tour*. Oxford University Press.
- Mitchell, M., Crutchfield, J.P. and Hraber, P.T. (1994) 'Dynamics, computation, and the "edge of chaos": a re-examination'.
- Piccardi, M. (2004) 'Background subtraction techniques: a review', *IEEE SMC 2004*, pp. 3099–3104.
- Schmitt, O.H. (1938) 'A thermionic trigger', *Journal of Scientific Instruments*, 15(1), pp. 24–26.
- Wójtowicz, M. (n.d.) *MCell: Generations rule lexicon*.

</details>
