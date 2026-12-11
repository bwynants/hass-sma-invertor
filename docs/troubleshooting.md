# Troubleshooting

## In short

- **Start with Settings → System → Repairs**: the two most common reasons a limit does nothing are raised there, with a fix.
- **Then `sensor.sma_operating_mode` and `sensor.sma_limit_source`**: the first says whether a limit can be written at all, the second who is limiting.
- **A limit that returns to 100% after about 10 minutes** is an armed fallback without the heartbeat.
- **For anything else,** turn on [debug logging](diagnostics-and-repairs.md#debug-logging).

## Symptoms

| Symptom | Check |
|---|---|
| The limit does nothing | `sensor.sma_operating_mode` must be *External setpoint (1079)*; otherwise the [mode repair](diagnostics-and-repairs.md#the-inverter-cannot-apply-the-power-limit) is raised. In 1079, `sensor.sma_limit_source` says whether our setpoint is the binding limit. |
| Limits are consistently too high or too low | PMAX does not match `sensor.sma_wmax`; see the [PMAX repair](diagnostics-and-repairs.md#maximum-power-does-not-match-the-inverter). |
| The limit lapses back to 100% after a while | The fallback is armed (2507) and `switch.sma_heartbeat` is off, or the timeout on the inverter is shorter than the configured one: press *Write fallback config*. See [Fallback and heartbeat](power-limit.md#fallback-and-heartbeat). |
| The limit stays after Home Assistant stops | The fallback is 2506 (`binary_sensor.sma_no_safe_fallback` is on). Move the slider to maximum to release it, or switch to 2507. |
| AC power is low but nothing is limiting | PV power goes to the battery first; compare `sensor.sma_pv_power` with `sensor.sma_ac_power`, or `sensor.sma_available_power` with AC power. |
| Diagnostic sensors show stale values | They are read at setup only; press *Refresh diagnostics*. |
| `binary_sensor.sma_readback_unusable` is on | 40210 answers with an unreadable value, so the integration cannot tell the mode and writes nothing. Check the unit ids in [Configuration](configuration.md). |
| Setup says the device is already in use | Another integration talks to the same inverter with different link settings. Use the same framing in both. |
| Entities unavailable, `binary_sensor.sma_modbus_link_down` on | The inverter's Modbus server does not answer. The connection reconnects by itself, and the limit is written again once it is back. |
