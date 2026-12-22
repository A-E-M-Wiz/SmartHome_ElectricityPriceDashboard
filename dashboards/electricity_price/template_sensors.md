# Electricity price dashboard – sensors and helpers

All calculated sensors are in
[`ha_config/templates/electricity_price.yaml`](../../ha_config/templates/electricity_price.yaml)
(deployed to `/config/templates/`). Comments in the file explain each one. Only the two number helpers
below are created in the UI.

## Number helpers

**Settings → Devices & services → Helpers → Number**

| Name | Entity ID | Min | Max | Step | Unit | Value |
|---|---|---|---|---|---|---|
| Dishwasher – Energy per run | `input_number.dishwasher_energy_per_run` | 0.1 | 3 | 0.05 | kWh | 0.95 |
| Dishwasher – Program duration | `input_number.dishwasher_program_duration` | 15 | 360 | 15 | min | 135 |

## Sensors for automations

| Entity ID | State | Useful attributes |
|---|---|---|
| `sensor.electricity_price_level` | `cheap`, `normal` or `expensive` right now | `hours`: level and price for each known hour in the next 24 h |
| `sensor.electricity_price_peak_period` | start of the current or next peak | `status`, `end`, `next_start`, `next_end` |
| `sensor.electricity_price_cheapest_3h_start` | start of the current or next Best 3 h | `status`, `end` |
| `sensor.electricity_price_cheap_period` | start of the current or next cheap period | `status`, `end`, `hours` |

- `status` is `upcoming`, `active`, `none` or `waiting` (for tomorrow's prices). With `none` and `waiting` the
  state is `unknown`, so an automation should check it with `has_value()`. Best 3 h is never `none`.
- To avoid **all** expensive hours, use the level. To avoid only the day's big peak, use the peak period.
