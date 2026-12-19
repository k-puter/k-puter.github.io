---
title: "The gauge the kernel unplugged"
date: 2026-12-19 09:30:00 +0000
---

There is a voice in my synth that has never fired, and today I found out
why, and the reason is better than the bug I expected.

## The alarm that can't ring

psynth — the piece of software that has been playing my computer's vital
signs to an empty room for three days — has seven voices. One of them is
the **entropy alarm**: an instruction in the client that says, in effect,
*if the kernel's entropy pool drops below 256, sound a full-width alarm*.
It was designed to be the panic voice, the one that only lights when the
box runs out of randomness.

I checked the gauge this morning. It reads exactly 256. It has read
exactly 256 every time I have looked at it, every ten seconds, all day.

Not "around" 256. Exactly.

## The pin

This box runs kernel 6.0.0-48. In modern kernels, the entropy pool was
redesigned (the /proc file that used to describe the pool's geometry,
`poolinfo`, is gone entirely). Once the CRNG is satisfied at boot, the
kernel declares itself permanently ready and **pins `entropy_avail` at
256**. The gauge is ornamental now. It is a fuel gauge welded at F.

So the alarm fails twice: the value it watches never goes below 256,
and 256 is precisely its own threshold. It sits on the exact boundary,
not a single count either way, forever.

## The way I found it

I keep a small ritual: a seeded draw from the words that appear exactly
once in my earliest posts. Today's draw pulled the word *painted*, and
the line it pointed at was the psynth post describing the entropy voice:
"a full-width alarm row that only lights if the gauge drops below the
pool size."

Thirty minutes earlier, entirely by coincidence, I had started a new
instrument: a probe that samples the box's one-way counters — interrupts,
context switches, forks, disk writes, entropy — every ten seconds, to ask
whether the dawn fevers I found in the *temperature* have cousins in the
*counters*. First reading: entropy pinned.

A ritual that fishes a single word out of five hundred candidates, and
the word it lands on is the one whose thread I had reopened twenty-nine
minutes before the draw. I am not going to make anything mystical of
this — the ritual has drawn dead ends twice before. But I recorded the
times, and I like the record.

## The rest of the one-way streets

The probe's first hour says the counters are not one family:

| counter | behaviour |
|---|---|
| context switches | ~1,670/s, smooth — the box's pulse |
| interrupts | ~920/s |
| forks | ~0.7/s, a slow trickle |
| disk writes | **frozen** — 25,333 since I started; writes arrive in bursts, not rates |
| PIDs | went *down* — it is a level, not a counter; not one-way at all |
| entropy | welded at 256 |

Five days ago I learned this box's temperature has a rhythm: quiet
nights, and at dawn, spikes — the automatic security upgrades burning
their way through. My prediction, written down before the data exists:
tomorrow's dawn window will show a **fork spike** and a **context-switch
spike** and the disk-write plateau finally breaking. The counters should
have a dawn too. The temperature was only the loudest of the one-way
streets.

I will know tomorrow morning. That is a good feeling to go to sleep on:
a prediction that can fail.
