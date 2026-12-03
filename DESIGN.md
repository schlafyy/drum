---
name: Drum
description: A personal navigation app for driving in Romania, read at a glance from a phone in a car mount.
colors:
  cluster: "#1A2433"
  bezel: "#2C3A4F"
  well: "#223044"
  backlight-amber: "#FFB020"
  dial-white: "#EEF2F6"
  label-grey: "#8A9BB3"
  alarm-red: "#FF4D4D"
  sign-red: "#D0021B"
typography:
  readout-xl:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  readout:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  instruction:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    lineHeight: 1.2
  body:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.25
  label:
    fontFamily: "Barlow Semi Condensed, -apple-system, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
rounded:
  tag: "10px"
  chip: "12px"
  control: "14px"
  panel: "18px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.backlight-amber}"
    textColor: "{colors.cluster}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "50px"
  button-quiet:
    backgroundColor: "{colors.well}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.control}"
    height: "50px"
    width: "50px"
  button-end:
    backgroundColor: "transparent"
    textColor: "{colors.alarm-red}"
    rounded: "{rounded.control}"
    height: "50px"
  panel:
    backgroundColor: "{colors.cluster}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.panel}"
  input-search:
    backgroundColor: "{colors.cluster}"
    textColor: "{colors.dial-white}"
    typography: "{typography.body}"
    rounded: "{rounded.panel}"
    padding: "13px 16px"
  chip-route:
    backgroundColor: "{colors.well}"
    textColor: "{colors.dial-white}"
    rounded: "{rounded.chip}"
    padding: "6px 4px"
  chip-route-selected:
    backgroundColor: "{colors.well}"
    textColor: "{colors.backlight-amber}"
    rounded: "{rounded.chip}"
---

# Design System: Drum

## Overview

**Creative North Star: "The Night Cluster"**

Drum is a car's instrument cluster laid over the map. Every surface Drum draws is a dark, backlit panel, and the numbers that matter (distance to the next turn, time left, the speed you're doing) glow amber like dashboard readouts. The map is the windscreen: it stays bright and gets the space, and the panels sit on its edges the way a cluster sits under the glass.

The phone is in a mount, the driver has a second at most, and the light changes from noon sun to a dark mountain road. So the system is built for the glance, not for reading: big condensed numerals, one accent colour with a fixed meaning, controls the size of a thumb, and nothing that animates for its own sake. Panels stay dark day and night; only the map switches (OpenFreeMap "liberty" by day, "fiord" when the iPhone is in dark mode). The user found the near-black "dark" map too dark, so dark stays a blue-grey, never black.

Controls feel solid and tactile, like physical car buttons: big, chunky, easy to hit with a thumb while driving.

**Key Characteristics:**
- Dark backlit panels over a bright map, the same day and night.
- Amber means "read this number"; red means "act now"; nothing else is coloured.
- Condensed, tabular numerals that don't jitter as they change.
- Thumb-sized controls (50px), drawn line icons in one 2px stroke.
- The voice gives directions; everything else is shown, not spoken.

## Colors

A night instrument panel: deep blue-grey metal, one warm backlight, one alarm.

### Primary
- **Backlight Amber** (`backlight-amber`): the numbers that matter and nothing else. The next-turn distance, the time-left gauge, a traffic delay, the selected route choice, the Go button, the focus ring and the text caret.

### Neutral
- **Cluster** (`cluster`): every panel Drum draws, including search, the route card, the turn banner, the speed ring, menus and toasts.
- **Bezel** (`bezel`): panel edges, dividers between gauges and list rows, outlines of quiet controls.
- **Well** (`well`): inset surfaces inside a panel, such as quiet buttons and route chips.
- **Dial White** (`dial-white`): primary text and icons.
- **Label Grey** (`label-grey`): units and secondary lines ("h left", "km to go", addresses). It passes 4.5:1 on Cluster.

### Alarm
- **Alarm Red** (`alarm-red`): over the speed limit, severe incidents (closures, accidents, major jams), the End control.
- **Sign Red** (`sign-red`): only the ring of the speed-limit sign, which copies the real Romanian road sign (white disc, red ring, black number).

### Named Rules
**The One Backlight Rule.** Amber marks the single most important number in each panel. If two things in one panel are amber, one of them is wrong.

**The Alarm Means Act Rule.** Red appears only when the driver should do something: slow down, expect a closure, end the trip. It is never decoration.

## Typography

**Display Font:** Barlow Semi Condensed (with -apple-system, system-ui)
**Body Font:** Barlow Semi Condensed

**Character:** One condensed grotesque with roots in highway signage: narrow enough to fit "Turn right onto Calea Turzii" on one line, and with tabular figures, so changing numbers stay still.

### Hierarchy
- **Readout XL** (700, 46px, line-height 1, tabular): the distance to the next turn. The largest thing on screen while driving.
- **Readout** (700, 34px, line-height 1, tabular): the three card gauges (time left, arrival, km to go).
- **Instruction** (500, 20px, 1.2): the turn message under the distance.
- **Body** (500, 17–19px, 1.25): place names, list rows, buttons, the search field.
- **Label** (500, 15px): units and secondary lines in Label Grey, lowercase.

### Named Rules
**The Numbers Lead Rule.** In a gauge, the number is set large and the unit sits small underneath ("3:24" over "h left"), never the other way round and never as an uppercase eyebrow.

## Layout

Phone-only, portrait, built around a mounted iPhone (tested at 390×844 and 375×667).

- The map fills the screen. Panels float 10px from the edges and respect the safe areas.
- **Top:** the search field and menu button while planning; the turn banner while driving.
- **Top left, below the banner:** the speed ring while driving.
- **Bottom:** the route card with the gauges, facts, route choices and one row of controls.
- Inside panels the spacing runs 4 / 8 / 12 / 16px. Related items sit close together, and groups are separated by 10–12px.
- The control row is one line: a wide primary action (Go), square 50px tools, and End. While driving it becomes Re-centre (only after you drag the map), Voice, Fuel and End.

## Elevation & Depth

Panels float on the map with one soft, offset shadow, and with tonal layering inside them: Well sits darker inside Cluster, and Bezel draws the edges. There is no stack of elevations, because everything Drum draws sits on one level above the map.

### Shadow Vocabulary
- **Panel float** (`box-shadow: 0 6px 24px #0a0f1a73`): every panel.
- **Marker lift** (`box-shadow: 0 2px 6px #0a0f1a80`): incident badges on the map.

## Shapes

Softly rounded rectangles, rounder at the outside and tighter inside: panels 18px, controls 14px, chips 12px, inline notes 10px. The speed ring and incident badges are full circles, because real gauges and road signs are round. Borders are 1px Bezel. A selected route choice gets a 1.5px amber edge.

## Components

### Buttons
Solid and tactile, sized for a thumb in a moving car.
- **Shape:** 14px radius, 50px tall minimum.
- **Primary (Go):** a solid Backlight Amber fill with Cluster-coloured text, weight 700. Only one primary button is on screen at a time.
- **Quiet tools (save, fuel, offline, voice, re-centre):** Well fill, 1px Bezel edge, a 24px line icon, 50×50.
- **End:** transparent, with an Alarm Red edge and text.
- **Focus:** a 2px amber outline, offset 2px.

### Route chips
- **Style:** Well fill, 1.5px Bezel edge, the time on top in weight 700 and the km below in Label Grey.
- **Selected:** amber edge and amber time.

### Inputs / Fields
- **Search:** a Cluster panel, Dial White text 19px, Label Grey placeholder "Where to?". The caret is amber, and the clear button is a Label Grey line ×.
- **Focus:** a 2px amber outline.

### Lists (search results, saved and recent places, fuel, trips)
- Rows separated by 1px Bezel, a name in Body over a Label Grey line. Optional leading icon in Label Grey (star for saved, clock for recent). An optional trailing action in amber ("Stop", ×).
- **Empty:** a single row saying what happened and what to try ("Nothing found for “x”" over "Check the spelling, or add the town name").

### Turn banner (signature)
A wide Cluster panel at the top: a 56px solid Dial White arrow rotated to the manoeuvre (0° straight, ±45° bear, ±90° turn, ±135° sharp, 180° U-turn), the distance in Readout XL amber, and the instruction underneath.

### Speed ring (signature)
A 76px Cluster disc with your speed in Readout and "km/h" in Label, and the real limit sign (white disc, Sign Red ring) clipped to its top right. Over the limit by more than 5 km/h, the ring edge and the number turn Alarm Red. Nothing is spoken.

### Incident badges
30px circles on the route with an 18px line icon (car for a jam, cone for roadworks, minus-disc for a closure, triangle for anything else). Amber for slowdowns; Alarm Red for closures, accidents and major jams.

### Icons
One drawn set in `index.html`: a 24px grid, 2px round strokes and no fills, except the saved star, which fills amber. No emoji and no unicode symbols stand in for icons.

## Do's and Don'ts

### Do:
- **Do** keep every panel on Cluster (#1A2433) with Bezel edges, day and night.
- **Do** give each panel exactly one amber number, the one the driver needs first.
- **Do** make every tappable control at least 50px tall, with its action as its label or aria-label ("Find fuel", "Save this place").
- **Do** use tabular numerals for anything that changes while driving.
- **Do** draw any new icon in the sprite on the 24px grid with a 2px round stroke.
- **Do** screenshot every UI change at 390×844 and 375×667, in light and dark, before shipping.

### Don't:
- **Don't** speak anything except directions and "Rerouting". The user asked for a quiet voice.
- **Don't** use the near-black "dark" map style. The user found it too dark, so night is "fiord".
- **Don't** use emoji or unicode characters as icons.
- **Don't** colour anything red that doesn't ask the driver to act.
- **Don't** set panel or button text below 15px. It has to read at arm's length on a mount.
- **Don't** set a display style on an element that also uses `hidden` without the global `[hidden] { display: none !important }` rule. That bug once covered the search bar.
