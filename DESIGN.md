---
name: Milestone
description: A personal navigation app for driving in Romania, read at a glance from a phone in a car mount.
colors:
  cluster: "#1A2433"
  bezel: "#2C3A4F"
  well: "#223044"
  backlight-amber: "#FFB020"
  amber-edge: "#C98A12"
  dial-white: "#EEF2F6"
  label-grey: "#8A9BB3"
  alarm-red: "#FF4D4D"
  key-face: "#2A384C"
  key-edge: "#384A63"
  gauge-black: "#0B1018"
  lamp-off: "#34435A"
  wheel-silver: "#9AA3AD"
  sign-red: "#D0021B"
  shield-red: "#C8102E"
  shield-green: "#00843D"
  sign-ink: "#111111"
typography:
  turn:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  speed:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "52px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  gauge:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  trip:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    fontFeature: "tnum"
  card-title:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
  wheel:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    fontFeature: "tnum"
  sign:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    fontFeature: "tnum"
  town:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
  instruction:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1.2
  row:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.25
  body:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.25
  chip:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
  label:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
rounded:
  wheel: "2px"
  shield: "4px"
  gauge: "6px"
  lamp: "9px"
  tag: "10px"
  chip: "12px"
  control: "14px"
  panel: "18px"
  visor: "26px"
  binnacle: "28px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.backlight-amber}"
    textColor: "{colors.cluster}"
    typography: "{typography.instruction}"
    rounded: "{rounded.control}"
    height: "50px"
  button-key:
    backgroundColor: "{colors.key-face}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.control}"
    height: "50px"
    width: "50px"
  button-end:
    backgroundColor: "transparent"
    textColor: "{colors.alarm-red}"
    rounded: "{rounded.control}"
    height: "50px"
  binnacle:
    backgroundColor: "{colors.cluster}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.binnacle}"
  roadbook:
    backgroundColor: "{colors.cluster}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.visor}"
  input-search:
    backgroundColor: "{colors.cluster}"
    textColor: "{colors.dial-white}"
    typography: "{typography.instruction}"
    rounded: "{rounded.panel}"
    padding: "13px 16px"
  chip-route:
    backgroundColor: "{colors.well}"
    textColor: "{colors.dial-white}"
    typography: "{typography.chip}"
    rounded: "{rounded.chip}"
  chip-route-selected:
    backgroundColor: "{colors.well}"
    textColor: "{colors.backlight-amber}"
    rounded: "{rounded.chip}"
  odometer-wheel:
    backgroundColor: "{colors.gauge-black}"
    textColor: "{colors.dial-white}"
    typography: "{typography.wheel}"
    rounded: "{rounded.wheel}"
    width: "18px"
    height: "28px"
  lamp-lit:
    backgroundColor: "{colors.gauge-black}"
    textColor: "{colors.backlight-amber}"
    typography: "{typography.label}"
    rounded: "{rounded.lamp}"
  road-shield-dn:
    backgroundColor: "{colors.shield-red}"
    textColor: "#FFFFFF"
    rounded: "{rounded.shield}"
---

# Design System: Milestone

## Overview

**Creative North Star: "The Night Cluster"**

Milestone is a car's instrument cluster laid over the map. A binnacle is docked to the bottom edge of the screen, a rally roadbook to the top, and between them the map is the windscreen. Everything Milestone draws is a dark, backlit instrument: a big digital speedo beside the limit sign, a rolling odometer with a silver tenths wheel, tell-tale lamps that light up only when something needs you, and keys that press down like physical buttons.

The phone is in a mount, the driver has a second at most, and the light changes from noon sun to a dark mountain road. So the system is built for the glance, not for reading: big condensed numerals, one accent colour with a fixed meaning, controls the size of a thumb, and nothing that moves unless a value changed. Panels stay dark day and night; only the map switches (OpenFreeMap "liberty" by day, the same map recoloured navy from sunset to sunrise where you are, worked out from your position; the iPhone's dark mode decides only until there is a position). The user found the near-black "dark" map too dark, so night stays a blue-grey, never black.

The design was chosen by mixing three explored directions: the Odometer's colours and dashboard, the Roadbook's top card (this turn and the next, with tulip diagrams and "at km" odometer readings), and the Signpost's towns ahead (now the towns marked on the map while you choose a route, and the distance sign beside the speed).

**Key Characteristics:**
- A binnacle docked to the bottom edge, a roadbook docked to the top, the map between them.
- Amber means "read this first"; red means "act now"; road shields keep their real colours.
- Instruments behave like instruments: the speed counts 1 by 1, the odometer wheels roll forward, lamps are dark until lit.
- Thumb-sized keys (50px) that press down, drawn line icons in one 2px stroke.
- Silent: no voice at all. Everything is shown, never spoken; a speed camera close by gets a big on-screen alert instead.

## Colors

A night instrument panel: deep blue-grey metal, one warm backlight, one alarm, and real road-sign colours where Milestone copies a real sign.

### Primary
- **Backlight Amber** (`backlight-amber`): the distance to the next turn, the arrival time, a lit tell-tale lamp, the outside temperature at 3° and below (ice possible), the selected route chip, the Go key, the focus ring and the caret. **Amber Edge** (`amber-edge`) is the pressed-down lip of the Go key only.

### Neutral
- **Cluster** (`cluster`): every panel: the binnacle, the roadbook, search, menus and toasts.
- **Bezel** (`bezel`): panel edges, the dividers between roadbook cells, gauges and list rows, and the dial's empty track.
- **Well** (`well`): inset surfaces such as route chips.
- **Key Face / Key Edge** (`key-face`, `key-edge`): the face and lower lip of physical-looking keys.
- **Gauge Black** (`gauge-black`): the recess behind the odometer wheels and the tell-tale lamps.
- **Lamp Off** (`lamp-off`): an unlit tell-tale, barely visible until it lights up.
- **Wheel Silver** (`wheel-silver`): the shading on the odometer's tenths wheel, which is silver with dark digits, as on a real odometer.
- **Dial White** (`dial-white`): primary text, icons and tulip diagrams.
- **Label Grey** (`label-grey`): units and secondary lines, and the outside temperature above 3°. It passes 4.5:1 on Cluster.

### Alarm
- **Alarm Red** (`alarm-red`): over the speed limit (the speed number turns red), severe incidents (closures, accidents, major jams), the End key.

### Real signs
- **Sign Red** (`sign-red`): the ring of the speed-limit sign (white disc, red ring, black number in **Sign Ink** (`sign-ink`)).
- **Shield Red** (`shield-red`): DN road numbers, the colour Romanian national roads use.
- **Shield Green** (`shield-green`): European E-road numbers. Other road numbers (A, DJ) stay neutral.

### Named Rules
**The One Backlight Rule.** Amber marks the readout the driver needs first in each panel: the turn distance in the roadbook, the arrival time on the trip line. If two amber numbers compete in one panel, one of them is wrong.

**The Alarm Means Act Rule.** Red appears only when the driver should do something: slow down, expect a closure, end the trip. Real sign colours are the one exception, because they copy signs the driver already knows.

## Typography

**Display and body font:** Barlow Semi Condensed (with -apple-system, system-ui)

**Character:** One condensed grotesque with roots in highway signage: narrow enough to fit "Keep left towards Turda" in a roadbook cell, with tabular figures, so changing numbers stay still.

### Hierarchy
- **Turn** (700, 40px, tabular): the distance to the next turn, with its unit at 22px. The largest thing on screen while driving.
- **Speed** (700, 52px, tabular): your speed, beside the limit sign.
- **Gauge** (700, 34px, tabular): the three route-preview gauges (time left, arrival, km to go).
- **Trip** (700, 22px, tabular): the trip line (altitude, time left, arrival, km to go), with Label Grey units ("m", "min", "km").
- **Card Title** (700, 26px): "Time card" at the top of the trip summary.
- **Wheel** (700, 21px, tabular): odometer digits.
- **Sign** (700, 22px, tabular): destination km, summary values, sheet titles.
- **Town** (600, 20px): the road you're on or the next town, and the outside temperature, beside the speed while driving.
- **Instruction** (500, 19px, 1.2): the turn message, the search field, keys.
- **Row** (500, 18px): list rows and summary labels.
- **Body** (500, 17px): default text.
- **Chip** (500, 16px): route chips and the facts line.
- **Label** (500, 15px): units and secondary lines in Label Grey, lowercase. Nothing smaller.

### Named Rules
**The Numbers Lead Rule.** In a gauge, the number is set large and the unit sits small beside or under it ("13.8 km", "3:24" over "h left"), never the other way round and never as an uppercase eyebrow.

## Layout

Phone-only, portrait, built around a mounted iPhone (tested at 390×844 and 375×667).

- **Planning:** search and menu float at the top. The binnacle at the bottom holds the gauges, the facts line (traffic delay, slowdowns, stops, LPG cost, the weather at arrival, the first bad weather on the way in amber, "Low sun in your eyes around 16:20" in amber, and after Arrive by "Leave at 17:19 to be there by 17:30", or in amber how late you'll be), pass and toll-bridge warnings (Fetești–Cernavodă, Giurgeni–Vadu Oii, Giurgiu–Ruse, Calafat–Vidin: what it costs and how to pay) and, on routes that leave Romania, the waiting time now at each border crossing with checks on the way (Serbia, Moldova, Ukraine; the Border Police's live page, re-read every 5 minutes with the traffic), the altitude profile, route chips and the keys.
- **Driving:** the roadbook is docked to the top edge with this turn only. The binnacle is docked to the bottom with, in order: the dial with the road you're on beside it, or the lamps when one is lit; the trip line (odometer, arrival time, km to go); the keys.
- The camera puts you just over halfway down the gap between the two panels, so you can see the road ahead. Map controls sit just above the binnacle (`--card-h`).
- Inside panels the spacing runs 4 / 8 / 12 / 16px.

## Elevation & Depth

Panels sit on the screen edges, so their shadow falls towards the map: `0 -6px 24px #0a0f1a59` under the binnacle, `0 6px 24px #0a0f1a73` under the roadbook and floating panels. Inside, depth comes from recesses (Gauge Black behind the wheels and lamps) and from keys that have a thicker lower lip and drop 2px when pressed.

### Shadow Vocabulary
- **Panel float** (`box-shadow: 0 6px 24px #0a0f1a73`): roadbook, search, sheet, toast.
- **Binnacle** (`box-shadow: 0 -6px 24px #0a0f1a59`): the docked bottom panel.
- **Marker lift** (`box-shadow: 0 2px 6px #0a0f1a80`): incident badges on the map.
- **Lamp glow** (`filter: drop-shadow(0 0 4px)` in the lamp's colour): only on a lit tell-tale icon.

## Shapes

Docked panels are rounded only on the side facing the map: binnacle 28px top corners, roadbook 26px bottom corners. Floating panels use 18px, keys 14px, chips 12px, notes 10px, lamps 9px, the odometer recess 6px, road shields 4px and wheels 2px. The dial, limit sign and incident badges are circles or arcs, because real gauges and road signs are round.

## Components

### Keys
Solid and tactile, sized for a thumb in a moving car.
- **Shape:** 14px radius, 50px tall minimum, 1px Key Edge with a 3px lower lip; pressed: the lip shrinks and the key drops 2px.
- **Primary (Go):** Backlight Amber with Cluster text, Amber Edge lip. One per screen.
- **Tools (save, fuel, places to visit, arrive by, offline):** Key Face, a 24px line icon, 50×50, in a column on the map's left edge just above the binnacle, opposite the locate button, with the floating-panel shadow. Shown only with a route open: save, arrive by and offline before Go, fuel in both. Arrive by asks for a time and TomTom says when to leave for it, with the traffic it expects then and your pace on top.
- **Re-centre:** a key in the binnacle row, beside End, after you drag the map while driving; the camera also comes back by itself 10 s after the last touch.
- **End:** transparent with an Alarm Red edge and text.
- **Focus:** 2px amber outline, offset 2px.

### Roadbook (signature)
A rally roadbook docked at the top: a grid of cells split by Bezel lines.
- **This turn:** distance in Turn amber with a smaller unit; "at km 38.7" underneath (the odometer reading where the turn comes); a tulip diagram; the instruction with road shields.
- **Lanes:** in the last 1.5 km before a junction with lane data, the lanes appear under this turn, left to right, split by dashed Bezel lines like road markings. Lanes to use are Dial White arrows; the others are Label Grey at 45%.
- **Tulip:** you enter from the dot at the bottom and leave along the arrow. Turns show the road you leave as a faint stub, roundabouts a ring, U-turns a hook, arrival an amber ring.

### Speed (signature)
A big number (52px, Dial White, Alarm Red with "+12 km/h" under it when more than 5 km/h over), with the limit sign beside it, like a car's digital speedo; no arc. The number counts 1 by 1 to each new GPS speed (900ms; instant under reduced motion). Where TomTom has no sign for the road, the sign shows Romania's default (motorway 130, in town 50, elsewhere 90) at 70% opacity, so an estimate never passes for a real sign. The rest of the row shows the road you're on (Town weight, 20px, up to 2 lines; "Str." and "Bd." shortened as on Romanian signs; its DN, DJ or E number as a shield), named at the last turn you passed. Out of town (outside TomTom's urban sections) it reads like a distance sign instead: the next town on the route with 7000+ people and its km ("Turda 17 km", km in Label Grey), still with the road's shields. At the right, the outside temperature where you are (Open-Meteo's forecast along the route, for when you're there, in Label Grey), turning amber with a snowflake at 3° and below, where a car warns of possible ice. Below zero it takes a real minus sign a thin space from the number ("− 4°"), since Barlow's hyphen sits on the digit. When a tell-tale lamp lights, the lamps take the place of the whole line. Average speed is not on the panel: the time card at the end gives it per stage and for the whole trip. Altitude sits in the bottom row, next to the odometer.

### Odometer
Five wheels in a Gauge Black recess: four km digits on black wheels, then the tenths on a silver wheel. Wheels roll forward when a digit changes (0.5s ease-out; off under reduced motion). The same odometer opens the trip summary.

### Map and route line
- **Route line:** a road painted on the map: a Route Blue (#3D7EFF) core inside a dark navy edge (#0A2259, 3px each side), widening with zoom (about 5px at z8, 8.5 at z13, 16 at z16, 30 at z19) so it's the boldest thing on the map. It lies over every road, bridge and building but under street names and road-number signs, so a sign on the route stays readable. Traffic delays paint the core in their colours over the same edge. Alternatives are thinner, grey (#9AA8BD) with a slate edge, and tappable.
- **Behind you:** the part of the route already driven turns grey (#7D8AA3) under the car, so the line ahead is the only blue.
- **Night map:** the same detailed OpenFreeMap "liberty" map as by day (buildings, house numbers, landmark labels), recoloured into the cluster's navy (nightStyle in route.js): ground #232C3E, water #172030, roads ranked like the day map (motorways #7484A8 brightest, minor streets #465169) on dark edges, light labels on dark halos, no relief shading. About as bright as the old "fiord", never near-black.
- **While driving:** shops and other points of interest are hidden and buildings lie flat, so roads and the route stand out.

### Places to visit
The castle key lists places worth a stop within 10 km of you, nearest first, from TomTom (the app's own key): castles, forts, caves, amusement and water parks, zoos, viewpoints, natural attractions, monasteries, shooting ranges. TomTom's category numbers are looked up by name once (poiCategories) and kept. Each row says what it is, how far, and whether it's open; a tap opens its place sheet.

### Place sheet
For a place to visit, or any place the map shows (shops, cafés, guesthouses: tap its icon, with a finger-sized 32px area): whether it's open now ("Open now, until 18:00", "Closed, opens Mon 09:00"), its hours for the next seven days, one per line, then Directions (a new route there), Add as a stop (with a route open) and Call when TomTom has a phone number. Hours and phone come from TomTom, matched by name within 400 m. Map places aren't tappable while driving (they're hidden then).

### Your car and smooth follow
While driving, you are a small 3D-rendered car (car-turns.webp: the car turned on the spot every 5°, 72 pictures at 3×, 32px wide straight ahead; turning, it shows the frame for its angle to the screen and turns the picture only the last ±2.5°, so it turns on the road instead of leaning over): a white hatchback seen from behind and above at the map camera's 40° angle, with dark windows and red tail lights. It stands upright facing the camera; while following, the map turns so it always drives up the screen, and when the map is turned by hand it rotates to its real heading. The model is kiln code (art/car.kx.js, render steps at its end), rendered in Blender with a transparent background (the GPS dot is hidden). It glides every frame like Google Maps: each GPS fix is placed onto the route line, and the arrow drives along it at a steady speed like a real car: a fix only sets that speed (the GPS speed, plus whatever closes the gap to the fix over 2 s), and speed changes ease in. GPS wobble makes it speed up or ease off slightly, never jump or roll backwards. With no fix for 3 s (a tunnel) it eases to a stop rather than guess. At a junction the car rounds the corner like a real one: its place is the route line averaged over a few metres either side (6 m, more at speed), so it cuts a sharp kink by at most about 1.5 m and its nose always points along its path; the map turns after it, a little slower. Its speed changes no faster than a car's (4 m/s² up, 6 down), so a GPS fix that cuts a corner can't make it surge. Joining or leaving the line (within 25 m, past 50 m: in between it stays as it was), a new route, or a correction off the route is a 0.6 s glide, never a jump (fresh traffic every 5 min swaps the route under the car without it pausing); off the route it carries on along the GPS heading between fixes. The camera eases onto the car when it starts following (Re-centre), jumps only from far away (Go from the overview), and eases when the panels change height. Junctions: from about 10 s before the next turn (at least 150 m) until 25 m past it, the camera zooms in a step (+1, at most 17.5) and then eases back out. The base zoom follows the car's smoothed speed (16.5 at 36 km/h and under, 15 at 79 km/h and over), never jumping between levels. The camera turns with the road under the car, not the GPS compass. Off the route it glides to the raw GPS position. A finger on the map pauses the camera; a drag stops it following until Re-centre, or 10 s after the last touch. While driving, buildings lie flat (no 3D): they cost the most to draw on a tilted map and hide the road ahead. Stopped at lights or parked, nothing on the map moves, so it isn't redrawn at all (battery and heat in a mount).

### Tap areas
Everything tappable is at least 50px for a finger in a moving car: the side keys and the locate key share one 50px keycap. Map incident markers (34px) and the lamps (30px tall) keep their look but carry an invisible tap area (52px and 46px) through a ::before.

### Tell-tale lamps
Invisible until lit, like a car's warning lights; each shows an icon, what it is and a distance ("Fog 25.1 km", "Camera 1.2 km"), and a tap says more.
- **No GPS:** a crossed-out target and "No GPS" after 12 s without a position while driving; the speed shows "–". Always first, so it keeps its words.
- **Traffic:** amber (red if severe) within 10 km of an incident, with the incident's icon.
- **Speed camera:** within 1.5 km of a fixed camera on the route (OpenStreetMap data). Closer (20 s away, at least 300 m) the lamp gives way to the camera alert.
- **Weather:** rain, snow, fog or thunderstorm icon when the forecast for the road you'll reach within ~30 minutes is bad.
- **Rail:** a train front within 800 m of a level crossing on the route (OpenStreetMap, active lines only). Most Romanian crossings have no barrier; a tap says "no barrier or lights", "lights but no barrier" or "with a barrier" where OpenStreetMap knows (about 1 in 8).
- **Low sun:** a sun on the horizon within 10 km of where the road heads, for 1 km or more, within 25° of a sun under 15° ("now" while it does). Worked out from the time and the road, so hills and clouds that hide the sun aren't known.
- **Last LPG:** the fuel pump within 10 km of the last LPG station before 60 km or more of route without one (to the next station or the end); a tap gives the gap and the brand. Only for a car with LPG use set, on routes over 60 km; the stations are looked up along the whole route at Go.
- **Break:** a cup with the driving time ("2:05") after 2 hours without a 10-minute stop.
The lamps have the row beside the speed, so all of them show together; when the row fills, the farthest lamps drop their word first, then their distance too (the nearest keeps its distance).

### Camera alert

A Cluster panel under the roadbook, in the faster-route offer's place (the offer sits on top if both show): a 44px camera icon, "Speed camera" in Ink, the distance in 40px amber numbers (the turn distance size) ("here" within 30 m), and the camera's limit sign (58px, the dial's sign enlarged; the road's limit when the camera has none). A 2px amber border that pulses three times as it appears (not with reduced motion). Red border, icon and distance while you are more than 5 km/h over the limit, the dial's leeway. Silent, gone 30 m past the camera.

### Altitude profile
On the route preview: a filled Label Grey silhouette of the route's height with the highest point beside it, hidden on routes with less than 100 m of climb. While driving the silhouette is gone, to give the map room; the current altitude (read from the same profile) sits in the trip line next to the odometer, as a mountain icon and a plain number, "427 m".

### Trip line
The odometer and the altitude on the left; the time left (white, "16 min" or "1:05 h"), the arrival time in amber and the km to go on the right. When a long mountain trip overflows a small phone, the altitude drops its icon and unit, then gives way; time left and arrival always stay. Times left and arrival times (here, the gauges and the route chips) use your own pace: the middle of how long your last 20 trips without stops really took against TomTom's time at Go, from 5 such trips on, never more than 15% either way. The destination's name was dropped to give the odometer this row and the map another line (the search field and the roadbook's arrival already name it). The towns ahead were dropped before that, for the same reason.

### Route chips
Well fill, 1.5px Bezel edge, time over km; selected has an amber edge and amber time.

The towns the chosen route goes through are marked on the map itself while you choose: a white dot with a navy ring and the name in white Noto Sans Bold on a navy halo, for up to the 12 biggest (towns within 1.5 km of the line, not where it starts or ends, ranked by population from data/towns.json: GeoNames name, lat, lon, population). They're drawn above the map's own labels, the biggest winning where they overlap, and go away when you press Go.

### Inputs / Fields
- **Search:** a Cluster panel, Dial White 19px text, Label Grey placeholder "Where to?", amber caret, a Label Grey line × to clear.

### Sheets (menu, fuel, trips, trip summary)
A Cluster dialog with list rows divided by Bezel. The menu holds Trips, Car (LPG and petrol use, for trip costs), Record my drives, Send recorded drives (the last 10, each its own file), Back up (all trips and settings to a file, with the date of the last one; a weekly reminder toast once there are trips and no backup for 14 days), Restore a backup, Rovinietă (the day it runs out; tapping Go in its last 3 days or after shows a reminder), Debug (which also shows the error log) and the TomTom key. The time card of a trip has "Where you parked": where the car stopped on arriving (or where End was tapped), shown on the map as an amber P pin until the next Go. Arrival counts at the end of the route or within 150 m of the place (car parks), and the time card ends when you stopped there, not when End is tapped; once arrived, driving on past the end of the route never says "Rerouting". A drive Safari interrupts is saved; on reopening, a "Drive in progress" sheet offers Continue to the destination or End it (keeps the trip and shows its time card). Debug pretends the phone is at the map centre and drives the route by itself (1×, 4× or 16× the speed limit, as a time-lapse: a fix per pretend second and the clock and car motion sped up to match, so corners look as they will on the road; pause, wrong turn); its position is an amber dot with a Cluster ring, and while it runs a play-icon button in the driving row reopens it, since the menu is hidden while driving. Pretend drives show the time card but are not kept. The fuel list marks the cheapest LPG with a small amber "cheapest LPG". Trips opens with a map of Romania's 42 counties, visited ones filled amber, with the roads you've driven drawn on it in Dial White, and a "Your roads on the map" row that draws them on the real map in amber with a navy edge (like the route line, thinner) until you pick a route or tap "Hide your roads". Roads are kept from Dec 2026 on (a point every 150 m). Tapping a trip reopens its time card.

### Time card (signature)
The end-of-trip summary, laid out like a rally time card in the cluster's own colours: a Cluster dialog titled "Time card" with the route and day under it in Label Grey. A table of stages (a stage ends at each stop on the route and at every break of 10 minutes or more, named after the nearest town) runs edge to edge, ruled with 2px Label Grey lines at the header and Total and 1px Bezel lines between rows; the km column is bold 20px. If you arrived, an amber rubber stamp, rotated -8 degrees in the top corner, says how early or late you were against the first estimate; it is the card's one amber value. Top speed, highest point, the trip's LPG cost and the counties sit in one Label Grey line under the table.

### Incident info bubble
Tapping an incident badge on the map, or the lit traffic lamp, gives its details: how far ahead, how bad, how long, how much time it adds, and how fast traffic moves there. The bubble is a Cluster panel with a 14px radius and an icon title, red for severe incidents.

### Icons
One drawn set in `index.html`: a 24px grid, 2px round strokes and no fills, except the saved star, which fills amber. No emoji and no unicode symbols stand in for icons.

## Do's and Don'ts

### Do:
- **Do** dock the two driving panels to the screen edges and keep the map between them.
- **Do** give each panel one amber readout, the one the driver needs first.
- **Do** make every tappable control at least 50px tall, with its action as its label or aria-label ("Find fuel", "Save this place").
- **Do** use tabular numerals for anything that changes while driving.
- **Do** keep lamps dark until they mean something.
- **Do** screenshot every UI change at 390×844 and 375×667, in light and dark, before shipping.

### Don't:
- **Don't** add speech or sounds. The user took the voice out; warnings are on screen only.
- **Don't** use a near-black night map (OpenFreeMap "dark"). The user found it too dark; the night map stays about as bright as "fiord".
- **Don't** use emoji or unicode characters as icons.
- **Don't** colour anything red that doesn't ask the driver to act, apart from copied real signs.
- **Don't** set panel or button text below 15px. It has to read at arm's length on a mount.
- **Don't** set a display style on an element that also uses `hidden` without the global `[hidden] { display: none !important }` rule. That bug once covered the search bar.
