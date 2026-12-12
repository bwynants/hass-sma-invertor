# Diagnostics and repairs

## In short

- **Problem sensors** report conditions that come and go: a blind readback, an unarmed fallback, a link that is down. `Power limit not applied` mirrors the *mode not writable* repair, because a repair is not an entity and an `alert` cannot watch it. See [Entities](entities.md#problem-sensors).
- **Repairs** (Settings → System → Repairs) report the two persistent conditions you have to act on: an operating mode that cannot apply the limit, and a PMAX that does not match the inverter. Both offer a fix.
- **Repairs clear by themselves** once the condition is gone, whoever fixed it.
- **The debug log** shows every read and write when the rest is not enough.

## Repairs

Both repairs are re-checked on every poll and every slider change. Short-lived trouble — a dropped link, an unreadable register — is *not* a repair; the problem sensors already show it.

### The inverter cannot apply the power limit

**Raised when** a limit is set (the slider is below PMAX) and register 40210 reads 303, 1077 or 1078. In those modes the integration writes nothing, so the inverter is not limited. It is not raised at PMAX, where mode 303 is a valid choice, nor while the mode cannot be read.

**Fix:** ⚠ writes **1079** to 40210 once — a flash write, which the dialog warns about — waits for the inverter to react, and reads the mode back. If the mode did not change, the fix stops with a message; check the log for the Modbus error, or set the mode in the inverter's own interface. The fix also sets *Target operating mode* to 1079. No inverter restart is needed; the current limit is written as soon as the inverter reports 1079.

### Maximum power does not match the inverter

**Raised when** the configured PMAX differs from **WMax** (register 30233) by more than 2%. Every limit is a percentage of PMAX, so every limit is off by the same ratio. WMax is read at setup and by *Refresh diagnostics*, so the check waits for that read.

**Fix:** sets PMAX to the WMax value and reloads the integration.

Removing the integration removes its repairs.

## Debug logging

```yaml
logger:
  logs:
    custom_components.sma_inverter: debug
    sma_modbus: debug
    modbus_connection: debug
```

At debug level the log shows every limit that is written, and every write the mode check holds back, with the mode that caused it.
