# Electricity price dashboard for Home Assistant

**Version 1.2.0** · released 23/12-2026

A custom card for [Home Assistant](https://www.home-assistant.io/) that shows the electricity price
now, a chart from past to forecast, and the cheap and peak periods ahead.

Prices are **total prices** (spot + tariffs + taxes + VAT) for Denmark, from the
[Strømligning](https://github.com/MTrab/stromligning) integration.

> [!IMPORTANT]
> **The card alone is not enough.** It only displays sensors, and all calculations are made in Home
> Assistant. Before the card can show anything, you need:
> 1. the **Strømligning** integration (from Marketplace/HACS), with its entities renamed to
>    `sensor.electricity_price_*`
> 2. the **template sensors** from
>    [`ha_config/templates/electricity_price.yaml`](https://github.com/A-E-M-Wiz/SmartHome_ElectricityPriceDashboard/blob/main/ha_config/templates/electricity_price.yaml)
> 3. the **two number helpers** described in
>    [`template_sensors.md`](https://github.com/A-E-M-Wiz/SmartHome_ElectricityPriceDashboard/blob/main/dashboards/electricity_price/template_sensors.md)
>
> See [Installation](#installation) below. If something is missing, the card lists the entities it
> cannot find.

| Desktop | Mobile |
|---|---|
| ![Desktop view](https://raw.githubusercontent.com/A-E-M-Wiz/SmartHome_ElectricityPriceDashboard/main/docs/screenshots/electricity-card-desktop.png) | ![Mobile view](https://raw.githubusercontent.com/A-E-M-Wiz/SmartHome_ElectricityPriceDashboard/main/docs/screenshots/electricity-card-mobile.png) |

---

## Features

### Price right now
- Current price, with a level badge (**cheap**, **normal** or **expensive**) and the
  difference from today's average in %.
- Next hour, plus the lowest and highest known hour in the next 24 hours. Until tomorrow's prices are
  published, fewer hours are known, and the label shows how many (e.g. *18 h low*).

### Price chart: history, current and forecast
- **Past 24 h**: recorded prices (grey bars).
- **Known prices**: everything that has been published, typically until midnight, or until
  midnight tomorrow after ~13:00 (solid bars).
- **Forecast**: the next 24 forecast hours after the last published price (dashed bars,
  marked *FORECAST*). These prices can change.
- Bars are coloured by price level, a dashed line shows the average of each day, and a *NOW* marker
  shows the current hour.

### 15-minute prices, shown as hours
Danish electricity prices are set per **15 minutes**, while the forecast is per hour. To keep the
dashboard easy to read, it shows **hours**:

- **Hourly price** = the simple average of the four 15-minute prices in that hour. This applies to
  the chart bars (past and known prices), *Next hour*, *24 h low / high*, the cheap and peak
  periods and the best 3 hours, which always cover whole hours.
- **Forecast hours** are used as they are.
- The **price right now** is the current 15-minute price, so it can differ slightly from the bar
  for the current hour.
- The **dishwasher** is calculated on the 15-minute prices, so its best start can be at a quarter
  hour, e.g. 02:15.

### Cheap period and peak period
Every hour gets a level, relative to the **average price of its own calendar day**:

| Level | Rule (default) | Colour |
|---|---|---|
| Cheap | price ≤ 90 % of the average | green |
| Normal | in between | violet |
| Expensive | price ≥ 110 % of the average | orange |

From these levels the dashboard finds:

- **Peak period**: for each day, it starts at that day's most expensive hour and extends to both
  sides as long as the hours are *expensive*. It is the block of orange bars around the day's peak.
  The tile shows the current or next peak, and during a peak it also shows when the next one
  starts. Expensive hours outside the block, e.g. in the morning, are orange but not part of the peak.
- **Cheap period**: the block of green bars around the **best 3 hours**, which are the 3 cheapest hours
  in a row between two peaks. If those hours are not *cheap*, there is no cheap period (*None*). On a
  day without expensive hours, the day's most expensive hour separates the two sides instead.

**The periods stay put.** They only use published prices, never the forecast, and they do not move
with the clock: best 3 hours stays the same until the 3 hours are over. If the next one depends on
tomorrow's prices, the tile says *Waiting for tomorrow's prices* (published around 13:00).

Because each day has its own average, a bar can change colour at midnight although the price is
almost the same.

**Changing the definition:** the thresholds are set at the top of
[`ha_config/templates/electricity_price.yaml`](ha_config/templates/electricity_price.yaml):

```yaml
cheap_factor: 0.9          # hour is "cheap" at or below 90 % of that day's average
expensive_factor: 1.1      # hour is "expensive" at or above 110 % of that day's average
```

After editing, reload the template entities (**Developer tools → YAML → Template entities**).
The colours, levels and periods all change together.

### Dishwasher
Shows the cheapest time to start the dishwasher within the known prices (up to 24 hours ahead), the
cost now versus at the best start, and the saving. It is based on two adjustable helpers: energy per run (kWh) and
program duration (minutes).

It is mostly a simple gimmick that shows what the price data can be used for, and the tile is
part of the card, so its sensors and helpers are required. To remove it, delete the dishwasher
tile and its four `dishwasher_*` keys from the card file, then the dishwasher helpers and sensors.

### Now vs. next 24 h
A gauge showing where the current price sits between the cheapest and the most expensive hour of
the known prices in the next 24 hours.

## Designed for: PC, tablet and phone

The layout adapts to the **width of the card**, not the device, so it also works in narrow columns.

- **Wide** (card ≥ 900 px, configurable with `wide_breakpoint`): one combined chart with past,
  known prices and forecast side by side.
- **Narrow** (phone, tablet in portrait): the chart is replaced by a chart with buttons,
  **Past 24 h · Next N h · Forecast**, that shows one part at a time. If the bars get too narrow,
  the chart scrolls sideways.
- The four tiles sit in one row on wide cards, and in a 2 × 2 grid below about 760 px, with the
  cheap and peak periods first.

## Use case: price-based heating

Besides giving a quick overview, the cheap and peak periods are ordinary Home Assistant sensors,
so they can be used by automations. One example is heating: heat during the *cheap period* and
avoid the *peak period*, or avoid all *expensive* hours. Heating control is **not part of this project**, but the sensors are
designed so that the dashboard and an automation can use exactly the same data.

For heating control, see
[SmartHome_WavinAHC9000](https://github.com/A-E-M-Wiz/SmartHome_WavinAHC9000).

---

## Tech stack

| Part | Technology |
|---|---|
| Card | Vanilla JavaScript **Web Component** (Custom Elements + Shadow DOM). One self-contained file: no framework, no build step, no external libraries, fonts or CDNs, so it works without internet. |
| Chart | Hand-drawn **SVG** bar chart. |
| Responsive layout | **CSS container queries** and a `ResizeObserver` (the layout follows the card width). |
| History | Home Assistant WebSocket API (`history/history_during_period`) for the grey past bars. |
| Logic | **Trigger-based template sensors** (Jinja2, YAML). They recalculate every minute and whenever the prices change. |
| Helpers | Two `input_number` helpers (dishwasher). |
| Data source | [Strømligning](https://github.com/MTrab/stromligning) custom integration (installed via HACS): total prices and forecast. |

**Design principle: the logic lives in Home Assistant.** Every average, level, period and
recommendation is calculated by template sensors. The card only displays entity states and
attributes. This means:

- automations can use exactly the same numbers as the dashboard
- if the card breaks, all data is still available in Home Assistant and can be shown with
  built-in cards
- the definitions can be changed in one YAML file without touching the card

### Data and storage

The project has **no database of its own**, and the card stores nothing. All data lives in
Home Assistant:

- **Current values**: the known prices and the forecast come directly from the Strømligning
  sensors, and the calculated values from the template sensors. The card reads their current state
  and attributes.
- **History**: Home Assistant's built-in [recorder](https://www.home-assistant.io/integrations/recorder/)
  saves every state change of every entity in its database (`home-assistant_v2.db`), by default for
  **10 days**. The grey *past 24 h* bars are read from this history (the current price sensor).
- **Long-term statistics**: sensors with a `state_class` (e.g. the current price, today's
  average, 24 h low and high and the dishwasher costs) also get hourly statistics, which Home
  Assistant keeps indefinitely. They take up very little space and can be used in the built-in
  *History* and *Statistics graph* cards.

Some sensors carry price lists as attributes (e.g. the outlook and level sensors), so they add a
little to the database. In practice it stays small. If you want to keep it as small as possible,
you can exclude these sensors from the recorder. The dashboard only needs their current state,
not their history.

### Development

The project was developed with [Claude Code](https://claude.com/claude-code), connected to Home
Assistant through its MCP server.

> [!NOTE]
> All code in this repository was written by Claude Code. It has been tested in a running Home
> Assistant installation.

---

## Repository layout

| File | What it is |
|---|---|
| [`dist/hulen-electricity-card.js`](dist/hulen-electricity-card.js) | The custom card |
| [`hacs.json`](hacs.json) | Lets Marketplace/HACS install the card from this repository |
| [`ha_config/templates/electricity_price.yaml`](ha_config/templates/electricity_price.yaml) | Template sensors with all calculations |
| [`dashboards/electricity_price/dashboard.yaml`](dashboards/electricity_price/dashboard.yaml) | Dashboard configuration with the card |
| [`dashboards/electricity_price/template_sensors.md`](dashboards/electricity_price/template_sensors.md) | Number helpers and sensors for automations |

## Installation

You can install it manually, or let Claude Code do it. Both need the prerequisites below.

### Prerequisites
- Home Assistant (developed and tested on 2026.12).
- The **Strømligning** integration, installed via HACS and set up for your price area.

### Option A: install with Claude Code
This repository was built with [Claude Code](https://claude.com/claude-code), so Claude Code can
also install it. In addition to the prerequisites, you need:

- Claude Code, started in a clone of this repository
- Claude Code connected to your Home Assistant through an MCP server (for example Home Assistant's
  [Model Context Protocol Server](https://www.home-assistant.io/integrations/mcp_server/)
  integration), so it can read entities and reload configuration
- file access to `/config` from your PC (for example the *Samba share* add-on), so it can copy
  the files
- a few steps done by you in Home Assistant (depending on what your MCP server allows). For
  example, creating the number helpers and adding the dashboard resource. Claude Code tells you what
  to do.

Ask Claude Code to install the dashboard by following this README.

### Option B: manual installation
You need a way to edit files in `/config`, e.g. the *File editor* or *Samba share* add-on.

#### 1. Entity IDs
This setup expects these Strømligning entity IDs:

| Used as | Entity ID |
|---|---|
| Current total price | `sensor.electricity_price_current_price_vat` |
| Known prices (`raw_today`, `raw_tomorrow`) | `sensor.electricity_price_daily_prices` |
| Forecast (`prices`) | `sensor.electricity_price_forecasts_vat` |

These are **not** the default names. By default the Strømligning device is called *Strømligning*,
so its entity IDs start with `sensor.stromligning_` (for example
`sensor.stromligning_current_price_vat`). We renamed the device to *Electricity price*,
so that all electricity price entities share the same `electricity_price_` prefix: the ones from
the integration and our own calculated sensors. This also keeps the names independent of the data
provider.

To use the files as they are, do the same: open the Strømligning device
(**Settings → Devices & services → Strømligning**), rename it to *Electricity price* and accept
renaming the entity IDs. Alternatively, keep the default names and search and replace the IDs in
`electricity_price.yaml`.

#### 2. Template sensors
1. Copy `ha_config/templates/electricity_price.yaml` to `/config/templates/electricity_price.yaml`.
2. Add this line to `/config/configuration.yaml`, if you don't already load a templates folder:
   ```yaml
   template: !include_dir_merge_list templates
   ```
3. Check the configuration (**Developer tools → YAML → Check configuration**), then restart Home
   Assistant. For later changes, reloading *Template entities* is enough.

#### 3. Number helpers
Create the 2 number helpers (dishwasher energy per run and program duration) described in
[`dashboards/electricity_price/template_sensors.md`](dashboards/electricity_price/template_sensors.md)
(**Settings → Devices & services → Helpers → Number**).

#### 4. The card
Recommended: install it from **Settings → Marketplace → Add from a GitHub link** (in HACS:
**⋮ → Custom repositories**) with this repository's URL and type **Dashboard**, then download it.
Marketplace adds the dashboard resource and shows new versions as updates.

Manual alternative:
1. Copy `dist/hulen-electricity-card.js` to `/config/www/`.
2. Add a dashboard resource (**Settings → Dashboards → ⋮ → Resources**):
   - URL: `/local/hulen-electricity-card.js?v=1.2.0`
   - Type: *JavaScript module*

#### 5. The dashboard
Create a new dashboard, open **⋮ → Raw configuration editor**, and paste
[`dashboard.yaml`](dashboards/electricity_price/dashboard.yaml).
It is a panel view with a single card. To add the card to an existing dashboard instead, use the
`custom:hulen-electricity-card` block from that file in a *Manual* card.

### Card options

The card is configured in [`dashboard.yaml`](dashboards/electricity_price/dashboard.yaml).
It needs the `entities:` list. The other options are optional and have sensible defaults:

| Option | Default | What it does |
|---|---|---|
| `area_label` | *(none)* | Text in the header chip, e.g. `DK2` (set in `dashboard.yaml`) |
| `decimal` | `","` | Decimal separator, e.g. `"."` for 2.66 |
| `wide_breakpoint` | `900` | Card width in px from which the combined chart is shown |

Every entity must be set in the card configuration, because there are no hard-coded entity IDs.
If a key is missing, the card raises an error. If an entity does not exist, the card lists which
one.

## Troubleshooting

- **"Entity not found"**: check that the template sensors and helpers exist, and that the entity
  IDs in the card configuration match.
- **"Price data is unavailable"**: the Strømligning integration has no prices right now. This is
  expected for a short while after a Home Assistant restart, and when there is no internet
  connection, since the prices come from an online service. The card recovers by itself when the
  prices are back. If it persists, check the integration in *Settings → Devices & services*.
- **No or few past bars**: the past 24 h bars come from the recorder history of the current price
  sensor. Right after installation there is no history yet, so the bars fill in over the next
  24 hours. If they stay empty, check that the sensor is not excluded from the recorder and that
  `purge_keep_days` is at least 2.
- **Values look wrong**: all numbers come from the sensors. Check them in
  **Developer tools → States** (for example `sensor.electricity_price_level` and
  `sensor.electricity_price_peak_period`).
