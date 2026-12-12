# Entities

## In short

- **One device, `SMA`,** holds every entity, so entity ids start with `sma_`.
- **Control:** the power limit in watts, the heartbeat switch, two target selects and three buttons.
- **Problems:** four binary sensors that say when the readback is blind, when the fallback is not armed, when the link is down and when a wanted limit is not applied.
- **Measurements:** production and grid sensors, polled every 30 seconds.
- **Diagnostics:** condition, derating, WMax and a few more, read at setup and by the *Refresh diagnostics* button.
- **A sensor that cannot be read shows "unknown"**, never a made-up 0.

## Control

| Entity | Description |
|---|---|
| `number.sma_power_limit` | The limit, **in watts**. At maximum it means "no limit" and the heartbeat stops. See [The power limit](power-limit.md). |
| `switch.sma_heartbeat` | Keep refreshing the setpoint. Only meaningful with an armed fallback (2507). |
| `select.sma_target_operating_mode` | What the mode button will write: 1079 or 303. **1078/1077 are deliberately not offered.** |
| `select.sma_target_fallback_mode` | What the fallback button will write: 2507 (lapses, heartbeat needed) or 2506 (persists). |
| `button.sma_write_operating_mode` | ⚠ Flash. Writes the target operating mode to 40210, once per real change. |
| `button.sma_write_fallback_config` | ⚠ Flash. Writes the timeout (41525), then the mode (41193), 10 s apart. Takes about 20 s. |
| `button.sma_refresh_diagnostics` | Reads the diagnostic registers now. |

The number, switch and selects keep their value across restarts.

## Problem sensors

| Entity | On when |
|---|---|
| `binary_sensor.sma_readback_unusable` | 40210 has answered with an unreadable value for 5 minutes. Every check that depends on the mode is blind, including the refusal to write outside 1079. |
| `binary_sensor.sma_no_safe_fallback` | 41193 is 2506, so a written limit stays after Home Assistant stops. |
| `binary_sensor.sma_modbus_link_down` | Polling has failed for 2 minutes. Stays available when everything else goes away. |
| `binary_sensor.sma_power_limit_not_applied` | A limit is wanted (slider below PMAX), but the inverter has been in a mode other than 1079 for 5 minutes, so every setpoint write is dropped and nothing is curtailed. The same condition as the *mode not writable* repair; this sensor exists so an `alert` or automation can watch it. Unavailable while the mode is unreadable. Not a diagnostic entity. |

A detector that cannot see shows **unavailable**, not off.

## Measurements (polled)

| Entity | Register | Notes |
|---|---|---|
| `sensor.sma_pv_power` | 35469 | What the panels produce, including what goes to the battery. |
| `sensor.sma_ac_power` | 30775 | What leaves the inverter. A low value is not by itself evidence of curtailment: the difference with PV power goes to the battery. |
| `sensor.sma_total_yield` | 30529 | Lifetime energy, kWh. |
| `sensor.sma_apparent_power` | 30813 | |
| `sensor.sma_reactive_power` | 30805 | |
| `sensor.sma_grid_voltage` | 30783 | |
| `sensor.sma_grid_current` | 30795 | |
| `sensor.sma_grid_frequency` | 30803 | Disabled by default. |
| `sensor.sma_operating_mode` | 40210 | The first sensor to look at when a limit does not take effect. |
| `sensor.sma_limit_source` | 35547 | **Who** is limiting: our setpoint, a P(f) or P(V) curve, an infeed limit, … |
| `sensor.sma_limit_applied` | 31405 | The limit the inverter actually applies, whatever imposed it. |
| `sensor.sma_fallback_mode` | 41193 | Diagnostic. |
| `sensor.sma_fallback_timeout` | 41525 | Diagnostic. |

## Diagnostics (on demand)

Read once at setup and again by `button.sma_refresh_diagnostics`; never polled.

| Entity | Register | Notes |
|---|---|---|
| `sensor.sma_condition` | 30201 | OK, warning, fault or off. |
| `sensor.sma_derating` | 30219 | Why the inverter is derating, if it is. |
| `sensor.sma_message_code` | 30213 | |
| `sensor.sma_available_power` | 31547 | Compared with AC power it shows curtailment directly. |
| `sensor.sma_wmax` | 30233 | The inverter's maximum power: the value PMAX should match. |
| `sensor.sma_nominal_pv_power` | 41203 | Disabled by default: reads 0 on the Sunny Boy Smart Energy. |
| `sensor.sma_nominal_power_ok_state` | 30203 | Disabled by default. |

Pressing the button gives a **synchronous** snapshot. Polled separately, PV and AC power can be a minute apart, and under moving cloud a comparison between them is worthless.
