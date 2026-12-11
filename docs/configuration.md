# Configuration

## In short

- **Set-up asks for the inverter's address**: host, port, framing and two unit ids. The inverter is probed before the entry is created, so a wrong address is reported in the form.
- **Two unit ids, on purpose.** Unit 3 answers reads and writes; unit 2 is where a few read-only registers are documented. The defaults (3 and 2) are right for the Sunny Boy Smart Energy.
- **The options hold two tunables**: the maximum power (PMAX) every limit is calculated against, and the fallback timeout.
- **Check PMAX against the WMax sensor**, not against *Nominal PV power*. A mismatch of more than 2% raises a [repair](diagnostics-and-repairs.md#repairs) that can fix it.
- **The address can be changed later** with *Reconfigure*, without removing the integration.

## Before you start

Enable the **Modbus TCP server** in the inverter's web interface. The default port is 502.

## Initial setup

**Settings → Devices & Services → Add Integration → SMA Inverter (Modbus).**

| Field | Default | Description |
|---|---|---|
| Host | — | The inverter's IP address or host name. |
| Port | 502 | The Modbus TCP port. |
| Framer | Socket (Modbus TCP) | *RTU over TCP* is also offered, for a serial gateway. |
| Unit ID (reads and writes) | 3 | The unit that answers reads **and** accepts writes to 40016. |
| Second unit ID (read-only registers) | 2 | The unit where a few read-only registers are documented. |

Reads answer on either unit, but writing the power limit (40016) works only on **unit 3**, even though SMA's parameter list puts that register on unit 2. Both ids are exposed because another SMA model may differ.

The form reports two errors:

- **No inverter answered** — wrong host, port or unit id, or Modbus TCP is not enabled.
- **Already in use with different link settings** — another integration already talks to this inverter with a different framing. One connection is shared per device (see [Design](design.md#connection-ownership)), so both must use the same settings.

## Options

**Settings → Devices & Services → SMA Inverter (Modbus) → Configure.** Saving reloads the integration.

| Option | Default | Description |
|---|---|---|
| Maximum power (W) | 5000 | **PMAX.** Every limit is written as a whole percentage of this value, so a wrong value scales every limit. |
| Fallback timeout (s) | 600 | Written to register 41525 by the *Write fallback config* button. Also sets the [heartbeat](power-limit.md#the-heartbeat) period, at half its value (clamped to 10–300 s). 600 s is the inverter's factory default. |

### Choosing PMAX

Compare PMAX with the **WMax** sensor, which reads register 30233 — the inverter's own maximum. Do **not** use *Nominal PV power* (41203): it reports **0** on the Sunny Boy Smart Energy 5.0 (measured), which is why that sensor is disabled by default.

When the two differ by more than 2%, the *Maximum power does not match the inverter* repair appears. Its fix copies WMax into the option.

## Reconfigure

To move the inverter to a new address, use **Reconfigure** on the integration's entry. The new address is probed in the same way before it is saved.
