# The power limit

## In short

- **Set the limit in watts** with `number.sma_power_limit`. At the maximum (PMAX) it means "no limit".
- **The limit is written to register 40016**, as a whole percentage of PMAX, two seconds after the slider stops moving.
- **It only works in operating mode 1079.** In any other mode nothing is written; the [mode repair](diagnostics-and-repairs.md#repairs) tells you and can switch the inverter to 1079. No inverter restart is needed.
- **The fallback decides what happens when Home Assistant stops writing.** With 2507 the inverter goes back to 100% after the timeout; with 2506 it keeps the last limit.
- **With an armed fallback (2507), keep the heartbeat on**, so the limit is refreshed before the timeout runs out.
- **Home Assistant is in charge of the limit.** After a dropped link, or when the inverter enters mode 1079, the current limit is written again.

## Setting a limit

`number.sma_power_limit` is a slider in watts, from 0 to PMAX. The watt value is converted once, at the moment of the write, to a whole percentage of PMAX (0–100) and written to **40016** on unit 3. A slider drag is collapsed into one write by a 2-second debounce.

At **PMAX** the integration is not curtailing: it writes nothing more and lets the fallback lapse, so the inverter returns to 100% by itself instead of receiving pointless 100% writes.

After a Home Assistant restart the slider's last value is restored and written again. A value that cannot be restored becomes PMAX — no limit — never 0 W, which would be full curtailment.

## Operating mode

Register **40210** decides what, if anything, limits the inverter:

| Mode | Meaning | What this integration does |
|---|---|---|
| **1079** | External setpoint: the limit comes from 40016 | Writes the limit. |
| 1078 | Percent of WMax, setpoint in flash register 40214 | Writes nothing. |
| 1077 | Watt, setpoint in flash register 40212 | Writes nothing. |
| 303 | Off: no active power limitation | Writes nothing. |

1078 and 1077 keep their setpoint in **flash memory**, and a limit that follows the sun would rewrite it all day. This integration never writes those registers and does not offer those modes.

To change the mode, pick it with `select.sma_target_operating_mode` (1079 or 303) and press `button.sma_write_operating_mode`. Selecting alone writes nothing. The button writes 40210 once, waits 12 seconds for the inverter to react, and reads the mode back.

If a limit is set while the inverter is in 303, 1077 or 1078, the *The inverter cannot apply the power limit* [repair](diagnostics-and-repairs.md#repairs) appears and can write 1079 for you.

## Fallback and heartbeat

### The fallback

Register **41193** says what the inverter does when the writes to 40016 stop for longer than the fallback timeout (**41525**):

| Fallback mode | Effect | Heartbeat |
|---|---|---|
| **2507** use fallback | After the timeout the inverter returns to 100%. A stopped Home Assistant cannot leave the inverter curtailed. | Needed while curtailing |
| **2506** maintain values | The inverter keeps the last limit indefinitely. Releasing it needs an explicit write. | Pointless |

Pick the mode with `select.sma_target_fallback_mode` and press `button.sma_write_fallback_config`. The button writes the **timeout first, then the mode**, 10 seconds apart, and takes about 20 seconds. It also switches the heartbeat on for 2507 and off for 2506.

`binary_sensor.sma_no_safe_fallback` is on while the inverter is in 2506.

### The heartbeat

`switch.sma_heartbeat` keeps an armed fallback from lapsing. While it is on, a limit is set and the inverter is in 1079, the limit is written again every **half fallback timeout** (clamped to 10–300 s; 300 s at the factory default of 600 s). Any write, including a slider move, restarts that clock.

The period comes from the **configured** timeout, not from what the inverter reports, so press *Write fallback config* after changing the timeout in the options.

## Flash writes

40210, 41193 and 41525 are configuration registers stored in flash, and SMA warns that repeated writes destroy the flash memory. So:

- they are written only by the two buttons, and by the fix of the operating-mode repair after you confirm it;
- a write that would not change the value is refused, so a second press costs nothing;
- **do not drive these buttons from an automation.**

## After a dropped link

The Modbus connection reconnects by itself and is not reloaded. Once polling succeeds again, the current limit is written again: after a fallback timeout the inverter would otherwise be back at 100% while the slider still asks for less.

The same happens when the inverter enters mode 1079 from any other mode — through the button, the repair or the inverter's own interface — so a limit that could not be written before takes effect straight away.
