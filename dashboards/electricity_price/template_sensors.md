# Electricity price dashboard – template sensors

> **Two sets of sensors.**
> 1. The 6 **UI Template helpers** below.
> 2. The **YAML template sensors** in
>    [`ha_config/templates/electricity_price.yaml`](../../ha_config/templates/electricity_price.yaml)
>    (deployed to `/config/templates/`): next-24 h average, lowest and highest, price level (with
>    per-hour levels), outlook (chart data), cheap period, peak period and dishwasher saving.
>    The YAML file is the source of truth for those. Comments in the file explain each one.

Created as **Template helpers** (Settings → Devices & services → Helpers → Template → Sensor).
All sensors share the same "prelude": it builds the list of 15-minute prices for the next 24 hours
(96 slots), starting with the current slot. Known prices come from
`sensor.electricity_price_daily_prices` (`raw_today` + `raw_tomorrow`). If the known prices end
before 24 hours ahead (before tomorrow's prices are published ~13:00), the gap is filled with the
total-price forecast from `sensor.electricity_price_forecasts_vat` (hourly points, each expanded
to four 15-minute slots).

## Shared prelude (first part of every template below)

```jinja
{#- Build next 24 h of 15-min total prices: v = prices, t = slot start times -#}
{%- set s = 'sensor.electricity_price_daily_prices' -%}
{%- set known = (state_attr(s, 'raw_today') or []) + (state_attr(s, 'raw_tomorrow') or []) -%}
{%- set ns = namespace(v=[], t=[]) -%}
{%- for p in known if p.end > now() -%}
  {%- set ns.v = ns.v + [p.value] -%}
  {%- set ns.t = ns.t + [p.start] -%}
{%- endfor -%}
{#- Fill the gap after the last known price with the hourly forecast -#}
{%- set last_end = known[-1].end if known else now() -%}
{%- for p in state_attr('sensor.electricity_price_forecasts_vat', 'prices') or [] if p.start >= last_end -%}
  {%- for q in range(4) -%}
    {%- set ns.v = ns.v + [p.price] -%}
    {%- set ns.t = ns.t + [p.start + timedelta(minutes=15 * q)] -%}
  {%- endfor -%}
{%- endfor -%}
{%- set v = ns.v[:96] -%}
{%- set t = ns.t[:96] -%}
```

## Sensors (prelude + the lines shown)

### 1. Electricity price – Current vs next 24 h average
- Entity ID: `sensor.electricity_price_current_vs_next_24h_average`
- Unit: `%` · State class: measurement
```jinja
{%- set cur = states('sensor.electricity_price_current_price_vat') | float(none) -%}
{%- if v and cur is not none -%}
  {{ ((cur / (v | sum / v | length) - 1) * 100) | round(0) }}
{%- else -%}{{ none }}{%- endif -%}
```

### 2. Electricity price – Cheapest 3h start
- Entity ID: `sensor.electricity_price_cheapest_3h_start`
- Device class: timestamp
```jinja
{%- set n = 12 -%}
{%- set b = namespace(i=0, c=999999) -%}
{%- for i in range(v | length - n + 1) -%}
  {%- set c = v[i:i + n] | sum -%}
  {%- if c < b.c -%}{%- set b.c = c -%}{%- set b.i = i -%}{%- endif -%}
{%- endfor -%}
{{ t[b.i].isoformat() if v | length >= n else none }}
```

### 3. Electricity price – Cheapest 3h average
- Entity ID: `sensor.electricity_price_cheapest_3h_average`
- Unit: `kr/kWh` · State class: measurement
```jinja
{%- set n = 12 -%}
{%- set b = namespace(c=999999) -%}
{%- for i in range(v | length - n + 1) -%}
  {%- set b.c = [b.c, v[i:i + n] | sum] | min -%}
{%- endfor -%}
{{ (b.c / n) | round(3) if v | length >= n else none }}
```

### 4. Dishwasher – Cost if started now
- Entity ID: `sensor.dishwasher_cost_if_started_now`
- Unit: `kr` · State class: measurement
```jinja
{#- Energy is spread evenly over the program duration -#}
{%- set e = states('input_number.dishwasher_energy_per_run') | float(0.95) -%}
{%- set n = (states('input_number.dishwasher_program_duration') | float(135) / 15) | round(0, 'ceil') | int -%}
{{ (v[0:n] | sum * e / n) | round(2) if v | length >= n else none }}
```

### 5. Dishwasher – Cost at best start
- Entity ID: `sensor.dishwasher_cost_at_best_start`
- Unit: `kr` · State class: measurement
```jinja
{%- set e = states('input_number.dishwasher_energy_per_run') | float(0.95) -%}
{%- set n = (states('input_number.dishwasher_program_duration') | float(135) / 15) | round(0, 'ceil') | int -%}
{%- set b = namespace(c=999999) -%}
{%- for i in range(v | length - n + 1) -%}
  {%- set b.c = [b.c, v[i:i + n] | sum] | min -%}
{%- endfor -%}
{{ (b.c * e / n) | round(2) if v | length >= n else none }}
```

### 6. Dishwasher – Best start time
- Entity ID: `sensor.dishwasher_best_start_time`
- Device class: timestamp
```jinja
{%- set n = (states('input_number.dishwasher_program_duration') | float(135) / 15) | round(0, 'ceil') | int -%}
{%- set b = namespace(i=0, c=999999) -%}
{%- for i in range(v | length - n + 1) -%}
  {%- set c = v[i:i + n] | sum -%}
  {%- if c < b.c -%}{%- set b.c = c -%}{%- set b.i = i -%}{%- endif -%}
{%- endfor -%}
{{ ([t[b.i], now()] | max).isoformat() if v | length >= n else none }}
```

## Number helpers (created in the UI by the owner)

| Name | Entity ID | Min | Max | Step | Unit | Value |
|---|---|---|---|---|---|---|
| Dishwasher – Energy per run | `input_number.dishwasher_energy_per_run` | 0.1 | 3 | 0.05 | kWh | 0.95 |
| Dishwasher – Program duration | `input_number.dishwasher_program_duration` | 15 | 360 | 15 | min | 135 |
