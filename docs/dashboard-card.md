# Dashboard card

## In short

- **The card comes with the integration.** There is no dashboard resource to add: edit a dashboard, **Add card**, and pick **SMA Inverter**.
- **It needs no entity ids.** It finds the inverter's entities by itself, so renamed entities keep working.
- **It shows** the PV and AC power, the last day's production, the requested and applied limit, and what limits the inverter.
- **It controls** the power limit, the heartbeat, and the operating and fallback mode.
- **Buttons that write flash ask first.**
- **After an update,** restart Home Assistant and reload the browser tab once.

## Adding and configuring it

```yaml
type: custom:sma-inverter-card
```

All options are optional and can be set in the card's visual editor:

| Option | Default | |
|---|---|---|
| `device_id` | the first inverter | Which inverter to show |
| `title` | the card's own name | An empty title hides it |
| `details` | `true` | `false` leaves out the fold-out part |

## What is on it

- **Header**: whether the inverter produces, the limit in force, and the AC power.
- **Power limit**: the slider writes once, when it is let go. At its maximum it means *no limit*.
- **Warnings**, only while a limit is asked for: the operating mode ignores it, the inverter does not apply it, it cannot be checked, or no fallback is armed. A lost Modbus connection is always shown.
- **Measurements**: PV power, the applied limit, what limits the inverter, and the total yield.
- **PV and AC power** over the last 24 hours. The difference between the two goes to the battery.
- **Details** (folded): the grid side, the settings in the inverter, and the diagnostic registers with a button to read them again.

### The settings in the inverter

Choosing an operating or fallback mode writes nothing yet. *Write mode* and *Write fallback* do, to flash memory, and the card asks for a confirmation each time. See [The power limit](power-limit.md).

Click a name or a measurement for its history. The card is in English and Dutch, after the language of your Home Assistant profile.
