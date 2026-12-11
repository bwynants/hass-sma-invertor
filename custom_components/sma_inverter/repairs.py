"""Repairs for the SMA Inverter (Modbus) integration.

A repair is for a PERSISTENT condition that the user has to act on and that
quietly defeats what the integration is for. A dropped link or a sentinel
readback is neither: those pass, and the entities already show them. Two
conditions qualify:

  * mode_not_writable - a limit is requested but the inverter is in an
    operating mode other than 1079, so the coordinator's mode gate drops every
    setpoint write. Fixed by writing 1079 to 40210 (one flash write).
  * pmax_mismatch - the configured PMAX differs from the inverter's WMax
    (30233). PMAX is the denominator of every watt-to-percent conversion, so
    this scales every limit wrong. Fixed by adopting WMax as PMAX.

Both are re-evaluated on every coordinator update, so they clear themselves
when the condition goes away, whoever fixed it.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import voluptuous as vol
from homeassistant.components.repairs import RepairsFlow
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.data_entry_flow import FlowResult
from homeassistant.helpers import issue_registry as ir

from .const import CONF_PMAX, DOMAIN, PMAX_MISMATCH_TOLERANCE
from .sma_modbus import OperatingMode

if TYPE_CHECKING:
    from .coordinator import SmaCoordinator

ISSUE_MODE_NOT_WRITABLE = "mode_not_writable"
ISSUE_PMAX_MISMATCH = "pmax_mismatch"


def _issue_id(entry: ConfigEntry, kind: str) -> str:
    return f"{entry.entry_id}_{kind}"


@callback
def async_update_issues(hass: HomeAssistant, coordinator: SmaCoordinator) -> None:
    """Raise or clear this entry's issues from the coordinator's current state."""
    entry = coordinator.config_entry
    data = coordinator.data

    # -- mode_not_writable ---------------------------------------------------
    # Only while a limit is actually wanted: mode 303 is a legitimate choice
    # (the target-mode select offers it) when nothing is being curtailed. An
    # UNREADABLE mode is not this problem either - that is "cannot see", which
    # the readback_unusable sensor reports.
    mode = data.operating_mode if data is not None else OperatingMode.UNREADABLE
    issue_id = _issue_id(entry, ISSUE_MODE_NOT_WRITABLE)
    if (
        coordinator.curtailing
        and mode is not OperatingMode.UNREADABLE
        and not mode.is_writable
    ):
        ir.async_create_issue(
            hass,
            DOMAIN,
            issue_id,
            is_fixable=True,
            is_persistent=False,
            severity=ir.IssueSeverity.ERROR,
            translation_key=ISSUE_MODE_NOT_WRITABLE,
            translation_placeholders={
                "title": entry.title,
                "mode": str(mode.value),
            },
            data={"entry_id": entry.entry_id},
        )
    else:
        ir.async_delete_issue(hass, DOMAIN, issue_id)

    # -- pmax_mismatch -------------------------------------------------------
    # WMax is an on-demand register: read at setup and by the refresh button,
    # None until then. Unknown is not a mismatch, so the issue is left as it is
    # rather than cleared - a later poll without diagnostics must not drop an
    # issue a diagnostics read raised.
    wmax = data.wmax if data is not None else None
    if not wmax:
        return
    issue_id = _issue_id(entry, ISSUE_PMAX_MISMATCH)
    pmax = coordinator.pmax
    if abs(pmax - wmax) / wmax > PMAX_MISMATCH_TOLERANCE:
        ir.async_create_issue(
            hass,
            DOMAIN,
            issue_id,
            is_fixable=True,
            is_persistent=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key=ISSUE_PMAX_MISMATCH,
            translation_placeholders={
                "title": entry.title,
                "pmax": f"{pmax:.0f}",
                "wmax": f"{wmax:.0f}",
            },
            data={"entry_id": entry.entry_id},
        )
    else:
        ir.async_delete_issue(hass, DOMAIN, issue_id)


@callback
def async_delete_issues(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove every issue this entry raised."""
    for kind in (ISSUE_MODE_NOT_WRITABLE, ISSUE_PMAX_MISMATCH):
        ir.async_delete_issue(hass, DOMAIN, _issue_id(entry, kind))


class _EntryRepairFlow(RepairsFlow):
    """A fix flow bound to one config entry."""

    def __init__(self, entry_id: str) -> None:
        """Remember which entry the issue belongs to."""
        self._entry_id = entry_id

    def _coordinator(self) -> SmaCoordinator | None:
        entry = self.hass.config_entries.async_get_entry(self._entry_id)
        if entry is None or entry.state is not ConfigEntryState.LOADED:
            return None
        return entry.runtime_data


class ModeNotWritableRepairFlow(_EntryRepairFlow):
    """Write operating mode 1079 to register 40210."""

    async def async_step_init(
        self, user_input: dict[str, str] | None = None
    ) -> FlowResult:
        """Go straight to the confirmation."""
        return await self.async_step_confirm()

    async def async_step_confirm(
        self, user_input: dict[str, str] | None = None
    ) -> FlowResult:
        """Confirm, then write the mode once and check that it took."""
        if (coordinator := self._coordinator()) is None:
            return self.async_abort(reason="not_loaded")

        if user_input is None:
            # Placeholders are not inherited from the issue; pass them again.
            data = coordinator.data
            mode = data.operating_mode if data is not None else OperatingMode.UNREADABLE
            return self.async_show_form(
                step_id="confirm",
                data_schema=vol.Schema({}),
                description_placeholders={"mode": str(mode.value)},
            )

        await coordinator.async_set_target_mode(OperatingMode.EXTERNAL_SETPOINT)
        # Flash write, then the settle time the inverter needs before a
        # readback means anything. Errors are logged by the coordinator.
        await coordinator.async_write_operating_mode()
        # The coordinator's own refresh after the settle goes through the
        # debouncer and may not have landed yet; read once more to be sure.
        await coordinator.async_refresh()

        data = coordinator.data
        if data is None or not data.operating_mode.is_writable:
            return self.async_abort(reason="write_failed")
        # The coordinator re-asserts the limit on the transition into 1079, so
        # there is nothing more to do here; the issue clears on that update.
        return self.async_create_entry(data={})


class PmaxMismatchRepairFlow(_EntryRepairFlow):
    """Adopt the inverter's WMax as PMAX."""

    async def async_step_init(
        self, user_input: dict[str, str] | None = None
    ) -> FlowResult:
        """Go straight to the confirmation."""
        return await self.async_step_confirm()

    async def async_step_confirm(
        self, user_input: dict[str, str] | None = None
    ) -> FlowResult:
        """Confirm, then store WMax as the PMAX option."""
        if (coordinator := self._coordinator()) is None:
            return self.async_abort(reason="not_loaded")
        data = coordinator.data
        if data is None or not data.wmax:
            return self.async_abort(reason="wmax_unknown")

        if user_input is None:
            return self.async_show_form(
                step_id="confirm",
                data_schema=vol.Schema({}),
                description_placeholders={
                    "pmax": f"{coordinator.pmax:.0f}",
                    "wmax": f"{data.wmax:.0f}",
                },
            )

        entry = coordinator.config_entry
        # The options update listener reloads the entry; the new coordinator
        # re-evaluates the issue after its first diagnostics read.
        self.hass.config_entries.async_update_entry(
            entry, options={**entry.options, CONF_PMAX: float(data.wmax)}
        )
        ir.async_delete_issue(
            self.hass, DOMAIN, _issue_id(entry, ISSUE_PMAX_MISMATCH)
        )
        return self.async_create_entry(data={})


async def async_create_fix_flow(
    hass: HomeAssistant,
    issue_id: str,
    data: dict[str, str | int | float | None] | None,
) -> RepairsFlow:
    """Create the fix flow for an issue."""
    entry_id = str((data or {}).get("entry_id", ""))
    if issue_id.endswith(f"_{ISSUE_MODE_NOT_WRITABLE}"):
        return ModeNotWritableRepairFlow(entry_id)
    if issue_id.endswith(f"_{ISSUE_PMAX_MISMATCH}"):
        return PmaxMismatchRepairFlow(entry_id)
    raise ValueError(f"Unknown issue {issue_id}")
