# Design

## In short

- **A device library and a thin integration**, the way the [Modbus modernization post][post] asks for: `sma_modbus/` owns the protocol knowledge and imports nothing from Home Assistant.
- **All write policy lives in `coordinator.py`**: the watt-to-percent conversion, the mode gate, the heartbeat and the re-assert.
- **The core Modbus integration owns the connection.** Both units share one socket with any other integration on the same inverter.
- **One poll is 12 block reads** every 30 seconds; diagnostic registers are read on demand only.

[post]: https://developers.home-assistant.io/blog/2026/07/05/modernizing-modbus/

## Layout

```
sma_modbus/          the device library — no Home Assistant import anywhere
  components.py      the register map, as modbus_connection.model components
  model.py           the snapshot, and the NaN-sentinel rejection
  device.py          the device: async_update(), async_set_*()
  enums.py           operating mode, limit source, fallback mode, derating
  validators.py      write-value validation, on engineering units
*.py                 the integration — connection, coordinator, entities
repairs.py           the Repairs issues and their fix flows
card.py              serves the dashboard card, www/sma-inverter-card.js
```

The library is backend-neutral (pymodbus, tmodbus, or the in-memory mock) and holds no policy. Curtailment policy — the mode gate, the heartbeat, the watt-to-percent conversion — lives in `coordinator.py`, which is also the only place that issues writes, so nothing races.

## Connection ownership

The core Modbus integration owns the connection. Since Home Assistant 2026.9 it hands out units over connections it shares between integrations (`async_get_unit`, see the [Modbus developer docs](https://developers.home-assistant.io/docs/modbus/introduction)), and the old `get_hub` path is [deprecated](https://developers.home-assistant.io/blog/2026/09/02/modbus-get-hub-deprecation/). This integration describes the inverter's link in `connection.py` and asks for two units on it — unit 3 and unit 2 ride the same socket, and requests across both are serialized behind its lock, which is what SS7.2 wants. Any other integration describing the same inverter lands on that socket too.

The connection opens on first use and reconnects on its own, so an inverter whose Modbus server is down overnight does not fail setup. It closes when the last entry holding a unit on it unloads. A dropped link does **not** reload the entry — that would churn a connection other integrations may hold — the coordinator re-asserts the limit after the next successful poll instead. It does the same when the inverter moves into mode 1079 from any other mode, so a limit the mode gate was holding back takes effect straight away.

RTU over TCP is described the way the Modbus integration canonicalises it: serial params over a `socket://host:port` device.

## What the register map knows

Everything the YAML package this replaces learned the hard way, now in one place:

- **All registers are HOLDING registers** (FC03). There is no input-register map.
- **Two unit ids.** Reads answer on unit 2 *and* 3, but writing to 40016 works only on **unit 3** — measured, repeatedly — even though the parameter list puts that register on unit 2. Reads and writes genuinely differ here.
- **Mode 1079 is the only writable mode.** 40016 only does anything in that mode. In 1078/1077 the setpoint is a *flash* register (40214/40212), so this integration writes nothing there.
- **NaN is not an error.** An unreadable register returns `0xFFFFFFFF`, `0x80000000` or `0xFFFFFD` rather than raising, so `model.py` rejects values against a plausibility band and returns `None`. That is why no polled register declares a scale factor in `components.py` — only the write side of the fallback timeout does: a scale turns a sentinel into a plausible number before anything can catch it.
- **There is no readback of 40016.** 41255 mirrored it but has been removed; 35547 (limit source) says *whether* our setpoint is the binding limit, not its value.

## Polling

One poll is **12 block reads** for 13 datapoints, every 30 seconds, because reads are pooled within the declared `register_ranges`. That stays well clear of SS7.2's minimum of 10 seconds between transfers.

Diagnostic registers (condition, derating, message, WMax, nominal power, available power) are **read once at setup and then never polled** — six more block reads. The *Refresh diagnostics* button re-reads them, which also gives a *synchronous* snapshot: polled separately, PV production and AC output can be a minute apart, and under moving cloud a comparison between them is worthless.

## Timing

| Constant | Value | Why |
|---|---|---|
| Poll interval | 30 s | SS7.2 asks for at least 10 s between transfers. |
| Write debounce | 2 s | Collapses a slider drag into one write. |
| Heartbeat | half the fallback timeout, 10–300 s | Refreshes the limit before an armed fallback lapses. |
| Settle after a configuration write | 12 s | SS7.2 gives the inverter 5–10 s to react; a readback before that shows the old value. |
| Spacing of the fallback pair | 10 s | SS7.2 spacing between transfers. |
| Link-down grace | 2 min | A short flap heals by itself and should not raise an alarm. |
| Problem-sensor delay | 5 min | Longer than a poll plus the inverter's reaction time. |
