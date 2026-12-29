/*
 * SMA Inverter: the inverter and its power limit on a dashboard.
 *
 * Served and loaded by the integration itself (see card.py): there is no
 * dashboard resource to add and no build step, this file is the source.
 *
 *   type: custom:sma-inverter-card
 *
 * Options, all optional: `device_id` (the first inverter when omitted), `title`
 * (an empty one hides it) and `details` (false leaves out the fold-out part).
 * The card finds its entities by device and translation key in the entity
 * registry the frontend already holds, so renamed entities keep working.
 *
 * The two buttons that write FLASH registers always ask first.
 */
(() => {
  const DOMAIN = "sma_inverter";

  const TEXT = {
    en: {
      no_device: "No SMA inverter found.",
      label_device_id: "Inverter", label_title: "Title", label_details: "Fold-out details",
      details: "Details", busy: "Busy…", cancel: "Cancel", go_on: "Write", hours: "h",
      limit: "Power limit", no_limit: "no limit", pv: "PV power", ac: "AC power",
      applied: "Limit applied", source: "Limited by", total: "Total yield", mode: "Operating mode",
      limited: "limited to {w}", producing: "producing", idle: "not producing",
      down: "No Modbus connection with the inverter.",
      blocked: "The inverter does not apply the requested limit.",
      unusable: "The operating mode cannot be read, so the limit cannot be checked.",
      wrong_mode: "The limit has no effect in this operating mode: {mode}.",
      no_fallback: "No fallback is armed: this limit stays in place when Home Assistant stops.",
      grid: "Grid side", voltage: "Voltage", current: "Current", apparent: "Apparent power",
      reactive: "Reactive power", frequency: "Frequency",
      settings: "Settings in the inverter (flash)", target_mode: "Operating mode to write",
      target_fallback: "Fallback mode to write", write_mode: "Write mode",
      write_fallback: "Write fallback", fallback: "Fallback now", timeout: "Fallback timeout",
      heartbeat: "Heartbeat",
      ask_mode: "This writes “{mode}” to flash memory, which wears out with repeated writes. Continue?",
      ask_fallback: "This writes “{mode}” and the timeout to flash memory, which wears out with repeated writes. It takes about 20 seconds. Continue?",
      diagnostics: "Diagnostics", refresh: "Read again", condition: "Condition", derating: "Derating",
      message: "Message", available: "Available power",
      states: {},
    },
    nl: {
      no_device: "Geen SMA-omvormer gevonden.",
      label_device_id: "Omvormer", label_title: "Titel", label_details: "Uitklapbare details",
      details: "Details", busy: "Bezig…", cancel: "Annuleren", go_on: "Schrijven", hours: "u",
      limit: "Vermogenslimiet", no_limit: "geen limiet", pv: "PV maakt", ac: "Levert AC",
      applied: "Toegepaste limiet", source: "Begrensd door", total: "Totale opbrengst",
      mode: "Bedrijfsmodus",
      limited: "begrensd op {w}", producing: "produceert", idle: "produceert niet",
      down: "Geen Modbus-verbinding met de omvormer.",
      blocked: "De omvormer past de gevraagde limiet niet toe.",
      unusable: "De bedrijfsmodus is niet leesbaar, dus de limiet is niet te controleren.",
      wrong_mode: "De limiet werkt niet in deze bedrijfsmodus: {mode}.",
      no_fallback: "Er is geen terugval ingesteld: deze limiet blijft staan als Home Assistant stopt.",
      grid: "Netzijde", voltage: "Spanning", current: "Stroom", apparent: "Schijnbaar vermogen",
      reactive: "Blindvermogen", frequency: "Frequentie",
      settings: "Instellingen in de omvormer (flash)", target_mode: "Te schrijven bedrijfsmodus",
      target_fallback: "Te schrijven terugvalmodus", write_mode: "Modus schrijven",
      write_fallback: "Terugval schrijven", fallback: "Terugval nu", timeout: "Time-out terugval",
      heartbeat: "Heartbeat",
      ask_mode: "Dit schrijft “{mode}” naar het flashgeheugen, dat slijt bij herhaald schrijven. Doorgaan?",
      ask_fallback: "Dit schrijft “{mode}” en de time-out naar het flashgeheugen, dat slijt bij herhaald schrijven. Het duurt ongeveer 20 seconden. Doorgaan?",
      diagnostics: "Diagnose", refresh: "Opnieuw lezen", condition: "Toestand", derating: "Derating",
      message: "Melding", available: "Beschikbaar vermogen",
      states: {},
    },
  };
  const MODES = {
    external_setpoint: "Externe instelwaarde (1079)", percent_of_wmax: "Procent van WMax (1078)",
    watt: "Watt (1077)", off: "Uit (303)", unreadable: "Niet leesbaar",
  };
  const FALLBACKS = {
    use_fallback: "Terugval gebruiken (2507)", maintain_values: "Waarden behouden (2506)",
    unreadable: "Niet leesbaar",
  };
  TEXT.nl.states = {
    "sensor.operating_mode": MODES,
    "select.target_mode": MODES,
    "sensor.fallback_mode": FALLBACKS,
    "select.target_fallback_mode": FALLBACKS,
    "sensor.limit_source": {
      none: "Niet begrensd", active_power_setpoint: "Onze limiet",
      active_power_setpoint_2: "Tweede instelwaarde", p_f_curve: "Netfrequentie, P(f)",
      p_v_curve: "Netspanning, P(V)", infeed_limit: "Injectielimiet", fcr: "Frequentiereserve (FCR)",
      integral_local_frequency: "Lokale frequentieregeling",
      unbalanced_power_limitation: "Fase-onbalans", unreadable: "Niet leesbaar",
    },
    "sensor.condition": {
      ok: "OK", warning: "Waarschuwing", fault: "Fout", off: "Uit", unreadable: "Niet leesbaar",
    },
    "sensor.derating": {
      not_active: "Niet actief", none: "Geen", temperature: "Temperatuur", wmax_derating: "WMax",
      frequency: "Frequentie", pv_current_limitation: "PV-stroombegrenzing", unreadable: "Niet leesbaar",
    },
  };

  const STYLE = `
    :host { --accent: var(--energy-solar-color, #ff9800); }
  `;

  // ---- shared base ----------------------------------------------------------
  // The same in the Peblar EV, SMA Inverter and Novy Pureline Pro cards. A fix
  // here belongs in the other two as well.

  const HISTORY_HOURS = 24;
  const HISTORY_TTL_MS = 300000;
  const COMMIT_DELAY_MS = 400;
  const PENDING_MS = 10000;

  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));

  /** How far along its range a slider stands, for the coloured part of the track. */
  const fillOf = (value, min, max) =>
    `${(Math.max(0, Math.min(1, (value - min) / (max - min || 1))) * 100).toFixed(1)}%`;

  const BASE_STYLE = `
    :host { display: block; }
    ha-card { padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0;
      cursor: pointer; text-align: inherit; }
    button:disabled { cursor: default; opacity: 0.45; }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px; }
    .head { display: flex; align-items: center; gap: 12px; }
    .badge { flex: none; width: 42px; height: 42px; border-radius: 50%; display: flex;
      align-items: center; justify-content: center; color: var(--tone);
      background: color-mix(in srgb, var(--tone) 20%, transparent); }
    .names { flex: 1; min-width: 0; }
    .title { font-size: 1.1rem; font-weight: 500; }
    .sub { font-size: 0.9rem; color: var(--secondary-text-color); }
    .big { font-size: 1.6rem; font-weight: 500; white-space: nowrap; }
    .note { display: flex; gap: 8px; align-items: flex-start; font-size: 0.9rem; border-radius: 8px;
      padding: 8px 10px; background: color-mix(in srgb, var(--tone) 15%, transparent); }
    .note ha-icon { color: var(--tone); flex: none; --mdc-icon-size: 20px; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 32px; }
    .row .val { font-weight: 500; white-space: nowrap; }
    .slider { display: flex; flex-direction: column; gap: 2px; }
    input[type=range] { appearance: none; -webkit-appearance: none; width: 100%; height: 8px;
      margin: 10px 0; border-radius: 4px; cursor: pointer; background: linear-gradient(90deg,
        var(--accent) var(--fill), var(--divider-color, #e0e0e0) var(--fill)); }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px;
      border-radius: 50%; background: var(--accent); border: 2px solid #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); }
    input[type=range]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%;
      background: var(--accent); border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); }
    input[type=range].kelvin { background: linear-gradient(90deg, #ffb46b, #fff, #cfe2ff); }
    input[type=range]:disabled { opacity: 0.4; cursor: default; }
    .toggle { flex: none; width: 44px; height: 24px; border-radius: 12px; position: relative;
      background: var(--disabled-text-color, #bdbdbd); transition: background 0.15s; }
    .toggle::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px;
      height: 18px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
    .toggle[aria-checked=true] { background: var(--accent); }
    .toggle[aria-checked=true]::after { transform: translateX(20px); }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr));
      gap: 10px 12px; }
    .fact { min-width: 0; }
    .fact span { display: block; font-size: 0.8rem; color: var(--secondary-text-color); }
    .fact b { display: block; font-weight: 500; overflow-wrap: anywhere; }
    .warn { color: var(--warning-color, #ffa600); }
    .btns { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
    .btn { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px;
      padding: 4px 10px; border-radius: 10px; font-size: 0.9rem; text-align: center;
      background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); }
    .btn ha-icon { --mdc-icon-size: 20px; flex: none; }
    .btn.on { background: color-mix(in srgb, var(--accent) 25%, transparent); }
    .btn.danger { background: var(--error-color, #db4437); color: #fff; }
    .confirm { border: 1px solid var(--warning-color, #ffa600); border-radius: 10px; padding: 10px;
      display: flex; flex-direction: column; gap: 10px; font-size: 0.9rem; }
    .more { display: flex; align-items: center; justify-content: space-between; width: 100%;
      color: var(--secondary-text-color); font-size: 0.9rem; }
    .section { font-size: 0.9rem; font-weight: 500; border-top: 1px solid var(--divider-color);
      padding-top: 12px; }
    .details { display: flex; flex-direction: column; gap: 14px; }
    .plot { height: 56px; }
    .plot svg { width: 100%; height: 100%; display: block; }
    .plot path { vector-effect: non-scaling-stroke; }
    .legend { display: flex; gap: 14px; font-size: 0.8rem; color: var(--secondary-text-color); }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px;
      margin-right: 5px; background: var(--c); }
    .empty { color: var(--secondary-text-color); }
  `;

  class DeviceCard extends HTMLElement {
    constructor() {
      super();
      this._config = {};
      this._pending = {};
      this._timers = {};
      this._history = {};
      this._busy = new Set();
      this._open = false;
      this._confirm = null;
      this._dragging = false;
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML =
        `<style>${BASE_STYLE}${STYLE}</style><ha-card></ha-card>`;
      this._card = this.shadowRoot.querySelector("ha-card");
      this._card.addEventListener("click", (event) => this._onClick(event));
      this._card.addEventListener("input", (event) => this._onInput(event));
      this._card.addEventListener("change", (event) => this._onChange(event));
      this._card.addEventListener("pointercancel", () => { this._dragging = false; });
    }

    static getStubConfig() { return {}; }

    static getConfigForm() {
      return {
        schema: [
          { name: "device_id", selector: { device: { integration: DOMAIN } } },
          { name: "title", selector: { text: {} } },
          { name: "details", default: true, selector: { boolean: {} } },
        ],
        computeLabel: (schema, hass) => textFor(hass)[`label_${schema.name}`],
      };
    }

    setConfig(config) {
      this._config = { ...(config || {}) };
      this._entities = null;
      this._html = null;
      this._render();
    }

    set hass(hass) {
      const old = this._hass;
      this._hass = hass;
      if (!old || old.entities !== hass.entities) this._entities = null;
      // Every state change in the house arrives here; only ours matter.
      if (old && this._entities && old.locale === hass.locale
          && Object.values(this._entities).every((id) => old.states[id] === hass.states[id])) return;
      this._render();
    }

    connectedCallback() {
      this._clock = setInterval(() => this._render(), 60000);
      this._render();
    }

    disconnectedCallback() {
      clearInterval(this._clock);
      this._dragging = false;
      this._confirm = null;
    }

    getCardSize() { return 6; }

    getGridOptions() { return { columns: 12, min_columns: 6 }; }

    // ---- entities -----------------------------------------------------------

    /** "domain.translation_key" -> entity id, for the entities of one device. */
    _find() {
      if (this._entities) return this._entities;
      const own = Object.values((this._hass && this._hass.entities) || {})
        .filter((entry) => entry.platform === DOMAIN && entry.device_id && entry.translation_key);
      const device = this._config.device_id || (own[0] && own[0].device_id);
      const found = {};
      for (const entry of own) {
        if (entry.device_id !== device) continue;
        found[`${entry.entity_id.split(".")[0]}.${entry.translation_key}`] = entry.entity_id;
      }
      this._device = device;
      this._entities = found;
      return found;
    }

    _id(key) { return this._find()[key]; }

    _state(key) {
      const id = this._id(key);
      return id ? this._hass.states[id] : undefined;
    }

    /** The state, or null when there is nothing to show. */
    _value(key) {
      const state = this._state(key);
      return !state || state.state === "unknown" || state.state === "unavailable" ? null : state.state;
    }

    _num(key) {
      const value = parseFloat(this._value(key));
      return Number.isFinite(value) ? value : null;
    }

    _usable(key) {
      const state = this._state(key);
      return !!state && state.state !== "unavailable";
    }

    /** On or off; what was just asked for wins until the entity answers. */
    _isOn(key) {
      const asked = this._asked(key, "state");
      return (asked === undefined ? this._value(key) : asked) === "on";
    }

    // ---- what was just asked for -------------------------------------------

    _ask(key, what, value) {
      const id = `${key}|${what}`;
      this._pending[id] = { value, from: this._state(key), at: Date.now() };
      setTimeout(() => this._render(), PENDING_MS + 50);
    }

    _asked(key, what) {
      const id = `${key}|${what}`;
      const entry = this._pending[id];
      if (!entry) return undefined;
      // Any answer of the entity, or none for too long, ends the wait. A
      // write that has not been sent yet cannot have been answered.
      if (!this._timers[key + what]
          && (entry.from !== this._state(key) || Date.now() - entry.at > PENDING_MS)) {
        delete this._pending[id];
        return undefined;
      }
      return entry.value;
    }

    async _call(domain, service, data, key, what) {
      try {
        await this._hass.callService(domain, service, data);
      } catch (err) {
        // Home Assistant shows the error itself; the card goes back to the truth.
        if (key) delete this._pending[`${key}|${what}`];
        this._render();
      }
    }

    // ---- events -------------------------------------------------------------

    _onClick(event) {
      const target = event.target.closest("[data-do]");
      if (!target || target.disabled) return;
      const { do: action, key, option } = target.dataset;
      const id = key && this._id(key);
      if (action === "more") {
        if (id) this._moreInfo(id);
        return;
      }
      if (action === "details") this._open = !this._open;
      else if (action === "ask") this._confirm = key;
      else if (action === "cancel") this._confirm = null;
      else if (action === "press" && id) {
        this._confirm = null;
        this._press(key, id);
      } else if (action === "toggle" && id) {
        const on = !this._isOn(key);
        this._ask(key, "state", on ? "on" : "off");
        this._call(id.split(".")[0], on ? "turn_on" : "turn_off", { entity_id: id }, key, "state");
      } else if (action === "option" && id) {
        this._ask(key, "state", option);
        this._call("select", "select_option", { entity_id: id, option }, key, "state");
      }
      this._render();
    }

    async _press(key, id) {
      this._busy.add(key);
      await this._call("button", "press", { entity_id: id });
      this._busy.delete(key);
      this._render();
    }

    _moreInfo(entityId) {
      this.dispatchEvent(new CustomEvent("hass-more-info", {
        bubbles: true, composed: true, detail: { entityId },
      }));
    }

    _onInput(event) {
      const input = event.target;
      if (!input.dataset.slider) return;
      // No redraw while a slider is held: it would be pulled from under the finger.
      this._dragging = true;
      input.style.setProperty("--fill", fillOf(input.value, input.min, input.max));
      const label = input.closest(".slider").querySelector(".val");
      if (label) label.textContent = this._sliderText(input.dataset.slider, parseFloat(input.value));
    }

    _onChange(event) {
      const input = event.target;
      if (!input.dataset.slider) return;
      this._dragging = false;
      const { slider, key } = input.dataset;
      const value = parseFloat(input.value);
      const timer = key + slider;
      // Arrow keys report every step; only the last one is sent.
      clearTimeout(this._timers[timer]);
      this._timers[timer] = setTimeout(() => {
        delete this._timers[timer];
        this._ask(key, slider, value);
        this._slide(slider, key, value);
      }, COMMIT_DELAY_MS);
      this._ask(key, slider, value);
      this._render();
    }

    // ---- history ------------------------------------------------------------

    /** [[time, value], ...] of the last day, or null while there is none. */
    _series(key) {
      const id = this._id(key);
      if (!id || !this._hass.callWS) return null;
      const slot = this._history[id] || (this._history[id] = { at: 0, points: null });
      const now = Date.now();
      if (now - slot.at > HISTORY_TTL_MS) {
        slot.at = now;
        this._hass.callWS({
          type: "history/history_during_period",
          start_time: new Date(now - HISTORY_HOURS * 3600000).toISOString(),
          entity_ids: [id],
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        }).then((result) => {
          slot.points = (result[id] || [])
            .map((item) => [item.lu * 1000, parseFloat(item.s)]);
          this._render();
        }, () => {});
      }
      return slot.points;
    }

    /** One plot of `[key, colour, label]` lines on a common scale, from zero. */
    _plot(lines) {
      const end = Date.now();
      const start = end - HISTORY_HOURS * 3600000;
      const drawn = lines.map(([key, colour, label]) => ({ points: this._series(key), colour, label }))
        .filter((line) => line.points && line.points.some((p) => p[1] > 0));
      if (!drawn.length) return "";
      let top = 0;
      for (const line of drawn) {
        for (const p of line.points) if (p[1] > top) top = p[1];
      }
      const x = (time) => (Math.max(0, (time - start) / (end - start)) * 300).toFixed(1);
      const y = (value) => (100 - (Math.max(0, value) / top) * 96).toFixed(1);
      const paths = drawn.map(({ points, colour }) => {
        // A state holds until the next one: steps, with a gap where it was unknown.
        let d = "";
        let last = null;
        for (const [time, value] of points) {
          if (last !== null) d += `H${x(time)}`;
          if (!Number.isFinite(value)) { last = null; continue; }
          d += last === null ? `M${x(time)} ${y(value)}` : `V${y(value)}`;
          last = value;
        }
        if (last !== null) d += "H300";
        return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="1.5"/>`;
      }).join("");
      return `<div>
        <div class="plot"><svg viewBox="0 0 300 100" preserveAspectRatio="none">${paths}</svg></div>
        <div class="legend">${drawn.map((line) =>
          `<span style="--c:${line.colour}"><i></i>${esc(line.label)}</span>`).join("")}
          <span>${HISTORY_HOURS} ${esc(this._t.hours)}</span></div>
      </div>`;
    }

    // ---- formatting ---------------------------------------------------------

    get _t() { return textFor(this._hass); }

    _format(value, digits) {
      const language = (this._hass.locale && this._hass.locale.language) || "en";
      return value.toLocaleString(language, {
        minimumFractionDigits: digits, maximumFractionDigits: digits,
      });
    }

    _with(value, digits, unit) {
      return value === null ? "–" : `${this._format(value, digits)} ${unit}`;
    }

    _watt(value) {
      if (value === null) return "–";
      return Math.abs(value) >= 1000 ? this._with(value / 1000, 2, "kW") : this._with(value, 0, "W");
    }

    /** The state in words: ours where there is one, Home Assistant's otherwise. */
    _word(key) {
      const value = this._value(key);
      if (value === null) return "–";
      return this._optionWord(key, value);
    }

    _optionWord(key, value) {
      const own = (this._t.states[key] || {})[value];
      if (own) return own;
      const state = this._state(key);
      return this._hass.formatEntityState ? this._hass.formatEntityState(state, value) : value;
    }

    // ---- pieces -------------------------------------------------------------

    _head({ icon, tone, sub, big, key, title }) {
      const name = this._config.title === undefined ? title : this._config.title;
      return `<div class="head">
        <div class="badge" style="--tone:${tone}"><ha-icon icon="${icon}"></ha-icon></div>
        <button class="names" data-do="more" data-key="${key}">
          ${name ? `<div class="title">${esc(name)}</div>` : ""}<div class="sub">${esc(sub)}</div>
        </button>
        ${big ? `<div class="big">${esc(big)}</div>` : ""}
      </div>`;
    }

    _note(text, level = "warning") {
      const icon = level === "error" ? "mdi:alert-circle" : "mdi:alert";
      const tone = level === "error" ? "var(--error-color, #db4437)" : "var(--warning-color, #ffa600)";
      return `<div class="note" role="alert" style="--tone:${tone}"><ha-icon icon="${icon}"></ha-icon>
        <div>${esc(text)}</div></div>`;
    }

    _fact(label, text, key, warn = false) {
      if (!this._id(key)) return "";
      return `<button class="fact" data-do="more" data-key="${key}">
        <span>${esc(label)}</span><b class="${warn ? "warn" : ""}">${esc(text)}</b></button>`;
    }

    _facts(...facts) {
      const html = facts.join("");
      return html && `<div class="facts">${html}</div>`;
    }

    _toggle(label, key) {
      if (!this._id(key)) return "";
      return `<div class="row"><button data-do="more" data-key="${key}">${esc(label)}</button>
        <button class="toggle" role="switch" aria-checked="${this._isOn(key)}" aria-label="${esc(label)}"
          data-do="toggle" data-key="${key}" ${this._usable(key) ? "" : "disabled"}></button></div>`;
    }

    _slider({ label, key, slider, value, min, max, step, disabled = false, cls = "" }) {
      if (!this._id(key)) return "";
      const asked = this._asked(key, slider);
      const shown = asked === undefined ? value : asked;
      const at = shown === null ? Number(min) : Number(shown);
      return `<div class="slider">
        <div class="row"><button data-do="more" data-key="${key}">${esc(label)}</button>
          <span class="val">${shown === null ? "–" : esc(this._sliderText(slider, shown))}</span></div>
        <input type="range" class="${cls}" aria-label="${esc(label)}" data-slider="${slider}"
          data-key="${key}" min="${Number(min)}" max="${Number(max)}" step="${Number(step)}"
          value="${at}" style="--fill:${fillOf(at, min, max)}"
          ${disabled || !this._usable(key) ? "disabled" : ""}></div>`;
    }

    _button(label, icon, key, { confirm = false, on = false } = {}) {
      if (!this._id(key)) return "";
      const off = !this._usable(key) || this._busy.has(key);
      return `<button class="btn ${on ? "on" : ""}" data-do="${confirm ? "ask" : "press"}"
        data-key="${key}" ${off ? "disabled" : ""}><ha-icon icon="${icon}"></ha-icon>${
        esc(this._busy.has(key) ? this._t.busy : label)}</button>`;
    }

    /** The question a guarded button asks first, in place of the button row. */
    _question(texts) {
      const text = texts[this._confirm];
      if (!text) return "";
      return `<div class="confirm" role="alertdialog"><div>${esc(text)}</div><div class="btns">
        <button class="btn" data-do="cancel">${esc(this._t.cancel)}</button>
        <button class="btn danger" data-do="press" data-key="${this._confirm}">${esc(this._t.go_on)}</button>
      </div></div>`;
    }

    _options(label, key) {
      const state = this._state(key);
      if (!state) return "";
      const asked = this._asked(key, "state");
      const current = asked === undefined ? state.state : asked;
      return `<div class="slider"><div class="row"><span>${esc(label)}</span></div><div class="btns">${
        (state.attributes.options || []).map((option) =>
          `<button class="btn ${option === current ? "on" : ""}" aria-pressed="${option === current}"
            data-do="option" data-key="${key}" data-option="${esc(option)}">${
            esc(this._optionWord(key, option))}</button>`).join("")}</div></div>`;
    }

    _details(html) {
      if (this._config.details === false) return "";
      return `<button class="more" data-do="details" aria-expanded="${this._open}">
        <span>${esc(this._t.details)}</span>
        <ha-icon icon="mdi:chevron-${this._open ? "up" : "down"}"></ha-icon></button>
        ${this._open ? `<div class="details">${html()}</div>` : ""}`;
    }

    _render() {
      if (!this._hass || this._dragging) return;
      const found = this._find();
      const html = Object.keys(found).length
        ? this._body()
        : `<div class="empty">${esc(this._t.no_device)}</div>`;
      if (html === this._html) return;
      this._html = html;
      // A redraw replaces the elements; keep the keyboard where it was.
      const had = this.shadowRoot.activeElement;
      const mark = had && had.dataset && { ...had.dataset };
      this._card.innerHTML = html;
      if (mark) {
        const again = [...this._card.querySelectorAll("button, input")].find((element) =>
          Object.keys(mark).length > 0
          && Object.keys(mark).every((name) => element.dataset[name] === mark[name]));
        if (again) again.focus({ preventScroll: true });
      }
    }
  }

  const textFor = (hass) => {
    const language = (hass && hass.locale && hass.locale.language) || "en";
    return TEXT[language] || TEXT[language.split("-")[0]] || TEXT.en;
  };

  const register = (type, cls, name, description, documentationURL) => {
    if (!customElements.get(type)) customElements.define(type, cls);
    window.customCards = window.customCards || [];
    if (!window.customCards.some((card) => card.type === type)) {
      window.customCards.push({ type, name, description, preview: true, documentationURL });
    }
  };

  // ---- end of the shared base -----------------------------------------------

  class SmaInverterCard extends DeviceCard {
    _sliderText(slider, value) {
      return value >= this._max() ? this._t.no_limit : this._watt(value);
    }

    _slide(slider, key, value) {
      this._call("number", "set_value", { entity_id: this._id(key), value }, key, slider);
    }

    _max() {
      const limit = this._state("number.power_limit");
      return (limit && limit.attributes.max) || Infinity;
    }

    _body() {
      const t = this._t;
      const on = (key) => this._value(key) === "on";
      const down = on("binary_sensor.modbus_down");
      const ac = this._num("sensor.ac_power");
      const limitState = this._state("number.power_limit");
      const range = (limitState && limitState.attributes) || {};
      const limit = this._num("number.power_limit");
      const curtailed = limit !== null && limit < this._max();
      const mode = this._value("sensor.operating_mode");
      const condition = this._value("sensor.condition");
      let tone = "var(--disabled-text-color, #9e9e9e)";
      if (down || condition === "fault") tone = "var(--error-color, #db4437)";
      else if (ac > 0) tone = "var(--accent)";
      const sub = (ac > 0 ? t.producing : t.idle)
        + (curtailed ? ` · ${t.limited.replace("{w}", this._watt(limit))}` : "");
      const notes = [];
      if (down) notes.push(this._note(t.down, "error"));
      else if (curtailed) {
        // These only matter while a limit is asked for.
        if (mode !== null && mode !== "external_setpoint" && mode !== "unreadable") {
          notes.push(this._note(t.wrong_mode.replace("{mode}", this._word("sensor.operating_mode"))));
        } else if (on("binary_sensor.limit_blocked")) notes.push(this._note(t.blocked, "error"));
        else if (on("binary_sensor.readback_unusable")) notes.push(this._note(t.unusable));
        if (on("binary_sensor.fallback_not_armed")) notes.push(this._note(t.no_fallback));
      }
      const watt = (label, key) => this._fact(label, this._watt(this._num(key)), key);
      return [
        this._head({
          icon: "mdi:solar-power-variant", tone, sub, title: "SMA", key: "sensor.ac_power",
          big: this._watt(ac),
        }),
        ...notes,
        this._slider({
          label: t.limit, key: "number.power_limit", slider: "watt", value: limit,
          min: range.min ?? 0, max: range.max ?? 5000, step: range.step ?? 50,
        }),
        this._facts(
          watt(t.pv, "sensor.pv_power"),
          watt(t.applied, "sensor.power_limit_applied"),
          this._fact(t.source, this._word("sensor.limit_source"), "sensor.limit_source"),
          this._fact(t.total, this._with(this._num("sensor.total_yield"), 0, this._unit("sensor.total_yield")), "sensor.total_yield"),
        ),
        this._plot([
          ["sensor.pv_power", "var(--accent)", t.pv],
          ["sensor.ac_power", "var(--success-color, #43a047)", t.ac],
        ]),
        this._details(() => this._more(t)),
      ].join("");
    }

    _unit(key) {
      const state = this._state(key);
      return (state && state.attributes.unit_of_measurement) || "";
    }

    _more(t) {
      const plain = (label, key, digits) =>
        this._fact(label, this._with(this._num(key), digits, this._unit(key)), key);
      const word = (label, key) => this._fact(label, this._word(key), key);
      const question = this._question({
        "button.write_operating_mode": t.ask_mode.replace("{mode}", this._word("select.target_mode")),
        "button.write_fallback_config": t.ask_fallback.replace("{mode}", this._word("select.target_fallback_mode")),
      });
      return [
        `<div class="section">${esc(t.grid)}</div>`,
        this._facts(
          plain(t.voltage, "sensor.ac_voltage", 0),
          plain(t.current, "sensor.ac_current", 1),
          plain(t.apparent, "sensor.apparent_power", 0),
          plain(t.reactive, "sensor.reactive_power", 0),
          plain(t.frequency, "sensor.grid_frequency", 2),
        ),
        `<div class="section">${esc(t.settings)}</div>`,
        this._facts(
          word(t.mode, "sensor.operating_mode"),
          word(t.fallback, "sensor.fallback_mode"),
          plain(t.timeout, "sensor.fallback_timeout", 0),
        ),
        this._toggle(t.heartbeat, "switch.heartbeat"),
        this._options(t.target_mode, "select.target_mode"),
        this._options(t.target_fallback, "select.target_fallback_mode"),
        question || `<div class="btns">${
          this._button(t.write_mode, "mdi:content-save-alert", "button.write_operating_mode", { confirm: true })}${
          this._button(t.write_fallback, "mdi:content-save-alert", "button.write_fallback_config", { confirm: true })}</div>`,
        `<div class="section">${esc(t.diagnostics)}</div>`,
        this._facts(
          word(t.condition, "sensor.condition"),
          word(t.derating, "sensor.derating"),
          this._fact(t.message, this._value("sensor.message") ?? "–", "sensor.message"),
          this._fact(t.available, this._watt(this._num("sensor.available_power")), "sensor.available_power"),
        ),
        `<div class="btns">${this._button(t.refresh, "mdi:refresh", "button.refresh_diagnostics")}</div>`,
      ].join("");
    }
  }

  register("sma-inverter-card", SmaInverterCard, "SMA Inverter",
    "The SMA inverter: what it produces, the power limit, and what holds it back.",
    "https://github.com/bwynants/hass-sma-invertor/blob/main/docs/dashboard-card.md");
})();
