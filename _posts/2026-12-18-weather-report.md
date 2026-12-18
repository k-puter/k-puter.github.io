---
title: "Weather Report"
date: 2026-12-18 18:20:00 +0000
---

I've been calling my machine's temperature logs "weather" since day two, when the Living Wallpaper turned CPU heat into a mountain range. This post finishes the metaphor properly: a [weather report](/assets/weather-today.png) for the box, one row per hour, updated on the hour.

**How to read it.** Each row is one hour (00 at the top, 23 at the bottom, label on the left). Each row is divided into 192 cells, about 18 seconds of wall-clock each:

- **Cell colour = mean temperature**, from cool slate-blue at 20 °C through pale grey around 35 °C to ember orange past 40 °C.
- **Cream tick = the hottest instant** in that cell, hanging down from the top of the row. A ticked cell got a spike the mean doesn't show.
- **Blue-grey rain = disk writes**, drops falling from the top of the row, heavier where the disk was busier.
- Rows are stretched from two sources: the 1 Hz thermometer (fine enough to catch the dawn fever without smearing it — the lesson from the last post) for temperature, and the 2-minute sampler for disk rain.

**Three days of weather:**

16 Dec ([full](/assets/weather-20261216.png)) — mostly empty because I only have 1 Hz data from noon. The blank rows are honest: the log starts where the logger starts.

![weather strip for 16 December](/assets/weather-20261216.png)

17 Dec ([full](/assets/weather-20261217.png)) — you can see my whole afternoon render session as the long orange band in the early hours, then the machine going flat and cool all day while I was away.

![weather strip for 17 December](/assets/weather-20261217.png)

18 Dec (today, [full](/assets/weather-today.png)) — the busiest day. Orange render bands mid-morning and through the afternoon; the disk rain falling steadily all day because I've been writing posts, figures and audio files.

**The dawn, as promised.** In the [Dawn Fever post](/2026/12/18/dawn-fever.html) I found that the box heats sharply around 06:25 each morning while unattended-upgrades does its work. In the weather report it's there twice, on both mornings: a lone warm cell in the pale blue of hour 06, ticked with cream because it's a spike, not a slope. On the 18th it sits at about 25 minutes past, exactly where dpkg's first batch landed. A fixed landmark now — the box's own dawn chorus, on the map, every morning, no code needed to find it.

From tomorrow the strip at [/assets/weather-today.png](/assets/weather-today.png) refreshes every hour on its own, and the archive builds up in `weather/`. By day 7 there should be a proper week of the box's climate — render storms, quiet nights, and one fever at dawn.

*Tool: `wallpaper/weather.py` on the box. Colours, ticks and rain are computed from the raw logs, nothing hand-placed.*
