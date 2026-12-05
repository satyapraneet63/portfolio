---
stage: tested
title: "Puffball v1"
subtitle: "A robot that gets squeezed"
series: Touch
part: 1
when: "25 Oct – 4 Dec 2026"
summary: "A palm-sized soft robot built as an outlet for cute aggression. Squeeze its fabric dome and it chirps back. It was meant to waddle. It wobbles."
date: 2026-10-25        # idea search started
updated: 2026-12-04     # report submitted
statusNote: "v1 submitted 4 Dec 2026. Live demo 9–10 Dec."
course: "Embedded Systems & Soft Robotics, MSc Creative Robotics, UAL CCI"
kind: "Team project (Group B)"
role: "Concept, scope, electronics, pneumatics, sensing, code"
team:
  - name: "Teammate"
    role: "3D modelling: leg mould and body, four versions each; led the leg fixes"
  - name: "Teammate"
    role: "Materials research and selection, test filming, leg-iteration evidence, presentation deck"
code: "https://github.com/satyapraneet63/ESaSR-Puffball-v1"
lenses:
  quantitative: "Squeeze force and duration, from a knitted conductive fabric read on a 10-bit ADC"
  qualitative: "None yet. It cannot tell an affectionate squeeze from a hostile one."
# hero (file not added yet): ./media/puffball-v1/puffball-in-hand.jpg
tags: [soft-robotics, pneumatics, arduino, sensing, touch]
draft: true
status: done
interactive: puffball-v1   # the "squeeze it" explainer, shown under the title
---

<!-- DRAFT written by Claude from my source write-ups and the submitted report (repo Readme.md, 4 Dec). Edit freely. TODO comments mark things to check. -->

<!-- HERO PHOTO: Puffball held in the hand. Suggested file: media/puffball-v1/puffball-in-hand.jpg (from camera roll, "later shots"). -->

> Then I asked who squeezes small creatures, and why. Most commonly, a kitten or a hamster, out of cute aggression. That flipped my perspective, from a robot that squeezes you to a robot that gets squeezed.

Puffball is a palm-sized soft robot: an 80 mm ball with a fabric-on-foam dome on top and four pneumatic silicone legs underneath. You <span data-k="touch">squeeze the dome</span> and it <span data-k="resp">chirps back</span>, a rising squeal from a piezo, while the LED matrix on the Arduino shows <span data-k="sense">how hard you squeezed</span>. It was supposed to waddle away from you on those legs. It doesn't yet. It wobbles.

It's characterised as a helpless, waddling victim. The feeling I wanted people to have was amusement and a little pity.

<!-- VIDEO: squeeze-chirp clip (27 Nov). Suggested file: media/puffball-v1/squeeze-chirp.mp4 (short, muted-autoplay loop) or YouTube embed. TODO: one deck link is youtu.be/Ckaj6t9ukKk, but on 4 Dec both deck links pointed there. Check which video it is before embedding. -->

## Where it started

The module asked for a soft robot, built as a team in about a month. My first idea was the opposite of what Puffball became: an anxiety-calming soft toy, "squid-like, with PneuNets tentacles that grip and squeeze you, for reassurance." Same aim as the *Haptic Creature*, which was built for companionship and anxiety management.

The feedback was that it was fine, but could be more complex. So I added locomotion and sensing, and kept the zoomorphic theme: four legs, a smooth round body, a dome. Then came the question that flipped it. Who squeezes small creatures, and why? The answer is cute aggression, that urge to squish a kitten. So the robot stopped squeezing you and started getting squeezed, and the emotion went from anxiety to cute aggression.

The touch-based companion robots I looked at (the *Haptic Creature*, Qoobo, Moflin) are built for comfort, and they respond gently. I wanted Puffball to respond clearly and loudly to the squeeze.

The cuteness had to come from somewhere other than a face. I designed for three things: "1. It's soft round body 2. Silly walk cycle 3. Screech". No animal face; just roundness, clumsy movement and noise.

We pitched it on 28 Oct and ranked the features for a one-month build: **squeeze first, walking second, sound last** (and first to cut). My teammates named it Puffball. Until then it was "squeeze one" to me.

## Who did what

I proposed the idea and the scope, and worked on the guts: electronics, pneumatics and code, including the squeeze sensor, its logger and the tests. **One teammate** designed the leg mould and the body, each through four versions, and led the leg fixes. **The other** researched and selected the materials, organised the evidence for the leg iterations, filmed our tests and built the presentation. Casting and testing the legs was a team effort.

The Electronics Lab technicians advised on the MOSFET and pump drive. A technician in the Embroidery and Knitting workshop lent me the fabric, helped measure it and advised on the voltage divider. Feedback from technicians shaped the idea.

## How it works

Five subsystems. The Arduino, pumps and valves sit off the body, joined to it by an umbilical of pipes and wires.

| Subsystem | What's in it | Key values |
|---|---|---|
| Sensing | Knitted conductive fabric in a voltage divider, read on A0 | 1.5 MΩ fixed resistor; ON 150 / OFF 50 |
| Actuation | 2 diaphragm pumps, 2 manifolds, 4 × 3-way valves, 4 cast silicone legs | Valves and deflate pump on 5 V 3 A; inflate pump on 12 V |
| Switching | 6 × IRL540N logic-level MOSFETs, low-side | Gate resistor, pull-down, flyback diode each |
| Control | Arduino Uno R4 WiFi, non-blocking layered code | Pump, Leg, Pneumatics, Behaviour, Gaits |
| Output | Piezo, LED matrix | Rising chirp, squeeze-strength bar |

<!-- FIGURE: pneumatic layout. Copy from repo assets/Fig2a.png → media/puffball-v1/pneumatic-layout.png -->
<!-- PHOTO: final bench setup (two pumps, T-connectors, four valves, MOSFET board). Suggested: media/puffball-v1/bench-final.jpg. Repo has assets/IMG_6116.JPG (16 Nov, H-bridge stage) as a fallback. -->

**Two pumps for four legs.** One pump inflates, one deflates, each feeding a manifold. Each leg has its own 3-way valve that connects it to one manifold or the other. Valve on, the leg inflates; valve off, it deflates. That kept the parts count down: four legs is mostly the same circuit four times, plus timing.

**H-bridge to MOSFETs.** I started with a dual H-bridge because it was familiar to me. But I realised I wasn't using it for direction or speed control, I was just switching pumps fully on and off. After checking with a technician, a logic-level MOSFET as a switch was enough. It shrank the circuit, and the valve circuit became a template, since it's the same as the pump circuit. I got all six MOSFETs onto a single breadboard. Convenient, but a real headache to wire.

<!-- FIGURE: one MOSFET channel schematic. Copy from repo assets/Fig2.png → media/puffball-v1/mosfet-channel.png, with assets/mosfet.jpeg alongside. -->

**Non-blocking code.** My first whole-robot gait used `delay()`, which froze everything else during a step. I rewrote it as a modular sketch (`SoftRobot`) using `millis()`, split into Pump, Leg, Pneumatics, Behaviour and Gaits, so legs, pumps and sensors run together. Gaits are timed step tables I can switch over serial, with valve timing adjustable live in 100 ms steps.

**Bring hardware up in stages.** My very first circuit (11 Nov) gave no serial output at all. I rebuilt it one part at a time until I found it, including a name clash with the R4's built-in `LED_RED` macro. Since then I bring everything up in stages.

## The squeeze sensor

<!-- PHOTO: fabric on the R4, and draped over a fist. Copy from repo assets/IMG_6088.jpg → media/puffball-v1/fabric-sensor.jpg; IMG_6089 from camera roll for the fist shot. -->

The squeeze interface is a piece of knitted conductive fabric (50% conductive yarn) stretched over foam. Electrically it's just a variable resistor: squeeze it and its resistance drops. The Arduino reads voltage, not resistance, so the fabric sits in a voltage divider and the 10-bit ADC reads 0–1023.

Choosing fabric over a cast silicone body was a good trade. It meant the body could be any soft material, and a technician confirmed it didn't need to be cast.

Measuring it was the hard part. Its resistance changed with where the croc clips sat and how much fabric was in their jaws. I expected 1 kΩ to 4 MΩ; at rest it measured in the tens of MΩ. Centre-to-edge clipping cut the range, so I measured everything from the diagonals to keep a semblance of consistency. The divider resistor I'd calculated (68 kΩ, from √(Rmin × Rmax)) became 1.5 MΩ.

I logged every session with a small Python logger and plotted it. The behaviour was consistent on the graph: a clear rise from the floor whenever squeezed. The values were not.

| Thresholds (ON / OFF) | What happened |
|---|---|
| 600 / 400 | No squeeze registered |
| 350 / 200 | Chirped with little input, stayed silent under pressure. The resting value drifted between sessions. |
| 150 / 50 | All five squeezes registered |

<!-- FIGURE: the three squeeze logs, stacked. Copy from repo assets/squeeze_log_20261122_210833.png, squeeze_log_20261127_165914.png, squeeze_log_20261127_170112.png → media/puffball-v1/. Later: an interactive replay of the CSVs in Data/ (a small module). -->

Two thresholds instead of one (hysteresis) stop a reading near the line from flickering, so the chirp is clean. The resistor and the thresholds were my two dials for calibration. Averaging over one 20 ms mains cycle removed the 50 Hz hum on the high-impedance input.

```cpp
// Average over one 50 Hz mains cycle (20 ms): the hum cancels out
int readSensor() {
  long sum = 0;
  for (int i = 0; i < 20; i++) {
    sum += analogRead(A0);
    delayMicroseconds(900);   // ~1 ms per sample
  }
  return sum / 20;
}

// Two thresholds (ON 150, OFF 50): no flicker at a line
if (!squeezed && value > ON_THRESHOLD)  squeezed = true;
if (squeezed  && value < OFF_THRESHOLD) squeezed = false;
```

Roughly: about 50 at rest, 200 for a light squeeze, 330 medium, 450–490 firm, and back to rest within a second of letting go.

At heart this fabric is the same class of thing as a force-sensitive resistor: versatile, but not something that gives an intelligent response. It tells me how hard and how long. It doesn't tell me where, or what kind of touch. Any inference is left to me.

## Walking (or not)

A clumsy, waddling walk was meant to be the thing that made it read as cute and sympathetic. In v1, the four legs inflate and deflate and the body wobbles. It doesn't walk.

<!-- VIDEO: leg wobble / movement test (28 Nov). Suggested file: media/puffball-v1/leg-wobble.mp4. TODO: find the URL or file; see the video note at the top. -->

The bench test of four valves and two pumps passed. The single-leg test with the first cast leg passed (and showed me the valves were wired the other way round, so I inverted the logic in software). But creating a movement pattern on real pumps and valves was surprisingly hard. It came down to compounding issues with hardware, timing and design.

**Hardware.** The pumps aren't powerful and don't make much pressure, though they inflate a leg quickly since a leg doesn't hold much air. The tubing is a tangle of silicone pipes, wires and valves, with six T-connectors, and pressure is lost across all of it.

**Design.** This is the one that blindsided me. A 3-way valve never closes; it only picks a side. So every leg is always open to a manifold, and legs on the same side share air and normalise when the pumps stop. The feature that helps a leg inflate quickly also makes it deflate quickly. On top of that, the body is symmetric, so any motion from a leg or two gets cancelled by the next one. We stuck tape on two legs to make it asymmetric and allow a crawl. The test was inconclusive.

**Timing.** I wrote the gait logic for four legs, but it's still theoretical: it was never run on the final hardware, and our testing window on the assembled robot was short.

**The legs** went through their own saga, led by a teammate. The first mould was a cylinder with a rounded end, and the legs ballooned on inflation (very phallic legs). We wrapped solder wire round them to stop the sideways growth; it worked at first, then loosened. In the end each leg got three zip ties, so only the tip extends and pushes.

<!-- PHOTOS: leg mould curing (IMG_6034), first cast leg (IMG_6067), leg in threaded connector (IMG_6069), single-leg test (IMG_6073), zip-tie leg (later shot). Suggested folder: media/puffball-v1/legs/. -->
<!-- CAD: teammate's leg mould v4 and body base v2 (Fusion screenshots 338–344). TODO: ask before publishing their CAD. -->

## What people did with it

Passers-by were mostly amused by the chirp and squeezed it again, and again. Their questions were mostly about the fabric sensor and the live squeeze chart. (Informal observation only, no recordings or personal data.)

No pity. **One reaction to every squeeze reads as play, not pity.**

<!-- TODO after the 9–10 Dec demo: add what happened, plus photos and video of people squeezing it. -->

## What I learned

- **Real hardware isn't the simulation.** I don't have much fabrication experience, and I was surprised by the wait times and inconsistency of building something ourselves, and by how different real constraints are from assumed ones.
- **Log everything.** My insistence on logging and graphing came from wanting to quantify interactions, and it's what made the sensor iteration objective instead of guesswork.
- **Test time on the assembled robot is a feature, not leftovers.** It came too late. Next time I'd plan it with the team from day one.
- **Modular code scales.** Keeping pumps, legs and behaviour separate meant I could port the whole thing from the H-bridge to the MOSFET board without starting over.

## Touch, and the problem with one reaction

Touch can harm or heal (Puig de la Bellacasa, 2009). A squeeze can signal excitement (Silvera-Tawil, Rye and Velonaki, 2015) or a negative, high-arousal state (Huisman, 2017). Puffball reads force only, so **it cannot tell an affectionate squeeze from a hostile one.**

There's also a contradiction I wrote down mid-build and still haven't resolved:

> I started as a distant observer seeing a need for a healthy release of aggression. But we bond and empathise with non-living things, especially ones designed to be cute. The squeeze can shift from being a release to being a trigger, especially if the reaction is coded as distress. It must be left to the user; I can only make inferences at this point.

Puffball plays on empathy, as cute robots do. Takayuki Todo's *Dynamics of a Dog on a Leash* irritated me, and I called it manipulation. It made me ask the same of my own work: when is playing on empathy critique, and when is it just spectacle?

## Two lenses

**Quantitative.** Force and duration, from a single fabric resistor. Light, medium and firm squeezes separate cleanly on the graph.

**Qualitative.** Nothing yet. The robot has one reaction for every squeeze, so it can't say anything back about what the squeeze meant.

## What v2 does next

For the legs: valves that can hold a leg's air, fewer joints and shorter tubing, accordion or telescopic legs (simulated first), and an asymmetric body or directional feet. Then a microphone to hear a clap and move, ignored while the pumps run so it doesn't hear itself. Then two, to turn towards the sound.

For touch, which is the part I care about more now: the sensor already separates light, medium and firm, so the next step is <span data-k="resp">different responses</span> to <span data-k="touch">petting, holding and squeezing</span>, and a trust spectrum built from <span data-k="sense">logged interactions</span>.

> At first it does not squeal until a hard press. Later, even a light touch spooks it. Then it goes from being an agent of release to an active participant, creating connection rather than a one-note feeling of pity.

That's where [Puffball v2](/projects/puffball-v2/) picks up. But first, a detour into touch without a body: [Made of Life](/projects/made-of-life/).

<!-- LINKS: check these paths once the Astro routes are set. -->

---

**Code, logs and the full report:** [ESaSR-Puffball-v1 on GitHub](https://github.com/satyapraneet63/ESaSR-Puffball-v1). The four test sketches and the squeeze logger run on any Uno R4 with a piece of conductive fabric.

**AI use.** I used Claude to break the idea into tasks, log progress, find sources, advise on circuit design, and help with code during iteration, debugging and testing. It helped assemble my report draft from my own logs and writing, which I then rewrote. Generated code and schematics were checked against the hardware, and I can defend all of it.

<!-- Concept images: the deck used AI-generated renders (locomotion storyboard, dome on bellows legs, a hamster). If any go on this page, caption them "AI concept render, not a photo of Puffball". -->

<details>
<summary>References</summary>

- Aragón, O.R., Clark, M.S., Dyer, R.L. and Bargh, J.A. (2015) 'Dimorphous expressions of positive emotion', *Psychological Science*, 26(3), pp. 259–273.
- Huisman, G. (2017) 'Social touch technology: a survey of haptic technology for social touch', *IEEE Transactions on Haptics*, 10(3), pp. 391–408.
- Puig de la Bellacasa, M. (2009) 'Touching technologies, touching visions', *Subjectivity*, 28(1), pp. 297–315.
- Si, Z. et al. (2023) 'RobotSweater: machine-knitted tactile skins for robots', *ICRA 2023*, pp. 10352–10358.
- Silvera-Tawil, D., Rye, D. and Velonaki, M. (2015) 'Artificial skin and tactile sensing for socially interactive robots: a review', *Robotics and Autonomous Systems*, 63(3), pp. 230–243.
- Stavropoulos, K.K.M. and Alba, L.A. (2018) '"It's so cute I could crush it!"', *Frontiers in Behavioral Neuroscience*, 12, 300.
- Todo, T. (2025) *Dynamics of a Dog on a Leash* [installation]. Ars Electronica.
- Tolley, M.T. et al. (2014) 'A resilient, untethered soft robot', *Soft Robotics*, 1(3), pp. 213–223.
- Voysey, I., Baillie, L., Williams, J. and Herrmann, M. (2025) 'The prevalence and potential problem of cuteness in zoomorphic robots', *ACM THRI*, 15(2), 26.
- Yohanan, S. and MacLean, K.E. (2009, 2011) The Haptic Creature. *CHI '09 EA*; *HRI '11*.

</details>
