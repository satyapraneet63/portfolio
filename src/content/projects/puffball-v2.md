---
stage: sketch
title: "Puffball v2"
subtitle: "What is a squeeze trying to say?"
series: Touch
part: 3
when: "Presenting January 2027"
summary: "A live research project: a soft robot that senses how it's squeezed, answers back, and compares the sensor data with what people say they meant."
date: 2026-11-12        # placed in Group 6, "Feeling Through Machines"
updated: 2026-12-05
statusNote: "Live. Planning stage; nothing built yet. Presentation in January 2027."
course: "Critical Robotics: Studies and Research Methods, MSc Creative Robotics, UAL CCI"
kind: "Individual project within a group of four (Group 6)"
role: "Turning touch into sensor data"
lenses:
  quantitative: "Force, duration, location and rhythm of a squeeze (planned)"
  qualitative: "What the person says they meant, set against the data"
# hero (file not added yet): ./media/puffball-v2/concept-chain.svg
tags: [touch, research, soft-robotics, sensing, ethics, live]
draft: true
status: live
---

<!-- DRAFT written by Claude from my Critical Robotics notes, the EIT write-up and the Puffball v1 report. This is the live chapter: add dated entries to the log at the bottom as things happen. TODO comments mark things to check. -->

<!-- TODO: confirm the presentation date (around 14 Jan 2027) and put it in `status`. -->

> When someone squeezes Puffball, what are they trying to say? And can a machine tell affection from aggression when the touch looks the same?

This chapter is a notebook kept in public. Nothing is built yet. It will fill in between now and my presentation in January.

## Where this comes from

[Puffball v1](/projects/puffball-v1/) ended on a finding I didn't expect. It reads how hard and how long you squeeze, and it answers every squeeze the same way. Passers-by were amused and squeezed it again and again. **One reaction to every squeeze reads as play, not pity.** And the sensor, a single fabric resistor, cannot tell an affectionate squeeze from a hostile one.

Cute aggression makes that gap sharp. The whole point of the robot is that an affectionate impulse comes out looking aggressive. The force of a squeeze and its intent can point in opposite directions. That makes it a communication problem, not just a sensing one.

So v2 is less about walking and more about listening.

## Why touch

When the Critical Robotics module asked us to rank research topics, touch as communication was my first pick. It links the EIT soft-sensing work I'd been reading (below) with the soft grippers we saw in class, and with Puffball. The questions I started with: what does touch convey between people, can it be quantified, and can a robot emulate it, or pass information through it?

That pick put me in Group 6, "Feeling Through Machines: Touch and Sensing". We built a concept map together, and it settled into a chain:

**Human touch → Machine sensing → Touch between human and robot → Interpretation and feeling**

<!-- DIAGRAM: redraw the Group 6 concept chain as a simple SVG. Suggested: media/puffball-v2/concept-chain.svg. TODO: export the original from Miro, and check with the group before showing their map. -->

I sit at the "machine sensing" link: I'm the one turning touch into sensor data.

<!-- TODO: add the other three group members' projects, by topic (and by name, if they're happy): a long-distance doll that transmits warmth and heartbeat; robotic touch and the ethics of care; living organisms in a robot's sensing and control. -->

## What the reading changed

Coming from Electronics and Instrumentation and a few years of DevOps, arts-and-humanities thinking is a muscle I hadn't used much. I wanted to explore it sincerely, not game it. Five papers did most of the work, set deliberately half engineering, half theory.

- **Touch cuts both ways.** Puig de la Bellacasa (2009): touch can heal and it can wound, and touch technologies move distance around rather than removing it. This is the theory behind ambivalent touch in Puffball.
- **People read a touch by who they think is touching them,** not only by how it feels (Huisman, 2017). So better sensors alone won't solve touch as communication.
- **The sources disagree about what a squeeze means.** Silvera-Tawil, Rye and Velonaki (2015) found it can signal excitement; work Huisman cites links it to negative, high-arousal states. That disagreement became Puffball's central question.
- **Engineering papers can be read critically too.** Avery et al. (2019) and Akhond et al. (2022) treat touch as measurement: shape, stiffness, palpation. The interesting question isn't whether they work, it's what they assume touch *is*.

My first pick of papers was three medical-engineering papers out of five, two from the same lab, and one I'd only read the intro of. I swapped that one for Puig de la Bellacasa to keep the balance.

<!-- TODO: add my own Evaluation and Reflection cells from the submitted reading table (19 Nov). They're the best first-hand reflections and aren't in my notes. -->

## The plan

On 3 Dec I decided to build on Puffball rather than start something new:

> I think I should branch out from Puffball itself and expand on it… it has elements of touch on it already.

> The build itself will evolve as a v2, so I won't be using it as is… I will lean on speculative aspects of it.

v1 stays as the Soft Robotics submission. v2 is new work, and it's practice-led: the robot is a speculative prototype, and the research happens through using it.

**The study, as planned:**

1. People squeeze Puffball v2.
2. Its sensors log the touch.
3. Afterwards, people say what they meant.
4. The research is the gap between the two.

**What "quantifying a squeeze" should capture:** force (the peak, how fast it rises and fades), duration (tap, hold, sustained squeeze), location and spread, and rhythm (repeated squeezes, patting). The fifth thing, what the person intended, only asking them can capture.

When I pitched this to the group, they liked the quantifying-touch angle. It also gave me v2's sensing requirements.

**It has to answer back.** If v1 had one reaction for every squeeze, v2 needs more than one, so the study is testing two-way communication and not just measurement. The v1 report already sketched where that goes: different responses to petting, holding and squeezing, and a trust spectrum built from logged interactions. At first it doesn't squeal until a hard press; later, even a light touch spooks it.

<!-- VISUAL (once data exists): side-by-side of sensor traces (force, duration, rhythm) and what the person said they meant. This is the centrepiece of the chapter. Only after ethics approval. -->

## Sensing: what reads the squeeze

v1's fabric sensor gives me force and duration from one resistor. v2 needs at least location and rhythm on top. The options I'm weighing range from more fabric sensors to EIT (see the sidenote). RobotSweater (Si et al., 2023), a knitted skin that locates touch as well as measuring pressure, is still my main inspiration for growing the fabric approach.

<!-- TODO: record the sensing decision here when it's made. -->

<aside class="sidenote">

**Sidenote: EIT, or how I learned to stop filtering raw signals**

In November I did a self-directed literature review of Dr Saina Akhond's electrical impedance tomography (EIT) soft-sensing research. EIT reads how a soft, conductive body deforms by injecting an AC current through some electrodes and measuring tiny voltage changes at others. Saina's 2022 work uses a small inflatable saline chamber as a palpation sensor.

To understand the signal chain before any real data reached me, I wanted a test bench. **Claude wrote the simulation** (`eit_fdm_demo.py`, Python with NumPy, SciPy and Matplotlib), because I needed help with those libraries. I then went through it line by line against the papers, wrote my own comments, extended it (adding a 250 Hz mains harmonic), and labelled which parts were Claude's suggestions. All its data is simulated.

What it taught me, in three sentences: the press is a tiny change in the size of a kHz carrier, so demodulate first and filter after. Drift (like temperature) can look like a real press and needs separate handling. And frame length trades noise against speed, and has to be a whole number of mains cycles.

The key to understanding it came from my old instrumentation work: the signal behaves *like* an LVDT's. When the demo worked:

> good my god. I vaguely remember fft from my undergrad. I did instrumentation and didn't use it for 5 years. … I want understanding. what and why.

That work got me an EVAL-CN0565 EIT board on loan from Saina's lab, and an introduction to a PhD student I may support with signal analysis. It also showed me the gap EIT doesn't cover: those papers treat touch as clinical measurement. Puffball is about touch as emotional communication. One idea I'm keeping: the CN0565 can drive up to 24 electrodes, so it could read Puffball's knitted fabric as a multi-electrode EIT skin.

<!-- FIGURES: 2_wrong_vs_right.png and 3_window_tradeoff.png tell the story best. They're only on my machine (EIT project folder, figures/). Suggested: media/puffball-v2/eit-wrong-vs-right.png, media/puffball-v2/eit-window-tradeoff.png -->
<!-- TODO: check Saina is happy to be named. Update the CN0565 status (set up or not). Note: Analog Devices has marked the CN0565 for obsolescence and recommends the AD-IMP2501-SL; check before buying parts. -->

</aside>

## Ethics first

Participants, sensor logs and possibly video mean this needs ethics approval before any data is collected. I wanted that cleared before going further, not after. The task will be described to participants as squeezing a cute object, not as aggression, and they'll be told up front that their touch is measured and compared with what they meant.

<!-- TODO: which ethics route applies (ask the module tutor); joint vs individual application with the group. The hardware constraints Claude suggested (low voltage only, nothing that bursts under a hard squeeze, a material declaration for silicone/latex, cleaning between participants, hands-only filming, anonymised IDs) are not confirmed with the tutor yet. Add the ones I adopt. -->

## Two lenses

**Quantitative.** Force, duration, location and rhythm, logged for every squeeze.

**Qualitative.** What the person says they meant. And the self-critique that comes with it: turning touch into numbers loses something, and part of the work is asking what the numbers miss.

## Open questions I'm carrying

- Is Puffball a safe outlet for an aggressive impulse, or a rehearsal of squeezing a "victim"?
- When does playing on empathy become critique, and when is it just spectacle? (Puffball does it too.)
- What should the robot say back, and does answering change what people mean?

<!-- These are framings I've circled since v1. The first and third came out of a conversation with Claude; keep, reword or drop. -->

## Log

Newest first. This is where the chapter grows.

- **5 Dec 2026.** Chapter started.
- **3 Dec 2026.** New long-term brief. Decided practice-led, with Puffball v2 as the platform and v1 kept as the Soft Robotics submission. Considered a pair of touch pads sending patterns between people instead, but it overlapped too much with a groupmate's long-distance doll; Puffball keeps it person-to-robot. Pitched to the group. Checked what would trigger ethics review.
- **17 Nov 2026.** Swapped two papers in my reading set to balance engineering against theory (see above).
- **16 Nov 2026.** EIT workshop. Came away with a CN0565 board on loan.
- **12 Nov 2026.** Submitted five ranked research topics; touch as communication was first, and it put me in Group 6.

<!-- NEXT ENTRIES: ethics route; sensing choice; Gantt chart and team charter; first v2 prototype; January presentation. -->

---

**AI use.** The research question was drafted with Claude and then pitched by me. Claude also helped draft paper summaries and check citations; the evaluations and reflections are mine. The EIT simulation was written by Claude and annotated and extended by me (see the sidenote).

<details>
<summary>References</summary>

- Akhond, S. et al. (2022) Soft palpation sensor using EIT. Hamlyn Symposium on Medical Robotics (poster). <!-- TODO: full citation -->
- Avery, J. et al. (2019) 'Shape sensing of variable stiffness soft robots using electrical impedance tomography', *ICRA 2019*.
- Huisman, G. (2017) 'Social touch technology: a survey of haptic technology for social touch', *IEEE Transactions on Haptics*, 10(3), pp. 391–408.
- Puig de la Bellacasa, M. (2009) 'Touching technologies, touching visions', *Subjectivity*, 28(1), pp. 297–315.
- Si, Z. et al. (2023) 'RobotSweater: machine-knitted tactile skins for robots', *ICRA 2023*, pp. 10352–10358.
- Silvera-Tawil, D., Rye, D. and Velonaki, M. (2015) 'Artificial skin and tactile sensing for socially interactive robots: a review', *Robotics and Autonomous Systems*, 63(3), pp. 230–243.

</details>
