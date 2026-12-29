# SMA Inverter (Modbus)

A Home Assistant custom integration that reads an SMA inverter over Modbus TCP and limits its active power from Home Assistant.

Developed against a **Sunny Boy Smart Energy 5.0** (ennexOS generation).

## In short

- **Limits the inverter's power in watts** with one slider, written to the inverter's external setpoint (mode 1079).
- **Stays safe when Home Assistant stops**: with an armed fallback the inverter returns to 100% after a timeout, and a heartbeat keeps the limit alive while Home Assistant runs.
- **Protects the inverter's flash memory**: configuration registers are written only by button press, once per real change, and never by automations.
- **Tells you when something is wrong**: problem sensors for a blind readback, an unarmed fallback and a dropped link; repairs, with a fix, for a wrong operating mode or a wrong maximum power.
- **Shares the Modbus connection** with any other integration on the same inverter, through the core Modbus integration.

## ⚠ Read this before enabling it

**Three flash registers are written** — 40210 by one button, 41193 and 41525 by another — and by the fix of the operating-mode repair after you confirm it. A write that would not change anything is refused, so a double press is free, but **do not drive those buttons from an automation**. See [Flash writes](docs/power-limit.md#flash-writes).

## Requirements

- Home Assistant 2026.9.0 or newer.
- An SMA inverter reachable over **Modbus TCP** (enable *Modbus TCP server* in the inverter's web interface, default port 502).

## Installation

<!-- ha-marketplace:exclude-start -->
[![Open your Home Assistant instance and show this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=bwynants&repository=hass-sma-invertor&category=integration)

### Marketplace (Home Assistant 2026.11 or newer, recommended)

1. Click the badge above, or open **Settings → Marketplace → Add from link** (top right; the Marketplace needs a GitHub account connected for custom repositories).
2. Add `https://github.com/bwynants/hass-sma-invertor` with type **Integration**.
3. Install **SMA Inverter (Modbus)** and restart Home Assistant.

### HACS (Home Assistant 2026.10 or older)

1. In HACS, open the overflow menu → **Custom repositories**.
2. Add `https://github.com/bwynants/hass-sma-invertor` with type **Integration**.
3. Install **SMA Inverter (Modbus)** and restart Home Assistant.

### Manual installation

1. Copy the `custom_components/sma_inverter/` folder into your HA `config/custom_components/` directory (the folder name must match the integration domain):
   ```
   config/custom_components/sma_inverter/
   ```
2. Restart Home Assistant.
<!-- ha-marketplace:exclude-end -->

After installing, go to **Settings → Devices & Services → Add Integration** and search for **SMA Inverter (Modbus)**.

## Getting started

1. Add the integration and enter the inverter's **host**. The defaults for port (502) and unit ids (3 and 2) suit the Sunny Boy Smart Energy.
2. In the integration's options, set **Maximum power** to the value of the `WMax` sensor.
3. Check `sensor.sma_operating_mode`. If it is not *External setpoint (1079)*, set the target mode to 1079 and press *Write operating mode* — or set a limit and use the fix of the repair that appears.
4. Choose a fallback with *Target fallback mode* and press *Write fallback config*. 2507 (use fallback) is the safe choice.
5. Set the limit with `number.sma_power_limit`.

## Documentation

| Page | What it covers |
|---|---|
| [Configuration](docs/configuration.md) | The set-up fields, the two unit ids, the options, choosing PMAX |
| [The power limit](docs/power-limit.md) | Setting a limit, operating modes, fallback and heartbeat, flash writes, reconnects |
| [Entities](docs/entities.md) | Every entity and the register behind it |
| [Dashboard card](docs/dashboard-card.md) | The built-in card, its options, and what is on it |
| [Diagnostics and repairs](docs/diagnostics-and-repairs.md) | The two repairs and their fixes, debug logging |
| [Troubleshooting](docs/troubleshooting.md) | Symptoms and what to check |
| [Design](docs/design.md) | The device library, connection ownership, the register map, polling and timing |

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
