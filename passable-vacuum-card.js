/**
 * Passable Vacuum Card
 * Version: 2.5.1
 * GitHub: https://github.com/GBear09/passable-vacuum-card
 *
 * Passable design-system robot vacuum card featuring model-accurate Roborock Q Revo &
 * Multifunctional Dock visuals, interactive multi-floor map with room/zone/pin/routine modes,
 * compact "summary" overview mode, and a responsive 4-tab Command Center (Map, Controls & Dock,
 * Schedule, Health).
 */

const CARD_VERSION = "2.5.1";

const VACUUM_TABS = [
  { id: "map", label: "Map", icon: "mdi:map-outline" },
  { id: "controls", label: "Controls & Dock", icon: "mdi:tune-variant" },
  { id: "scheduling", label: "Schedule", icon: "mdi:calendar-clock" },
  { id: "diagnostics", label: "Health", icon: "mdi:heart-pulse" },
];

const LitElement = Object.getPrototypeOf(
  customElements.get("ha-panel-lovelace") ||
    customElements.get("hui-entities-card") ||
    customElements.get("hui-masonry-view") ||
    customElements.get("hc-main")
);
const html = LitElement.prototype.html;
const css = LitElement.prototype.css;
const svg =
  LitElement.prototype.svg ||
  ((strings, ...values) => {
    const result = html(strings, ...values);
    if (result && typeof result === "object") {
      return Object.assign({}, result, { _$litType$: 2, type: "svg" });
    }
    return result;
  });

console.info(
  `%c PASSABLE-VACUUM-CARD %c v${CARD_VERSION} IS LOADED `,
  "color: white; background: #0284c7; font-weight: bold; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #0284c7; background: #e0f2fe; font-weight: bold; padding: 2px 6px; border-radius: 0 4px 4px 0;"
);

function validRoomLabel(val, fallback = "") {
  const raw = String(val || "").trim();
  if (!raw || ["unknown", "unavailable", "none", "null"].includes(raw.toLowerCase())) {
    return fallback;
  }
  return raw;
}

function formatSettingName(val) {
  if (typeof val !== "string") return val;
  return val
    .replace(/_/g, " ")
    .replace(/\bplus\b/gi, "+")
    .replace(/\bvac and mop\b/gi, "Vac & Mop")
    .replace(/\b\w/g, (l) => l.toUpperCase());
}

function formatDryingTime(timeInSeconds) {
  const num = parseInt(timeInSeconds, 10);
  if (isNaN(num) || num <= 0) return "";
  const h = Math.floor(num / 3600);
  const m = Math.floor((num % 3600) / 60);
  return `${h > 0 ? `${h}h ` : ""}${m}m`;
}

function formatDurationMins(rawMins) {
  const num = parseFloat(rawMins);
  if (isNaN(num) || num <= 0) return "--";
  const mins = Math.round(num);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatRelativeTime(timestamp) {
  if (!timestamp || timestamp === "unavailable" || timestamp === "unknown") return "--";
  const then = new Date(timestamp);
  if (isNaN(then.getTime())) return String(timestamp);
  const diffSec = Math.max(0, Math.floor((Date.now() - then.getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

class PassableVacuumCard extends LitElement {
  static getConfigElement() {
    return document.createElement("passable-vacuum-card-editor");
  }

  static getStubConfig(hass, entities, entitiesFallback) {
    let vacuumEntity = "";
    if (entities && entities.length > 0) {
      vacuumEntity = entities.find((e) => e.startsWith("vacuum.")) || "";
    }
    if (!vacuumEntity && hass && hass.states) {
      vacuumEntity = Object.keys(hass.states).find((e) => e.startsWith("vacuum.")) || "";
    }
    if (!vacuumEntity && entitiesFallback && entitiesFallback.length > 0) {
      vacuumEntity = entitiesFallback.find((e) => e.startsWith("vacuum.")) || "";
    }
    let mapCamera = "";
    if (hass && hass.states) {
      mapCamera =
        Object.keys(hass.states).find(
          (e) =>
            (e.startsWith("camera.") || e.startsWith("image.")) &&
            (e.toLowerCase().includes("custom") || e.toLowerCase().includes("map"))
        ) || "";
    }
    return {
      entity: vacuumEntity,
      map_camera: mapCamera,
      display_mode: "full",
      detail_mode: "expand",
      alert_layout: "auto",
      layout: "hero",
      show_summary_strip: true,
      show_footer_strip: true,
    };
  }

  static get properties() {
    return {
      hass: { attribute: false },
      config: { state: true },
      _activeTab: { state: true },
      _animDirection: { state: true },
      _modalOpen: { state: true },
      _trayExpanded: { state: true },
      _mapZoom: { state: true },
      _mapPan: { state: true },
      _isPanning: { state: true },
      _mapMode: { state: true },
      _repeats: { state: true },
      _customZone: { state: true },
      _selectedRoomIds: { state: true },
      _targetPin: { state: true },
      _selectedRoutineId: { state: true },
      _showRoutinePopup: { state: true },
      _mapLocked: { state: true },
      _imgInfo: { state: true },
      _activePopup: { state: true },
      _sliderVal: { state: true },
      _zoneDrag: { state: true },
      _toastMsg: { state: true },
      _pendingFloor: { state: true },
      _jobMode: { state: true },
      _jobFanSpeed: { state: true },
      _jobMopIntensity: { state: true },
      _jobMopMode: { state: true },
      _isStartingClean: { state: true },
    };
  }

  constructor() {
    super();
    this._activeTab = "map";
    this._animDirection = "none";
    this._modalOpen = false;
    this._trayExpanded = false;
    this._mapZoom = 1;
    this._mapPan = { x: 0, y: 0 };
    this._isPanning = false;
    this._panStart = { x: 0, y: 0 };
    this._mapMode = "rooms";
    this._repeats = 1;
    this._customZone = null;
    this._zoneDrag = null;
    this._selectedRoomIds = [];
    this._targetPin = null;
    this._selectedRoutineId = null;
    this._showRoutinePopup = false;
    this._mapLocked = true;
    this._imgInfo = { w: 800, h: 800, url: null, loaded: false };
    this._activePopup = null;
    this._sliderVal = 0;
    this._toastMsg = null;
    this._pendingFloor = null;
    this._jobMode = null;
    this._jobFanSpeed = null;
    this._jobMopIntensity = null;
    this._jobMopMode = null;
    this._isStartingClean = false;
    this._floorSyncTimer = null;
    this._queuedFloorAction = null;
    this._mapDimCache = {};
    this._preloadedUrls = new Set();
    this._hasRenderedData = false;
    this._cachedConfigRef = null;
    this._cachedStateCount = 0;
    this._entityMap = null;
    this._cachedBaseName = null;
    this._boundMapEl = null;
    this._toastTimer = null;
    this._closeModalTimer = null;
    this._swipeResetTimer = null;
    this._popupTouchStartY = undefined;
    this._popupTouchStartX = undefined;
    this._popupTouchCurrentY = undefined;
    this._popupTouchTarget = null;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
    this._scrollLockedElements = null;
    this._scrollGuardOverlay = null;
    this._guardTouchY = 0;
    this._guardTouchX = 0;
    this._wheelHandler = this._handleWheel.bind(this);
    this._touchStartHandler = this._handleTouchStart.bind(this);
    this._touchMoveHandler = this._handleTouchMove.bind(this);
    this._touchEndHandler = this._handleTouchEnd.bind(this);
    this._onOverlayWheel = this._onOverlayWheel.bind(this);
    this._onOverlayTouchStart = this._onOverlayTouchStart.bind(this);
    this._onOverlayTouchMove = this._onOverlayTouchMove.bind(this);
    this._onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        if (this._activePopup || this._showRoutinePopup) {
          this._activePopup = null;
          this._showRoutinePopup = false;
        } else if (this._modalOpen) {
          this._closeModal();
        }
      }
    };
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration.");
    }
    const displayMode = config.display_mode === "summary" ? "summary" : "full";
    const detailMode = String(config.detail_mode || "expand").toLowerCase() === "popup" ? "popup" : "expand";
    const rawAlertLayout = String(config.alert_layout || "auto").toLowerCase();
    const alertLayout = ["auto", "strip", "compact", "badge"].includes(rawAlertLayout) ? rawAlertLayout : "auto";
    const defaultShowHeader = displayMode === "full";
    this.config = {
      display_mode: displayMode,
      detail_mode: detailMode,
      alert_layout: alertLayout,
      layout: config.layout === "rings" ? "rings" : "hero",
      show_header:
        config.show_header !== undefined
          ? config.show_header !== false
          : defaultShowHeader,
      show_summary_strip: config.show_summary_strip !== false,
      show_footer_strip: config.show_footer_strip !== false,
      map_height: config.map_height || 380,
      ...config,
      detail_mode: detailMode,
      alert_layout: alertLayout,
    };
    if (detailMode === "popup") {
      this._trayExpanded = false;
    }
    this._entityMap = null;
    this._cachedConfigRef = null;
    this._cachedStateCount = 0;
    if (this.hass) {
      this._ensureDiscovered();
    }
  }

  _resolveAlertLayout() {
    const mode = String(this.config?.alert_layout || "auto").toLowerCase();
    if (mode === "strip" || mode === "compact" || mode === "badge") return mode;
    return this.config?.detail_mode === "popup" ? "compact" : "strip";
  }

  getCardSize() {
    if (this.config?.display_mode === "summary") return 4;
    return 9;
  }

  getGridOptions() {
    return {
      columns: 12,
      min_columns: 6,
      rows: "auto",
      min_rows: 2,
    };
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("keydown", this._onKeyDown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this._onKeyDown);
    this._detachMapListeners();
    this._detachOverlayScrollGuard();
    this._unlockBackgroundScroll();
    clearTimeout(this._toastTimer);
    clearTimeout(this._closeModalTimer);
    clearTimeout(this._swipeResetTimer);
    clearTimeout(this._floorSyncTimer);
  }

  _ensureDiscovered() {
    if (!this.hass || !this.hass.states || !this.config) return;
    const stateCount = Object.keys(this.hass.states).length;
    if (
      !this._entityMap ||
      Object.keys(this._entityMap).length === 0 ||
      this._cachedConfigRef !== this.config ||
      this._cachedStateCount !== stateCount
    ) {
      this._discoverEntities();
      this._cachedConfigRef = this.config;
      this._cachedStateCount = stateCount;
    }
    this._preloadFloorMaps();
  }

  _preloadFloorMaps() {
    const candidates = [...(this._entityMap?.mapImages || [])];
    if (this.config?.map_camera && !candidates.includes(this.config.map_camera)) {
      candidates.push(this.config.map_camera);
    }
    for (const mapEntId of candidates) {
      const url = this.hass?.states?.[mapEntId]?.attributes?.entity_picture;
      if (!url || this._preloadedUrls.has(url)) continue;
      this._preloadedUrls.add(url);
      const img = new Image();
      img.onload = () => {
        this._mapDimCache = {
          ...this._mapDimCache,
          [mapEntId]: {
            w: img.naturalWidth || 800,
            h: img.naturalHeight || 800,
            url,
            loaded: true,
          },
        };
        this.requestUpdate();
      };
      img.src = url;
    }
  }

  updated(changedProps) {
    if (this._pendingFloor && this._entityMap?.selectedMap) {
      const curFloor = this.hass?.states?.[this._entityMap.selectedMap]?.state;
      if (curFloor === this._pendingFloor) {
        this._pendingFloor = null;
        clearTimeout(this._floorSyncTimer);
        if (this._queuedFloorAction) {
          const fn = this._queuedFloorAction;
          this._queuedFloorAction = null;
          fn();
        }
      }
    }
    this._bindMapContainer();
    if (this._modalOpen && this.config?.display_mode === "summary") {
      this._attachOverlayScrollGuard();
    } else {
      this._detachOverlayScrollGuard();
    }
  }

  shouldUpdate(changedProps) {
    if (!changedProps.has("hass")) return true;
    for (const key of changedProps.keys()) {
      if (key !== "hass") return true;
    }
    const oldHass = changedProps.get("hass");
    const newHass = this.hass;
    if (!oldHass || !newHass || !oldHass.states || !newHass.states || !this.config) {
      return true;
    }
    if (!this._hasRenderedData || !this._entityMap) {
      return true;
    }
    if (Object.keys(oldHass.states).length !== Object.keys(newHass.states).length) {
      this._entityMap = null;
      return true;
    }
    const watched = new Set();
    if (this.config.entity) watched.add(this.config.entity);
    if (this.config.map_camera) watched.add(this.config.map_camera);
    if (this._entityMap) {
      Object.values(this._entityMap).forEach((val) => {
        if (typeof val === "string") watched.add(val);
        else if (Array.isArray(val)) val.forEach((v) => watched.add(v));
      });
    }
    [
      this.config?.grid_status_entity || "binary_sensor.power_grid_status",
      "input_boolean.cleaning_enable_schedule",
      "input_boolean.cleaning_enable_post_dinner",
      "input_boolean.cleaning_post_dinner_clean_canceled",
      "input_select.cleaning_routine_sunday",
      "input_select.cleaning_routine_monday",
      "input_select.cleaning_routine_tuesday",
      "input_select.cleaning_routine_wednesday",
      "input_select.cleaning_routine_thursday",
      "input_select.cleaning_routine_friday",
      "input_select.cleaning_routine_saturday",
    ].forEach((id) => watched.add(id));

    for (const id of watched) {
      if (oldHass.states[id] !== newHass.states[id]) {
        return true;
      }
    }
    return false;
  }

  _isGridOutageActive() {
    const gridId = this.config?.grid_status_entity || "binary_sensor.power_grid_status";
    const st = this.hass?.states?.[gridId]?.state;
    if (!st) return false;
    return [
      "off",
      "off_grid",
      "off_grid_unintentional",
      "off_grid_intentional",
      "islanded",
      "dsm_off_grid",
      "panel_backup",
      "backup",
    ].includes(String(st).toLowerCase());
  }

  _bindMapContainer() {
    const mapEl = this.shadowRoot?.querySelector("#map-container") || null;
    if (mapEl === this._boundMapEl) return;
    this._detachMapListeners();
    if (mapEl) {
      mapEl.addEventListener("wheel", this._wheelHandler, { passive: false });
      mapEl.addEventListener("touchstart", this._touchStartHandler, { passive: false });
      mapEl.addEventListener("touchmove", this._touchMoveHandler, { passive: false });
      mapEl.addEventListener("touchend", this._touchEndHandler);
      this._boundMapEl = mapEl;
    }
  }

  _detachMapListeners() {
    if (!this._boundMapEl) return;
    this._boundMapEl.removeEventListener("wheel", this._wheelHandler);
    this._boundMapEl.removeEventListener("touchstart", this._touchStartHandler);
    this._boundMapEl.removeEventListener("touchmove", this._touchMoveHandler);
    this._boundMapEl.removeEventListener("touchend", this._touchEndHandler);
    this._boundMapEl = null;
  }

  // =========================================================================
  // FEEDBACK & MODAL SCROLL LOCK
  // =========================================================================

  _fireHaptic(type = "light") {
    const event = new Event("haptic", { bubbles: true, composed: true });
    event.detail = type;
    this.dispatchEvent(event);
  }

  _showToast(msg) {
    this._toastMsg = msg;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._toastMsg = null;
    }, 2400);
  }

  _openModal(tab = "map", ev = null) {
    if (ev) ev.stopPropagation();
    this._fireHaptic("light");
    clearTimeout(this._closeModalTimer);
    clearTimeout(this._swipeResetTimer);
    this._activeTab = tab || "map";
    this._animDirection = "none";
    if (this.config?.display_mode !== "summary") {
      this.requestUpdate();
      return;
    }
    this._modalOpen = true;
    this._lockBackgroundScroll();
  }

  _closeModal() {
    this._fireHaptic("light");
    clearTimeout(this._swipeResetTimer);
    const overlay = this.shadowRoot?.querySelector(".popup-overlay.modal-shell");
    const content = this.shadowRoot?.querySelector(".popup-content.modal-shell-card");
    if (overlay) overlay.classList.add("closing");
    if (content) content.classList.add("closing");
    clearTimeout(this._closeModalTimer);
    this._closeModalTimer = setTimeout(() => {
      this._modalOpen = false;
      this._detachOverlayScrollGuard();
      this._unlockBackgroundScroll();
      this.requestUpdate();
    }, 180);
  }

  _switchTab(tabId) {
    if (this._activeTab === tabId) return;
    const order = VACUUM_TABS.map((t) => t.id);
    const curIdx = order.indexOf(this._activeTab);
    const nextIdx = order.indexOf(tabId);
    this._animDirection = nextIdx > curIdx ? "slide-left" : "slide-right";
    this._activeTab = tabId;
    this._fireHaptic("light");
  }

  _lockBackgroundScroll() {
    if (this._scrollLockedElements) return;
    const lockMap = (window.__passableScrollLocks = window.__passableScrollLocks || new Map());
    const targets = new Set();
    if (document.documentElement) targets.add(document.documentElement);
    if (document.body) targets.add(document.body);
    if (document.scrollingElement) targets.add(document.scrollingElement);
    let node = this.parentNode;
    while (node) {
      if (node.nodeType === 1) {
        const oy = window.getComputedStyle(node).overflowY;
        if (oy === "auto" || oy === "scroll" || oy === "overlay" || node.id === "view") {
          targets.add(node);
        }
      }
      node = node.parentNode || node.host || null;
    }
    const locked = [];
    targets.forEach((el) => {
      let entry = lockMap.get(el);
      if (!entry) {
        entry = {
          count: 0,
          overflow: el.style.overflow,
          overflowY: el.style.overflowY,
          overscrollBehavior: el.style.overscrollBehavior,
        };
        lockMap.set(el, entry);
      }
      if (entry.count === 0) {
        el.style.overflowY = "hidden";
        el.style.overscrollBehavior = "none";
      }
      entry.count += 1;
      locked.push(el);
    });
    this._scrollLockedElements = locked;
  }

  _unlockBackgroundScroll() {
    if (!this._scrollLockedElements) return;
    const lockMap = window.__passableScrollLocks;
    this._scrollLockedElements.forEach((el) => {
      const entry = lockMap && lockMap.get(el);
      if (!entry) return;
      entry.count -= 1;
      if (entry.count <= 0) {
        el.style.overflow = entry.overflow;
        el.style.overflowY = entry.overflowY;
        el.style.overscrollBehavior = entry.overscrollBehavior;
        lockMap.delete(el);
      }
    });
    this._scrollLockedElements = null;
  }

  _attachOverlayScrollGuard() {
    const overlay = this.shadowRoot?.querySelector(".popup-overlay.modal-shell");
    if (overlay === this._scrollGuardOverlay) return;
    this._detachOverlayScrollGuard();
    if (!overlay) return;
    overlay.addEventListener("wheel", this._onOverlayWheel, { passive: false });
    overlay.addEventListener("touchstart", this._onOverlayTouchStart, { passive: true });
    overlay.addEventListener("touchmove", this._onOverlayTouchMove, { passive: false });
    this._scrollGuardOverlay = overlay;
  }

  _detachOverlayScrollGuard() {
    if (!this._scrollGuardOverlay) return;
    this._scrollGuardOverlay.removeEventListener("wheel", this._onOverlayWheel);
    this._scrollGuardOverlay.removeEventListener("touchstart", this._onOverlayTouchStart);
    this._scrollGuardOverlay.removeEventListener("touchmove", this._onOverlayTouchMove);
    this._scrollGuardOverlay = null;
  }

  _findModalScrollContainer(ev, overlay) {
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    const contentEl = overlay ? overlay.querySelector(".popup-content.modal-shell-card") : null;
    if (!contentEl || !path.includes(contentEl)) return null;
    for (const el of path) {
      if (el === overlay) break;
      if (!el || el.nodeType !== 1 || !contentEl.contains(el)) continue;
      const oy = window.getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight + 1) {
        return el;
      }
    }
    return null;
  }

  _onOverlayWheel(ev) {
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    if (path.some((el) => el?.id === "map-container")) return;
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((ev.deltaY < 0 && atTop) || (ev.deltaY > 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _onOverlayTouchStart(ev) {
    if (ev.touches && ev.touches.length === 1) {
      this._guardTouchY = ev.touches[0].clientY;
      this._guardTouchX = ev.touches[0].clientX;
    }
  }

  _onOverlayTouchMove(ev) {
    if (!ev.touches || ev.touches.length !== 1) return;
    const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
    if (path.some((el) => el?.id === "map-container" || el?.tagName === "SELECT" || (el?.tagName === "INPUT" && el.type === "range"))) return;
    const curY = ev.touches[0].clientY;
    const curX = ev.touches[0].clientX;
    const dy = curY - this._guardTouchY;
    const dx = curX - this._guardTouchX;
    this._guardTouchY = curY;
    this._guardTouchX = curX;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) return;
    const scroller = this._findModalScrollContainer(ev, this._scrollGuardOverlay);
    if (!scroller) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((dy > 0 && atTop) || (dy < 0 && atBottom)) {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  _handlePopupTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    const path = typeof e.composedPath === "function" ? e.composedPath() : [];
    if (path.some((el) => el?.id === "map-container" || el?.tagName === "INPUT" || el?.tagName === "SELECT")) return;
    const popupContent = e.currentTarget;
    const scrollArea = popupContent.querySelector(".modal-scroll-area");
    if (scrollArea && e.target && scrollArea.contains(e.target) && scrollArea.scrollTop > 0) return;
    clearTimeout(this._swipeResetTimer);
    this._popupTouchStartY = e.touches[0].clientY;
    this._popupTouchStartX = e.touches[0].clientX;
    this._popupTouchCurrentY = this._popupTouchStartY;
    this._popupTouchTarget = popupContent;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
  }

  _handlePopupTouchMove(e) {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget || this._popupTouchLockedHorizontal) return;
    if (!e.touches || e.touches.length !== 1) return;
    const popupContent = this._popupTouchTarget;
    const curY = e.touches[0].clientY;
    const curX = e.touches[0].clientX;
    const dy = curY - this._popupTouchStartY;
    const dx = curX - (this._popupTouchStartX ?? curX);
    if (!this._popupTouchDragging) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
        this._popupTouchLockedHorizontal = true;
        return;
      }
      if (dy > 6) {
        this._popupTouchDragging = true;
        popupContent.style.animation = "none";
        popupContent.style.transition = "none";
      } else {
        return;
      }
    }
    if (dy > 0) {
      if (e.cancelable) e.preventDefault();
      this._popupTouchCurrentY = curY;
      popupContent.style.transform = `translateY(${dy}px)`;
    }
  }

  _handlePopupTouchEnd() {
    if (this._popupTouchStartY === undefined || !this._popupTouchTarget) return;
    const popupContent = this._popupTouchTarget;
    const deltaY = this._popupTouchDragging && this._popupTouchCurrentY !== undefined
      ? this._popupTouchCurrentY - this._popupTouchStartY
      : 0;
    const wasDragging = this._popupTouchDragging;
    this._popupTouchStartY = undefined;
    this._popupTouchStartX = undefined;
    this._popupTouchCurrentY = undefined;
    this._popupTouchTarget = null;
    this._popupTouchDragging = false;
    this._popupTouchLockedHorizontal = false;
    if (deltaY > 80) {
      this._closeModal();
    } else if (wasDragging) {
      popupContent.style.transition = "transform 250ms cubic-bezier(0.2, 0, 0, 1)";
      popupContent.style.transform = "translateY(0px)";
      this._swipeResetTimer = setTimeout(() => {
        popupContent.style.transition = "";
        popupContent.style.transform = "";
      }, 250);
    }
  }

  // =========================================================================
  // ENTITY DISCOVERY & TELEMETRY
  // =========================================================================

  _discoverEntities() {
    if (!this.hass || !this.config) return;
    const vacuumId = this.config.entity || "";
    if (!vacuumId) {
      this._entityMap = {};
      this._cachedBaseName = "";
      return;
    }
    const baseName = vacuumId.split(".")[1] || "";
    const cleanBase = baseName.replace(/_vacuum|_robot/g, "");
    this._cachedBaseName = baseName;

    const findEnt = (configVal, domains, keywords) => {
      if (configVal && String(configVal).trim() !== "") return String(configVal).trim();
      const domainArr = Array.isArray(domains) ? domains : [domains];
      const allIds = Object.keys(this.hass.states);

      for (const d of domainArr) {
        const domainEntities = allIds.filter((e) => e.startsWith(`${d}.`));
        for (const entity of domainEntities) {
          const objId = entity.split(".")[1] || "";
          if (objId.startsWith(baseName) && keywords.some((kw) => objId.toLowerCase().includes(kw))) {
            return entity;
          }
        }
        for (const entity of domainEntities) {
          const objId = entity.split(".")[1] || "";
          if (objId.includes(cleanBase) && keywords.some((kw) => objId.toLowerCase().includes(kw))) {
            return entity;
          }
        }
        for (const entity of domainEntities) {
          const objId = entity.split(".")[1] || "";
          if (keywords.some((kw) => objId.toLowerCase().includes(kw))) {
            return entity;
          }
        }
      }
      return null;
    };

    const c = this.config;
    const mapImages = Object.keys(this.hass.states).filter(
      (e) => (e.startsWith("image.") || e.startsWith("camera.")) && e.toLowerCase().includes(cleanBase)
    );

    this._entityMap = {
      cleaningMode: findEnt(c.options?.cleaning_mode, "select", ["cleaning_mode"]),
      mopIntensity: findEnt(c.options?.mop_intensity, "select", ["mop_intensity", "water_level"]),
      mopMode: findEnt(c.options?.mop_mode, "select", ["mop_route", "mop_mode", "route"]),
      filter: findEnt(c.sensors?.filter, "sensor", ["filter_time_left", "filter"]),
      mainBrush: findEnt(c.sensors?.main_brush, "sensor", ["main_brush_time_left", "main_brush"]),
      sideBrush: findEnt(c.sensors?.side_brush, "sensor", ["side_brush_time_left", "side_brush"]),
      sensorDirty: findEnt(c.sensors?.sensors, "sensor", ["sensor_time_left", "sensor_dirty"]),
      strainer: findEnt(c.sensors?.strainer, "sensor", ["strainer_time_left", "strainer"]),
      battery: findEnt(c.sensors?.battery, "sensor", ["battery"]),
      charging: findEnt(c.sensors?.charging, ["binary_sensor", "sensor"], ["_charging", "battery_state"]),
      cleaningBinary: findEnt(c.sensors?.cleaning, "binary_sensor", ["_cleaning"]),
      status: findEnt(c.sensors?.status, "sensor", ["_status"]),
      currentRoom: findEnt(c.sensors?.current_room, "sensor", ["current_room"]),
      cleaningProgress: findEnt(c.sensors?.cleaning_progress, "sensor", ["cleaning_progress"]),
      cleaningArea: findEnt(c.sensors?.cleaning_area, "sensor", ["_cleaning_area"]),
      cleaningTime: findEnt(c.sensors?.cleaning_time, "sensor", ["_cleaning_time"]),
      lastCleanBegin: findEnt(c.sensors?.last_clean_begin, "sensor", ["last_clean_begin"]),
      lastCleanEnd: findEnt(c.sensors?.last_clean_end, "sensor", ["last_clean_end"]),
      totalArea: findEnt(c.sensors?.total_cleaning_area, "sensor", ["total_cleaning_area"]),
      totalCount: findEnt(c.sensors?.total_cleaning_count, "sensor", ["total_cleaning_count"]),
      totalTime: findEnt(c.sensors?.total_cleaning_time, "sensor", ["total_cleaning_time"]),
      vacuumError: findEnt(c.sensors?.vacuum_error, "sensor", ["vacuum_error"]),
      mopAttached: findEnt(null, "binary_sensor", ["mop_attached"]),
      waterBoxAttached: findEnt(null, "binary_sensor", ["water_box_attached"]),
      waterShortage: findEnt(null, "binary_sensor", ["water_shortage"]),
      childLock: findEnt(c.options?.child_lock, ["switch", "input_boolean"], ["child_lock"]),
      emptyMode: findEnt(c.options?.empty_mode, ["select", "input_select"], ["empty_mode", "dust_collection"]),
      cleanWater: findEnt(c.sensors?.clean_water, ["binary_sensor", "sensor"], ["clean_water"]),
      dirtyWater: findEnt(c.sensors?.dirty_water, ["binary_sensor", "sensor"], ["dirty_water"]),
      dockError: findEnt(c.sensors?.dock_error, ["sensor", "binary_sensor"], ["dock_error"]),
      mopDryingSensor: findEnt(c.sensors?.mop_drying, "binary_sensor", ["mop_drying"]),
      dockMopDryingSwitch: findEnt(c.options?.dock_mop_drying, "switch", ["dock_mop_drying"]),
      dockMopWashingSwitch: findEnt(c.options?.dock_mop_washing, "switch", ["dock_mop_washing"]),
      dockDustEmptyingSwitch: findEnt(c.options?.dock_dust_emptying, "switch", ["dock_dust_emptying"]),
      resolveDockErrorBtn: findEnt(c.buttons?.resolve_dock_error, "button", ["resolve_dock_error"]),
      mopDryingTime: findEnt(c.sensors?.mop_drying_time, "sensor", ["mop_drying_remaining", "drying_time"]),
      dndSwitch: findEnt(c.options?.dnd_switch, "switch", ["do_not_disturb"]),
      dndBegin: findEnt(c.options?.dnd_begin, "time", ["do_not_disturb_begin"]),
      dndEnd: findEnt(c.options?.dnd_end, "time", ["do_not_disturb_end"]),
      volume: findEnt(c.options?.volume, ["number", "input_number"], ["volume"]),
      selectedMap: findEnt(c.options?.selected_map, ["select", "input_select"], ["selected_map"]),
      postDinnerEnable: this.hass.states["input_boolean.cleaning_enable_post_dinner"]
        ? "input_boolean.cleaning_enable_post_dinner"
        : null,
      postDinnerCanceled: this.hass.states["input_boolean.cleaning_post_dinner_clean_canceled"]
        ? "input_boolean.cleaning_post_dinner_clean_canceled"
        : null,
      resetFilter: findEnt(c.buttons?.reset_filter, "button", ["reset_air_filter", "reset_filter"]),
      resetMainBrush: findEnt(c.buttons?.reset_main_brush, "button", ["reset_main_brush"]),
      resetSideBrush: findEnt(c.buttons?.reset_side_brush, "button", ["reset_side_brush"]),
      resetSensor: findEnt(c.buttons?.reset_sensor, "button", ["reset_sensor"]),
      resetStrainer: findEnt(c.buttons?.reset_strainer, "button", ["reset_strainer"]),
      mapImages,
    };
  }

  _resolveActiveMapEntityId(selectedMapState) {
    const configured = this.config.map_camera || null;
    const candidates = this._entityMap?.mapImages || [];
    if (selectedMapState && candidates.length > 0) {
      const slug = selectedMapState.toLowerCase().replace(/\s+/g, "_");
      const customMatch = candidates.find(
        (id) => id.toLowerCase().includes(slug) && id.toLowerCase().includes("_custom")
      );
      if (customMatch) return customMatch;
      const anyFloorMatch = candidates.find((id) => id.toLowerCase().includes(slug));
      if (anyFloorMatch) return anyFloorMatch;
    }
    return configured || candidates[0] || null;
  }

  get data() {
    this._ensureDiscovered();
    if (!this.hass || !this.config || !this._entityMap) return null;
    const vacuumId = this.config.entity;
    const vacuumStateObj = this.hass.states[vacuumId];
    if (!vacuumStateObj) return null;

    const getE = (id) => (id ? this.hass.states[id] || null : null);
    const attributes = vacuumStateObj.attributes || {};
    const vacuumName = this.config.title || attributes.friendly_name || "Roborock Q Revo";
    const selectedMapObj = getE(this._entityMap.selectedMap);
    const activeFloor = this._pendingFloor || selectedMapObj?.state || null;
    const isSyncingFloor = Boolean(
      this._pendingFloor && selectedMapObj && selectedMapObj.state !== this._pendingFloor
    );
    const mapId = this._resolveActiveMapEntityId(activeFloor);
    const mapStateObj = mapId ? this.hass.states[mapId] : null;

    let batteryLevel = attributes.battery_level ?? attributes.battery ?? 0;
    const batEnt = getE(this._entityMap.battery);
    if (batEnt && !isNaN(parseInt(batEnt.state, 10))) {
      batteryLevel = parseInt(batEnt.state, 10);
    }

    const statusEnt = getE(this._entityMap.status);
    const statusVal = String(statusEnt?.state || vacuumStateObj.state || "").toLowerCase();
    const chargingEnt = getE(this._entityMap.charging);
    const isCharging = chargingEnt
      ? chargingEnt.state === "on" || chargingEnt.state === "charging"
      : statusVal === "charging";
    const isActivelyCharging =
      isCharging && batteryLevel < 100 && statusVal !== "charging_complete";

    let mapData = { rooms: [], calibration: null };
    if (mapStateObj?.attributes) {
      const attrs = mapStateObj.attributes;
      mapData.calibration = attrs.calibration_points || null;
      if (attrs.rooms) {
        mapData.rooms = Object.keys(attrs.rooms).map((key) => ({
          id: attrs.rooms[key].number || parseInt(key, 10),
          name: attrs.rooms[key].name,
          x0: attrs.rooms[key].x0,
          y0: attrs.rooms[key].y0,
          x1: attrs.rooms[key].x1,
          y1: attrs.rooms[key].y1,
        }));
      }
    }

    const manualRoutines = Object.keys(this.hass.states)
      .filter(
        (e) =>
          this._cachedBaseName &&
          e.startsWith(`button.${this._cachedBaseName}`) &&
          !e.includes("locate") &&
          !e.includes("reset") &&
          !e.includes("resolve")
      )
      .map((e) => {
        let cleanName = this.hass.states[e]?.attributes?.friendly_name || e.split(".").pop();
        cleanName = cleanName
          .replace(new RegExp(String(attributes.friendly_name || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "")
          .replace(/roborock\s*q\s*revo/gi, "")
          .replace(/roborock/gi, "")
          .replace(/^[\s-]+/, "")
          .trim();
        return { id: e, name: cleanName || "Routine" };
      });

    const scheduleEnableId =
      this.config.schedule_enable || "input_boolean.cleaning_enable_schedule";

    const consumables = [
      { key: "filter", label: "HEPA Filter", entity: getE(this._entityMap.filter), max: 150, reset: this._entityMap.resetFilter },
      { key: "mainBrush", label: "Main Brush", entity: getE(this._entityMap.mainBrush), max: 300, reset: this._entityMap.resetMainBrush },
      { key: "sideBrush", label: "Side Brush", entity: getE(this._entityMap.sideBrush), max: 200, reset: this._entityMap.resetSideBrush },
      { key: "sensorDirty", label: "Sensors Clean", entity: getE(this._entityMap.sensorDirty), max: 30, reset: this._entityMap.resetSensor },
      { key: "strainer", label: "Dock Strainer", entity: getE(this._entityMap.strainer), max: 150, reset: this._entityMap.resetStrainer },
    ]
      .filter((c) => c.entity || c.reset)
      .map((c) => {
        const hours = c.entity && !isNaN(parseFloat(c.entity.state)) ? parseFloat(c.entity.state) : null;
        const pct = hours !== null ? Math.max(0, Math.min(100, (hours / c.max) * 100)) : null;
        return { ...c, hours, pct, overdue: hours !== null && hours <= 0 };
      });

    return {
      vacuumId,
      vacuumName,
      state: vacuumStateObj.state,
      statusVal,
      attributes,
      batteryLevel,
      isCharging,
      isActivelyCharging,
      activeFloor,
      isSyncingFloor,
      mapId,
      mapUrl: mapStateObj?.attributes?.entity_picture || null,
      mapData,
      manualRoutines,
      scheduleEnableId,
      scheduleEnableObj: getE(scheduleEnableId),
      consumables,
      entities: {
        cleaningMode: getE(this._entityMap.cleaningMode),
        mopIntensity: getE(this._entityMap.mopIntensity),
        mopMode: getE(this._entityMap.mopMode),
        currentRoom: getE(this._entityMap.currentRoom),
        cleaningProgress: getE(this._entityMap.cleaningProgress),
        cleaningArea: getE(this._entityMap.cleaningArea),
        cleaningTime: getE(this._entityMap.cleaningTime),
        lastCleanBegin: getE(this._entityMap.lastCleanBegin),
        lastCleanEnd: getE(this._entityMap.lastCleanEnd),
        totalArea: getE(this._entityMap.totalArea),
        totalCount: getE(this._entityMap.totalCount),
        totalTime: getE(this._entityMap.totalTime),
        vacuumError: getE(this._entityMap.vacuumError),
        mopAttached: getE(this._entityMap.mopAttached),
        waterBoxAttached: getE(this._entityMap.waterBoxAttached),
        waterShortage: getE(this._entityMap.waterShortage),
      },
      dock: {
        childLock: getE(this._entityMap.childLock),
        emptyMode: getE(this._entityMap.emptyMode),
        cleanWater: getE(this._entityMap.cleanWater),
        dirtyWater: getE(this._entityMap.dirtyWater),
        dockError: getE(this._entityMap.dockError),
        mopDryingSensor: getE(this._entityMap.mopDryingSensor),
        mopDryingSwitch: getE(this._entityMap.dockMopDryingSwitch),
        mopWashingSwitch: getE(this._entityMap.dockMopWashingSwitch),
        dustEmptyingSwitch: getE(this._entityMap.dockDustEmptyingSwitch),
        resolveErrorBtn: this._entityMap.resolveDockErrorBtn,
        mopDryingTime: getE(this._entityMap.mopDryingTime),
      },
      settings: {
        volume: getE(this._entityMap.volume),
        selectedMap: selectedMapObj,
        dndSwitch: getE(this._entityMap.dndSwitch),
        dndBegin: getE(this._entityMap.dndBegin),
        dndEnd: getE(this._entityMap.dndEnd),
        postDinnerEnable: getE(this._entityMap.postDinnerEnable),
        postDinnerCanceled: getE(this._entityMap.postDinnerCanceled),
      },
    };
  }

  // =========================================================================
  // MODEL-ACCURATE ROBOROCK Q REVO + MULTIFUNCTIONAL DOCK SVGs
  // =========================================================================

  _renderQRevoRobotSvg(isCleaning, isCharging, isDrying, size = 42) {
    const ring = isCleaning
      ? "#0284c7"
      : isDrying
      ? "#06b6d4"
      : isCharging
      ? "#16a34a"
      : "var(--divider-color, #94a3b8)";
    return svg`
      <svg width="${size}" height="${size}" viewBox="0 0 48 48" style="display:block;flex-shrink:0;">
        <circle cx="24" cy="24" r="20.5" fill="var(--card-background-color, #f8fafc)" stroke="${ring}" stroke-width="2.4" />
        <path d="M9 17 A17 17 0 0 1 39 17" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5" />
        <circle cx="24" cy="18" r="7" fill="var(--secondary-background-color, #e2e8f0)" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.4" />
        <circle cx="24" cy="18" r="2.6" fill="${ring}" />
        <circle cx="17" cy="34" r="5" fill="var(--secondary-background-color, #cbd5e1)" stroke="currentColor" stroke-opacity="0.3" stroke-width="1" />
        <circle cx="31" cy="34" r="5" fill="var(--secondary-background-color, #cbd5e1)" stroke="currentColor" stroke-opacity="0.3" stroke-width="1" />
      </svg>
    `;
  }

  _renderQRevoDockSvg(isWashing, isDrying, isEmptying, hasError, size = 46) {
    const accent = hasError
      ? "#ef4444"
      : isWashing
      ? "#0284c7"
      : isDrying
      ? "#f97316"
      : isEmptying
      ? "#8b5cf6"
      : "#16a34a";
    return svg`
      <svg width="${size}" height="${size}" viewBox="0 0 48 48" style="display:block;flex-shrink:0;">
        <rect x="11" y="5" width="26" height="33" rx="5" fill="var(--card-background-color, #f8fafc)" stroke="var(--divider-color, #cbd5e1)" stroke-width="2" />
        <line x1="15" y1="12" x2="33" y2="12" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.8" />
        <line x1="15" y1="18" x2="33" y2="18" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.8" />
        <rect x="15" y="22" width="18" height="4" rx="2" fill="${accent}" opacity="0.85" />
        <path d="M8 38 L40 38 L42 43 L6 43 Z" fill="var(--secondary-background-color, #cbd5e1)" stroke="var(--divider-color, #94a3b8)" stroke-width="1.4" />
      </svg>
    `;
  }

  _renderRingMiniGauge(pct, valueText, subText, color) {
    const r = 17;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const dash = (clamped / 100) * c;
    return html`
      <div class="summary-ring-item">
        <div class="summary-ring-wrap">
          ${svg`
            <svg class="summary-ring-svg" viewBox="0 0 42 42">
              <circle cx="21" cy="21" r="${r}" fill="none" stroke="rgba(148, 163, 184, 0.22)" stroke-width="3.4"></circle>
              <circle cx="21" cy="21" r="${r}" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round" stroke-opacity="${clamped > 0 ? 1 : 0}" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"></circle>
            </svg>
          `}
          <span class="summary-ring-val">${valueText}</span>
        </div>
        <span class="summary-ring-label">${subText}</span>
      </div>
    `;
  }

  // =========================================================================
  // SERVICE ACTIONS
  // =========================================================================

  _call(domain, service, data, toastMsg = null) {
    if (!this.hass) return;
    this._fireHaptic("light");
    this.hass.callService(domain, service, data);
    if (toastMsg) this._showToast(toastMsg);
  }

  _doAction(action) {
    this._call("vacuum", action, { entity_id: this.config.entity }, formatSettingName(action));
  }

  _locateRobot(ev = null) {
    if (ev) ev.stopPropagation();
    this._call("vacuum", "locate", { entity_id: this.config.entity }, "Pinging Roborock Q Revo");
  }

  _setFanSpeed(speed) {
    this._call("vacuum", "set_fan_speed", { entity_id: this.config.entity, fan_speed: speed });
  }

  _switchFloor(floor) {
    if (!floor) return;
    this._fireHaptic("light");
    this._selectedRoomIds = [];
    this._targetPin = null;
    this._customZone =
      this._mapMode === "zones" ? { x: 0.35, y: 0.35, w: 0.3, h: 0.3 } : null;
    this._mapZoom = 1;
    this._mapPan = { x: 0, y: 0 };
    this._pendingFloor = floor;
    clearTimeout(this._floorSyncTimer);
    this._floorSyncTimer = setTimeout(() => {
      this._pendingFloor = null;
      this._queuedFloorAction = null;
    }, 12000);
    const selectedMapId = this._entityMap?.selectedMap;
    if (selectedMapId && this.hass?.states?.[selectedMapId]?.state !== floor) {
      this.hass.callService("select", "select_option", {
        entity_id: selectedMapId,
        option: floor,
      });
    } else if (selectedMapId && this.hass?.states?.[selectedMapId]?.state === floor) {
      this._pendingFloor = null;
      clearTimeout(this._floorSyncTimer);
    }
  }

  _setSelect(entity_id, option) {
    this._call("select", "select_option", { entity_id, option });
  }

  _setInpSelect(entity_id, option) {
    this._call("input_select", "select_option", { entity_id, option });
  }

  _trigger(entity_id, label = "Command sent") {
    this._call("button", "press", { entity_id }, label);
  }

  _toggleSwitch(entity_id, state) {
    const domain = entity_id.split(".")[0];
    this._call(domain, state === "on" ? "turn_off" : "turn_on", { entity_id });
  }

  _setNum(entity_id, value) {
    this._call(entity_id.split(".")[0], "set_value", { entity_id, value: Number(value) });
  }

  _setTime(entity_id, timeVal) {
    this._call("time", "set_value", { entity_id, time: timeVal });
  }

  _sendCmd(command, params) {
    this._call("vacuum", "send_command", { entity_id: this.config.entity, command, params });
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  _getSuctionOptions(data) {
    const raw = data?.attributes?.fan_speed_list || ["quiet", "balanced", "turbo", "max", "max_plus"];
    return raw.filter((o) => {
      const low = String(o).toLowerCase();
      return !["off", "custom", "unknown", "unavailable"].includes(low);
    });
  }

  _getMopIntensityOptions(data) {
    const raw = data?.entities?.mopIntensity?.attributes?.options || [];
    return raw.filter((o) => {
      const low = String(o).toLowerCase();
      return !["off", "custom", "unknown", "unavailable"].includes(low);
    });
  }

  _getMopRouteOptions(data) {
    const raw = data?.entities?.mopMode?.attributes?.options || [];
    return raw.filter((o) => {
      const low = String(o).toLowerCase();
      return !["custom", "unknown", "unavailable"].includes(low);
    });
  }

  _getModeOptions(data, forZone = false) {
    const raw = data?.entities?.cleaningMode?.attributes?.options || [];
    const filtered = raw.filter((o) => {
      const low = String(o).toLowerCase();
      if (["unknown", "unavailable"].includes(low)) return false;
      if (forZone && low === "custom") return false;
      return true;
    });
    const order = ["vacuum", "vac_and_mop", "mop", "custom"];
    const ordered = order.filter((m) => filtered.includes(m));
    const extras = filtered.filter((m) => !order.includes(m));
    return [...ordered, ...extras];
  }

  _getEffectiveCleanSettings(data) {
    const forZone = this._mapMode === "zones";
    const modeOpts = this._getModeOptions(data, forZone);
    const suctionOpts = this._getSuctionOptions(data);
    const waterOpts = this._getMopIntensityOptions(data);
    const routeOpts = this._getMopRouteOptions(data);

    const liveMode = data?.entities?.cleaningMode?.state;
    const mode =
      this._jobMode && modeOpts.includes(this._jobMode)
        ? this._jobMode
        : liveMode && modeOpts.includes(liveMode)
        ? liveMode
        : modeOpts.includes("vac_and_mop")
        ? "vac_and_mop"
        : modeOpts[0] || "vac_and_mop";

    const usesVacuum = mode === "vacuum" || mode === "vac_and_mop";
    const usesMop = mode === "mop" || mode === "vac_and_mop";

    const liveFan = data?.attributes?.fan_speed;
    const fanSpeed =
      this._jobFanSpeed && suctionOpts.includes(this._jobFanSpeed)
        ? this._jobFanSpeed
        : liveFan && suctionOpts.includes(liveFan)
        ? liveFan
        : suctionOpts.includes("balanced")
        ? "balanced"
        : suctionOpts[0] || null;

    const liveWater = data?.entities?.mopIntensity?.state;
    const mopIntensity =
      this._jobMopIntensity && waterOpts.includes(this._jobMopIntensity)
        ? this._jobMopIntensity
        : liveWater && waterOpts.includes(liveWater)
        ? liveWater
        : waterOpts.includes("medium")
        ? "medium"
        : waterOpts[0] || null;

    const liveRoute = data?.entities?.mopMode?.state;
    const mopMode =
      this._jobMopMode && routeOpts.includes(this._jobMopMode)
        ? this._jobMopMode
        : liveRoute && routeOpts.includes(liveRoute)
        ? liveRoute
        : routeOpts.includes("standard")
        ? "standard"
        : routeOpts[0] || null;

    return {
      mode,
      usesVacuum,
      usesMop,
      fanSpeed,
      mopIntensity,
      mopMode,
      modeOpts,
      suctionOpts,
      waterOpts,
      routeOpts,
    };
  }

  _isVacuumIdleLike(data) {
    return !["cleaning", "returning"].includes(data?.state);
  }

  _selectJobMode(data, mode) {
    this._fireHaptic("light");
    this._jobMode = mode;
    if (data?.entities?.cleaningMode && this._isVacuumIdleLike(data)) {
      this._setSelect(data.entities.cleaningMode.entity_id, mode);
    }
  }

  _selectJobFanSpeed(data, speed) {
    this._fireHaptic("light");
    this._jobFanSpeed = speed;
    if (this._isVacuumIdleLike(data) && this._getEffectiveCleanSettings(data).usesVacuum) {
      this._setFanSpeed(speed);
    }
  }

  _selectJobMopIntensity(data, intensity) {
    this._fireHaptic("light");
    this._jobMopIntensity = intensity;
    if (
      data?.entities?.mopIntensity &&
      this._isVacuumIdleLike(data) &&
      this._getEffectiveCleanSettings(data).usesMop
    ) {
      this._setSelect(data.entities.mopIntensity.entity_id, intensity);
    }
  }

  _selectJobMopMode(data, route) {
    this._fireHaptic("light");
    this._jobMopMode = route;
    if (
      data?.entities?.mopMode &&
      this._isVacuumIdleLike(data) &&
      this._getEffectiveCleanSettings(data).usesMop
    ) {
      this._setSelect(data.entities.mopMode.entity_id, route);
    }
  }

  async _applyCleanPreferences(data) {
    if (!this.hass || !data) return;
    const prefs = this._getEffectiveCleanSettings(data);

    // Step A: Set cleaning mode first and wait for Roborock to finish transitioning
    if (data.entities?.cleaningMode && prefs.mode) {
      await this.hass.callService("select", "select_option", {
        entity_id: data.entities.cleaningMode.entity_id,
        option: prefs.mode,
      });
      await this._sleep(250);
    }

    // Step B: Apply non-conflicting intensity settings sequentially
    if (prefs.mode === "vacuum") {
      const mopOpts = data.entities?.mopIntensity?.attributes?.options || [];
      if (
        data.entities?.mopIntensity &&
        mopOpts.includes("off") &&
        data.entities.mopIntensity.state !== "off"
      ) {
        await this.hass.callService("select", "select_option", {
          entity_id: data.entities.mopIntensity.entity_id,
          option: "off",
        });
      }
      if (prefs.fanSpeed) {
        await this.hass.callService("vacuum", "set_fan_speed", {
          entity_id: this.config.entity,
          fan_speed: prefs.fanSpeed,
        });
      }
    } else if (prefs.mode === "mop") {
      const fanOpts = data.attributes?.fan_speed_list || [];
      if (fanOpts.includes("off") && data.attributes?.fan_speed !== "off") {
        await this.hass.callService("vacuum", "set_fan_speed", {
          entity_id: this.config.entity,
          fan_speed: "off",
        });
      }
      if (data.entities?.mopIntensity && prefs.mopIntensity) {
        await this.hass.callService("select", "select_option", {
          entity_id: data.entities.mopIntensity.entity_id,
          option: prefs.mopIntensity,
        });
      }
      if (data.entities?.mopMode && prefs.mopMode) {
        await this.hass.callService("select", "select_option", {
          entity_id: data.entities.mopMode.entity_id,
          option: prefs.mopMode,
        });
      }
    } else if (prefs.mode === "vac_and_mop") {
      if (prefs.fanSpeed) {
        await this.hass.callService("vacuum", "set_fan_speed", {
          entity_id: this.config.entity,
          fan_speed: prefs.fanSpeed,
        });
      }
      if (data.entities?.mopIntensity && prefs.mopIntensity) {
        await this.hass.callService("select", "select_option", {
          entity_id: data.entities.mopIntensity.entity_id,
          option: prefs.mopIntensity,
        });
      }
      if (data.entities?.mopMode && prefs.mopMode) {
        await this.hass.callService("select", "select_option", {
          entity_id: data.entities.mopMode.entity_id,
          option: prefs.mopMode,
        });
      }
    }

    await this._sleep(250);
  }

  async _startFullClean(data) {
    if (this._isStartingClean || !this.hass || !data) return;
    this._fireHaptic("light");
    try {
      this._isStartingClean = true;
      await this._applyCleanPreferences(data);
      await this.hass.callService("vacuum", "start", {
        entity_id: this.config.entity,
      });
      const modeLabel = formatSettingName(this._getEffectiveCleanSettings(data).mode);
      this._showToast(`Starting ${modeLabel} clean`);
    } catch (err) {
      console.error("Passable Vacuum Card start failed:", err);
      this._showToast("Failed to start clean");
    } finally {
      this._isStartingClean = false;
    }
  }

  _moreInfo(entityId, ev = null) {
    if (ev) ev.stopPropagation();
    if (!entityId) return;
    this._fireHaptic("light");
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      })
    );
  }

  // =========================================================================
  // MAP INTERACTIONS
  // =========================================================================

  _handleWheel(e) {
    if (this._mapLocked) return;
    e.preventDefault();
    const zoomChange = e.deltaY < 0 ? 0.15 : -0.15;
    this._mapZoom = Math.max(1, Math.min(this._mapZoom + zoomChange, 4));
  }

  _handleTouchStart(e) {
    if (this._mapLocked) return;
    if (e.touches.length === 2) {
      this._initialPinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      this._initialZoom = this._mapZoom;
    }
  }

  _handleTouchMove(e) {
    if (this._mapLocked) return;
    e.preventDefault();
    if (e.touches.length === 2 && this._initialPinchDist) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scale = currentDist / this._initialPinchDist;
      this._mapZoom = Math.max(1, Math.min(this._initialZoom * scale, 4));
    }
  }

  _handleTouchEnd(e) {
    if (this._mapLocked) return;
    if (e.touches.length < 2) this._initialPinchDist = null;
  }

  _getEventPct(e) {
    const mapWrapper = this.shadowRoot?.querySelector("#map-wrapper");
    if (!mapWrapper) return { x: 0, y: 0 };
    const rect = mapWrapper.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  }

  _getActiveMapDim(data = null) {
    const mapId = data?.mapId || this.data?.mapId;
    const mapUrl = data?.mapUrl || this.data?.mapUrl;
    if (mapId && this._mapDimCache[mapId]?.loaded) {
      return this._mapDimCache[mapId];
    }
    if (this._imgInfo?.loaded && (!mapUrl || this._imgInfo.url === mapUrl)) {
      return this._imgInfo;
    }
    return { w: 800, h: 800, loaded: false };
  }

  _getScales(mapData, dim = null) {
    const imgDim = dim || this._getActiveMapDim();
    if (!mapData?.calibration || mapData.calibration.length < 3 || !imgDim.loaded || !imgDim.w || !imgDim.h) {
      return null;
    }
    const [p0, p1, p2] = mapData.calibration;
    const m0 = p0.map;
    const m1 = p1.map;
    const m2 = p2.map;
    const v0 = p0.vacuum;
    const v1 = p1.vacuum;
    const v2 = p2.vacuum;
    const dm1x = m1.x - m0.x;
    const dm1y = m1.y - m0.y;
    const dm2x = m2.x - m0.x;
    const dm2y = m2.y - m0.y;
    const detM = dm1x * dm2y - dm2x * dm1y;
    const dv1x = v1.x - v0.x;
    const dv1y = v1.y - v0.y;
    const dv2x = v2.x - v0.x;
    const dv2y = v2.y - v0.y;
    const detV = dv1x * dv2y - dv2x * dv1y;
    if (Math.abs(detM) < 1e-6 || Math.abs(detV) < 1e-6) return null;
    return {
      m0,
      v0,
      dm1x,
      dm1y,
      dm2x,
      dm2y,
      detM,
      dv1x,
      dv1y,
      dv2x,
      dv2y,
      detV,
      w: imgDim.w,
      h: imgDim.h,
    };
  }

  _pctToVac(pctX, pctY, mapData, dim = null) {
    const s = this._getScales(mapData, dim);
    if (!s) return null;
    const mx = pctX * s.w - s.m0.x;
    const my = pctY * s.h - s.m0.y;
    const u = (mx * s.dm2y - my * s.dm2x) / s.detM;
    const v = (s.dm1x * my - s.dm1y * mx) / s.detM;
    return {
      x: s.v0.x + u * s.dv1x + v * s.dv2x,
      y: s.v0.y + u * s.dv1y + v * s.dv2y,
    };
  }

  _vacToPct(vacX, vacY, mapData, dim = null) {
    const s = this._getScales(mapData, dim);
    if (!s) return null;
    const vx = vacX - s.v0.x;
    const vy = vacY - s.v0.y;
    const u = (vx * s.dv2y - vy * s.dv2x) / s.detV;
    const v = (s.dv1x * vy - s.dv1y * vx) / s.detV;
    return {
      x: (s.m0.x + u * s.dm1x + v * s.dm2x) / s.w,
      y: (s.m0.y + u * s.dm1y + v * s.dm2y) / s.h,
    };
  }

  _getZoneVacBounds(zone, mapData, dim = null) {
    if (!zone) return null;
    const corners = [
      this._pctToVac(zone.x, zone.y, mapData, dim),
      this._pctToVac(zone.x + zone.w, zone.y, mapData, dim),
      this._pctToVac(zone.x, zone.y + zone.h, mapData, dim),
      this._pctToVac(zone.x + zone.w, zone.y + zone.h, mapData, dim),
    ];
    if (corners.some((c) => !c)) return null;
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      x1: Math.round(minX),
      y1: Math.round(minY),
      x2: Math.round(maxX),
      y2: Math.round(maxY),
      widthM: (maxX - minX) / 1000,
      heightM: (maxY - minY) / 1000,
    };
  }

  _startZoneDrag(e, type) {
    e.stopPropagation();
    e.preventDefault();
    if (!this._customZone) return;
    try {
      e.currentTarget?.setPointerCapture?.(e.pointerId);
    } catch (_) {}
    this._zoneDrag = {
      type,
      pointerId: e.pointerId ?? null,
      startPct: this._getEventPct(e),
      startZone: { ...this._customZone },
    };
  }

  _startPan(e) {
    if (this._mapLocked) return;
    if (this._mapMode === "rooms" || !e.target.closest(".zone-handle")) {
      this._isPanning = true;
      this._panStart = {
        x: (e.touches ? e.touches[0].clientX : e.clientX) - this._mapPan.x,
        y: (e.touches ? e.touches[0].clientY : e.clientY) - this._mapPan.y,
      };
    }
  }

  _doPan(e) {
    if (this._zoneDrag && this._customZone && this._mapMode === "zones") {
      if (e.pointerType === "mouse" && e.buttons === 0) {
        this._zoneDrag = null;
        return;
      }
      if (
        this._zoneDrag.pointerId != null &&
        e.pointerId != null &&
        e.pointerId !== this._zoneDrag.pointerId
      ) {
        return;
      }
      e.stopPropagation();
      e.preventDefault();
      const MIN_SIZE = 0.05;
      const currentPct = this._getEventPct(e);
      const dx = currentPct.x - this._zoneDrag.startPct.x;
      const dy = currentPct.y - this._zoneDrag.startPct.y;
      const sz = this._zoneDrag.startZone;
      const type = this._zoneDrag.type;

      let left = sz.x;
      let top = sz.y;
      let right = sz.x + sz.w;
      let bottom = sz.y + sz.h;

      if (type === "move") {
        left = Math.max(0, Math.min(1 - sz.w, sz.x + dx));
        top = Math.max(0, Math.min(1 - sz.h, sz.y + dy));
        right = left + sz.w;
        bottom = top + sz.h;
      } else {
        if (type === "tl" || type === "bl") {
          left = Math.max(0, Math.min(right - MIN_SIZE, sz.x + dx));
        }
        if (type === "tr" || type === "br") {
          right = Math.max(left + MIN_SIZE, Math.min(1, sz.x + sz.w + dx));
        }
        if (type === "tl" || type === "tr") {
          top = Math.max(0, Math.min(bottom - MIN_SIZE, sz.y + dy));
        }
        if (type === "bl" || type === "br") {
          bottom = Math.max(top + MIN_SIZE, Math.min(1, sz.y + sz.h + dy));
        }
      }

      this._customZone = { x: left, y: top, w: right - left, h: bottom - top };
      return;
    }

    if (this._mapLocked) return;
    if (this._isPanning) {
      this._mapPan = {
        x: (e.touches ? e.touches[0].clientX : e.clientX) - this._panStart.x,
        y: (e.touches ? e.touches[0].clientY : e.clientY) - this._panStart.y,
      };
    }
  }

  _handleMapClick(e, mapData) {
    if (this._isPanning || this._zoneDrag) return;
    if (this._mapMode === "rooms") {
      const vacCoords = this._pctToVac(this._getEventPct(e).x, this._getEventPct(e).y, mapData);
      if (!vacCoords) return;
      const clickedRoom = mapData.rooms.find(
        (r) =>
          vacCoords.x >= Math.min(r.x0, r.x1) &&
          vacCoords.x <= Math.max(r.x0, r.x1) &&
          vacCoords.y >= Math.min(r.y0, r.y1) &&
          vacCoords.y <= Math.max(r.y0, r.y1)
      );
      if (clickedRoom) {
        this._fireHaptic("light");
        if (this._selectedRoomIds.includes(clickedRoom.id)) {
          this._selectedRoomIds = this._selectedRoomIds.filter((id) => id !== clickedRoom.id);
        } else {
          this._selectedRoomIds = [...this._selectedRoomIds, clickedRoom.id];
        }
      }
    } else if (this._mapMode === "pin") {
      this._fireHaptic("light");
      this._targetPin = this._getEventPct(e);
    }
  }

  async _cleanSelected(mapData) {
    if (this._isStartingClean) return;
    if (
      this._pendingFloor &&
      this._entityMap?.selectedMap &&
      this.hass?.states?.[this._entityMap.selectedMap]?.state !== this._pendingFloor
    ) {
      this._queuedFloorAction = () => this._cleanSelected(this.data?.mapData || mapData);
      this._showToast(`Syncing ${this._pendingFloor} map — will start momentarily`);
      return;
    }

    const data = this.data;
    if (!this.hass || !data) return;

    try {
      this._isStartingClean = true;
      let dispatched = false;

      if (this._mapMode === "zones" && this._customZone) {
        const bounds = this._getZoneVacBounds(this._customZone, mapData);
        if (!bounds) {
          this._showToast("Map calibration not ready");
          return;
        }
        await this._applyCleanPreferences(data);
        if (this.hass?.services?.roborock?.set_vacuum_zoned_cleaning) {
          await this.hass.callService("roborock", "set_vacuum_zoned_cleaning", {
            entity_id: this.config.entity,
            x1: bounds.x1,
            y1: bounds.y1,
            x2: bounds.x2,
            y2: bounds.y2,
            repeats: Math.max(0, Math.min(2, this._repeats - 1)),
          });
        } else {
          await this.hass.callService("vacuum", "send_command", {
            entity_id: this.config.entity,
            command: "app_zoned_clean",
            params: [[bounds.x1, bounds.y1, bounds.x2, bounds.y2, this._repeats]],
          });
        }
        const modeLabel = formatSettingName(this._getEffectiveCleanSettings(data).mode);
        this._showToast(`Starting ${modeLabel} zone clean`);
        dispatched = true;
      } else if (this._mapMode === "rooms" && this._selectedRoomIds.length > 0) {
        const roomIds = this._selectedRoomIds.map((id) => parseInt(id, 10));
        await this._applyCleanPreferences(data);
        const params =
          this._repeats > 1 ? [{ segments: roomIds, repeat: this._repeats }] : roomIds;
        await this.hass.callService("vacuum", "send_command", {
          entity_id: this.config.entity,
          command: "app_segment_clean",
          params,
        });
        const modeLabel = formatSettingName(this._getEffectiveCleanSettings(data).mode);
        this._showToast(
          `Starting ${modeLabel} clean (${roomIds.length} room${roomIds.length === 1 ? "" : "s"})`
        );
        dispatched = true;
      } else if (this._mapMode === "pin" && this._targetPin) {
        const p = this._pctToVac(this._targetPin.x, this._targetPin.y, mapData);
        if (!p) {
          this._showToast("Map calibration not ready");
          return;
        }
        await this.hass.callService("vacuum", "send_command", {
          entity_id: this.config.entity,
          command: "app_goto_target",
          params: [Math.round(p.x), Math.round(p.y)],
        });
        this._showToast("Sending robot to pin");
        dispatched = true;
      } else if (this._mapMode === "routines" && this._selectedRoutineId) {
        this._trigger(this._selectedRoutineId, "Starting routine");
        dispatched = true;
      }

      if (dispatched) {
        this._customZone = null;
        this._selectedRoomIds = [];
        this._targetPin = null;
        this._selectedRoutineId = null;
        this._mapMode = "rooms";
      }
    } catch (err) {
      console.error("Passable Vacuum Card clean failed:", err);
      this._showToast("Failed to start clean");
    } finally {
      this._isStartingClean = false;
    }
  }

  _setMapMode(mode) {
    this._fireHaptic("light");
    this._mapMode = mode;
    this._customZone = mode === "zones" ? { x: 0.35, y: 0.35, w: 0.3, h: 0.3 } : null;
    this._selectedRoomIds = [];
    this._targetPin = null;
    this._selectedRoutineId = null;
  }

  // =========================================================================
  // SUMMARY MODE VIEW
  // =========================================================================

  _renderSummaryMode(data) {
    const c = this.config;
    const isCleaning = ["cleaning", "returning", "moving"].includes(data.state);
    const isDrying =
      data.dock.mopDryingSensor?.state === "on" ||
      data.dock.mopDryingSwitch?.state === "on" ||
      parseFloat(data.dock.mopDryingTime?.state) > 0;
    const isWashing = data.dock.mopWashingSwitch?.state === "on";
    const isEmptying = data.dock.dustEmptyingSwitch?.state === "on";
    const hasVacError =
      data.entities.vacuumError &&
      !["none", "ok", "unavailable", "unknown"].includes(
        data.entities.vacuumError.state.toLowerCase()
      );
    const hasDockError =
      data.dock.dockError &&
      !["ok", "none", "off", "unavailable", "unknown"].includes(
        data.dock.dockError.state.toLowerCase()
      );
    const overdueCount = data.consumables.filter((i) => i.overdue).length;
    const hasWaterWarn = data.entities.waterShortage?.state === "on";
    const progressPct = parseFloat(data.entities.cleaningProgress?.state) || 0;
    const roomName = validRoomLabel(data.entities.currentRoom?.state);
    const cleanModeLabel = data.entities.cleaningMode
      ? formatSettingName(data.entities.cleaningMode.state)
      : "Vac & Mop";

    let tone = "idle";
    let statusHeadline = isCleaning
      ? `Cleaning${roomName ? ` ${roomName}` : ""}`
      : isWashing
      ? "Dock Washing Mops"
      : isEmptying
      ? "Emptying Dustbin"
      : isDrying
      ? `Drying Mops (${formatDryingTime(data.dock.mopDryingTime?.state) || "Active"})`
      : data.isActivelyCharging
      ? "Docked · Charging"
      : "Docked · Ready";

    if (hasVacError || hasDockError) tone = "danger";
    else if (isCleaning) tone = "active";
    else if (isDrying || isWashing || isEmptying) tone = "dock";
    else if (overdueCount > 0 || hasWaterWarn) tone = "warning";

    const layout = c.layout === "rings" ? "rings" : "hero";
    const areaTxt = data.entities.cleaningArea?.state
      ? `${parseFloat(data.entities.cleaningArea.state).toFixed(0)} m²`
      : null;
    const timeTxt = formatDurationMins(data.entities.cleaningTime?.state);
    const minConsumablePct = data.consumables.reduce(
      (min, item) => (item.pct !== null ? Math.min(min, item.pct) : min),
      100
    );

    const tileTone =
      tone === "danger"
        ? "state-danger"
        : tone === "active"
        ? "state-active"
        : tone === "dock"
        ? "state-dock"
        : tone === "warning"
        ? "state-warning"
        : "";

    const hairlinePct = isCleaning && progressPct > 0 ? progressPct : data.batteryLevel;
    const hairlineColor = isCleaning
      ? "#0284c7"
      : data.batteryLevel < 25
      ? "#ef4444"
      : "#16a34a";

    return html`
      <div class="card-content ${c.show_header === false ? "no-header" : ""}">
        ${c.show_summary_strip !== false
          ? html`
              <div
                class="vac-summary-strip ${tone}"
                @click=${() => this._openModal("map")}
                title="Tap to open Vacuum Command Center"
              >
                <div class="summary-strip-left">
                  <span class="summary-status-dot ${tone}"></span>
                  <span class="summary-status-label">${statusHeadline}</span>
                  <span class="summary-sep">•</span>
                  <span class="summary-meta-pill">${cleanModeLabel}</span>
                </div>
                <div class="summary-strip-right">
                  <button
                    type="button"
                    class="strip-circle-btn ${isCleaning ? "active" : ""}"
                    @click=${(e) => {
                      e.stopPropagation();
                      this._doAction(isCleaning ? "pause" : "start");
                    }}
                    title="${isCleaning ? "Pause" : "Start Clean"}"
                  >
                    <ha-icon icon="${isCleaning ? "mdi:pause" : "mdi:play"}" style="--mdc-icon-size:15px;"></ha-icon>
                  </button>
                  <button
                    type="button"
                    class="strip-circle-btn"
                    @click=${(e) => {
                      e.stopPropagation();
                      this._doAction("return_to_base");
                    }}
                    title="Return to Dock"
                  >
                    <ha-icon icon="mdi:home-import-outline" style="--mdc-icon-size:15px;"></ha-icon>
                  </button>
                  <button
                    type="button"
                    class="strip-circle-btn"
                    @click=${(e) => this._openModal("map", e)}
                    title="Open Vacuum Command Center"
                  >
                    <ha-icon icon="mdi:tune-variant" style="--mdc-icon-size:15px;"></ha-icon>
                  </button>
                </div>
              </div>
            `
          : ""}

        ${(() => {
          const isPopupDetail = this.config?.detail_mode === "popup";
          const alertLayout = this._resolveAlertLayout();
          const vacChips = [];
          const floorMapLabel = data.activeFloor || data.settings.selectedMap?.state;
          if (floorMapLabel) {
            vacChips.push({ severity: 0, cls: "neutral", label: floorMapLabel, shortLabel: floorMapLabel });
          }
          if (this._isGridOutageActive()) {
            vacChips.push({ severity: 2, cls: "warning", label: "Outage · Schedules & Drying Paused", shortLabel: "Outage" });
          }
          if (isDrying) {
            vacChips.push({ severity: 1, cls: "info", label: "Drying", shortLabel: "Dry" });
          }
          if (hasWaterWarn) {
            vacChips.push({ severity: 3, cls: "danger", label: "Low Water", shortLabel: "Water" });
          }
          if (overdueCount > 0) {
            vacChips.push({ severity: 2, cls: "warning", label: `${overdueCount} Overdue`, shortLabel: `${overdueCount} Due` });
          }
          if (data.settings.dndSwitch?.state === "on") {
            vacChips.push({ severity: 0, cls: "neutral", label: "DND", shortLabel: "DND" });
          }
          vacChips.sort((a, b) => b.severity - a.severity);
          const topChip = vacChips[0] || null;
          const badgeTarget = vacChips.filter((ch) => ch.severity >= 1);
          const badgeTop = badgeTarget[0] || null;
          const badgeCls = badgeTop
            ? (badgeTop.cls === "danger" ? "danger" : (badgeTop.cls === "warning" ? "warning" : "info"))
            : "neutral";
          const badgeTitle = vacChips.map((ch) => ch.label).join(" • ");
          const badgeText = badgeTarget.length > 1 ? String(badgeTarget.length) : "!";

          return html`
            <div
              class="unit-tile-card ${tileTone}"
              @click=${() => this._openModal("map")}
              title="Tap to open Interactive Map & Controls"
            >
              <div class="unit-tile-header">
                <div class="unit-tile-identity">
                  <div class="model-thumb-box">
                    ${this._renderQRevoRobotSvg(isCleaning, data.isCharging, isDrying, 36)}
                    ${badgeTop && alertLayout === "badge"
                      ? html`<span class="icon-corner-badge ${badgeCls}" title="${badgeTitle}">${badgeText}</span>`
                      : badgeTop && alertLayout === "compact"
                      ? html`<span class="icon-corner-badge narrow-fallback ${badgeCls}" title="${badgeTitle}">${badgeText}</span>`
                      : ""}
                  </div>
                  <div class="unit-title-stack">
                    <div class="unit-title-row">
                      <h3 class="unit-title">${data.vacuumName}</h3>
                      ${alertLayout === "compact" && topChip
                        ? html`
                            <span class="zone-inline-chip ${topChip.cls} compact-inline" title="${topChip.label}">
                              ${topChip.shortLabel || topChip.label}
                            </span>
                            ${vacChips.length > 1
                              ? html`<span class="zone-inline-chip neutral compact-inline" title="${badgeTitle}">+${vacChips.length - 1}</span>`
                              : ""}
                          `
                        : ""}
                    </div>
                    <div class="unit-subtitle-row">
                      <span class="sub-truncate">
                        ${isCleaning && progressPct > 0
                          ? `${progressPct}% done • ${roomName || "Cleaning"}`
                          : data.entities.lastCleanEnd
                          ? `Last: ${formatRelativeTime(data.entities.lastCleanEnd.state)}${areaTxt ? ` · ${areaTxt}` : ""}`
                          : cleanModeLabel}
                      </span>
                      <span class="summary-sep">•</span>
                      <button
                        type="button"
                        class="inline-tray-btn ${!isPopupDetail && this._trayExpanded ? "open" : ""}"
                        @click=${(e) => {
                          e.stopPropagation();
                          this._fireHaptic("light");
                          if (isPopupDetail) {
                            this._openModal("overview");
                          } else {
                            this._trayExpanded = !this._trayExpanded;
                          }
                        }}
                      >
                        <span>Details</span>
                        <ha-icon icon="${isPopupDetail ? "mdi:chevron-right" : (this._trayExpanded ? "mdi:chevron-up" : "mdi:chevron-down")}"></ha-icon>
                      </button>
                    </div>
                  </div>
                </div>

                ${layout === "rings"
                  ? html`
                      <div class="summary-rings-pair">
                        ${this._renderRingMiniGauge(
                          data.batteryLevel,
                          `${data.batteryLevel}%`,
                          "Battery",
                          data.batteryLevel <= 20 ? "#ef4444" : "#16a34a"
                        )}
                        ${this._renderRingMiniGauge(
                          isCleaning && progressPct > 0 ? progressPct : minConsumablePct,
                          `${Math.round(isCleaning && progressPct > 0 ? progressPct : minConsumablePct)}%`,
                          isCleaning ? "Done" : "Care",
                          isCleaning ? "#0284c7" : minConsumablePct < 20 ? "#f59e0b" : "#16a34a"
                        )}
                      </div>
                    `
                  : html`
                      <div class="unit-primary-right">
                        <div class="unit-primary-val">
                          ${isCleaning && progressPct > 0 ? `${progressPct}%` : `${data.batteryLevel}%`}
                        </div>
                        <div class="unit-primary-sub">
                          ${areaTxt ? `${areaTxt} · ${timeTxt}` : formatSettingName(data.attributes.fan_speed || "max")}
                        </div>
                      </div>
                    `}
              </div>

              ${alertLayout === "strip" && vacChips.length > 0
                ? html`
                    <div class="unit-alert-strip" @click=${(e) => e.stopPropagation()}>
                      ${vacChips.map((ch) => html`<span class="zone-inline-chip ${ch.cls}" title="${ch.label}">${ch.label}</span>`)}
                    </div>
                  `
                : ""}

              ${!isPopupDetail && this._trayExpanded
            ? html`
                <div class="unit-telemetry-tray" @click=${(e) => e.stopPropagation()}>
                  <div class="telemetry-mini-card">
                    <span class="t-mini-label">Suction</span>
                    <span class="t-mini-val">${formatSettingName(data.attributes.fan_speed || "max")}</span>
                  </div>
                  <div class="telemetry-mini-card">
                    <span class="t-mini-label">Water Flow</span>
                    <span class="t-mini-val">${formatSettingName(data.entities.mopIntensity?.state || "high")}</span>
                  </div>
                  <div class="telemetry-mini-card">
                    <span class="t-mini-label">Floor / Room</span>
                    <span class="t-mini-val">${roomName || data.settings.selectedMap?.state || "--"}</span>
                  </div>
                  ${data.dock.mopWashingSwitch
                    ? html`
                        <button
                          type="button"
                          class="tray-action-btn ${isWashing ? "active" : ""}"
                          @click=${() =>
                            this._toggleSwitch(
                              data.dock.mopWashingSwitch.entity_id,
                              data.dock.mopWashingSwitch.state
                            )}
                        >
                          ${isWashing ? "Stop Wash" : "Wash Mops"}
                        </button>
                      `
                    : ""}
                  ${data.dock.dustEmptyingSwitch
                    ? html`
                        <button
                          type="button"
                          class="tray-action-btn ${isEmptying ? "active" : ""}"
                          @click=${() =>
                            this._toggleSwitch(
                              data.dock.dustEmptyingSwitch.entity_id,
                              data.dock.dustEmptyingSwitch.state
                            )}
                        >
                          ${isEmptying ? "Stop Empty" : "Empty Bin"}
                        </button>
                      `
                    : ""}
                  <button type="button" class="tray-action-btn" @click=${(e) => this._locateRobot(e)}>
                    <ha-ripple></ha-ripple>
                    Locate
                  </button>
                </div>
              `
            : ""}

          <div class="tile-hairline">
            <div
              class="tile-hairline-fill ${data.isActivelyCharging || isCleaning ? "shimmer" : ""}"
              style="width:${Math.max(4, Math.min(100, hairlinePct))}%; background:${hairlineColor};"
            ></div>
            <div class="tile-hairline-rest"></div>
          </div>
        </div>`;
        })()}

        ${c.show_footer_strip !== false
          ? html`
              <div class="vac-footer-strip">
                <div class="footer-chips">
                  ${data.manualRoutines.slice(0, 2).map(
                    (r) => html`
                      <button
                        type="button"
                        class="footer-chip"
                        @click=${(e) => {
                          e.stopPropagation();
                          this._trigger(r.id, `Running ${r.name}`);
                        }}
                      >
                        <ha-ripple></ha-ripple>
                        <ha-icon icon="mdi:play-circle-outline" style="--mdc-icon-size:13px;"></ha-icon>
                        <span>${r.name}</span>
                      </button>
                    `
                  )}
                  <button
                    type="button"
                    class="footer-chip"
                    @click=${(e) => this._openModal("controls", e)}
                  >
                    <ha-ripple></ha-ripple>
                    <ha-icon icon="mdi:home-battery-outline" style="--mdc-icon-size:13px;"></ha-icon>
                    <span>Dock</span>
                  </button>
                </div>
                <button
                  type="button"
                  class="footer-command-link"
                  @click=${(e) => this._openModal("map", e)}
                  title="Open Vacuum Command Center"
                  aria-label="Open Vacuum Command Center"
                >
                  <ha-ripple></ha-ripple>
                  Controls ›
                </button>
              </div>
            `
          : ""}
      </div>
    `;
  }

  // =========================================================================
  // COMMAND CENTER TABS (MAP, CONTROLS & DOCK, SCHEDULE, HEALTH)
  // =========================================================================

  _renderCommandCenterTabs() {
    return html`
      <div class="popup-tabs">
        ${VACUUM_TABS.map(
          (t) => html`
            <button
              type="button"
              class="popup-tab ${this._activeTab === t.id ? "active-tab" : ""}"
              @click=${() => this._switchTab(t.id)}
            >
              <ha-ripple></ha-ripple>
              <ha-icon icon="${t.icon}"></ha-icon>
              <span>${t.label}</span>
            </button>
          `
        )}
      </div>
    `;
  }

  _renderActiveTabBody(data, isCleaning) {
    return html`
      <div class="view-container ${this._animDirection}">
        ${this._activeTab === "map"
          ? this._renderMapTab(data, isCleaning)
          : this._activeTab === "controls"
          ? this._renderControlsAndDockTab(data)
          : this._activeTab === "scheduling"
          ? this._renderSchedulingTab(data)
          : this._renderDiagnosticsTab(data)}
      </div>
    `;
  }

  _renderMapTab(data, isCleaning) {
    const hasSelection =
      this._selectedRoomIds.length > 0 ||
      (this._mapMode === "zones" && this._customZone) ||
      (this._mapMode === "pin" && this._targetPin) ||
      (this._mapMode === "routines" && this._selectedRoutineId);

    const dryingTimeRaw = data.dock.mopDryingTime?.state;
    const isDryingActive =
      data.dock.mopDryingSensor?.state === "on" ||
      data.dock.mopDryingSwitch?.state === "on" ||
      parseFloat(dryingTimeRaw) > 0;
    const mapHeight = this._modalOpen ? 340 : Number(this.config.map_height) || 380;
    const mapDim = this._getActiveMapDim(data);

    return html`
      <div
        id="map-container"
        class="map-box ${this._mapLocked ? "locked" : ""}"
        style="height: ${mapHeight}px;"
        @pointerdown=${this._startPan}
        @pointermove=${this._doPan}
        @pointerup=${() => {
          this._isPanning = false;
          this._zoneDrag = null;
        }}
        @pointercancel=${() => {
          this._isPanning = false;
          this._zoneDrag = null;
        }}
        @pointerleave=${() => {
          this._isPanning = false;
        }}
        @click=${(e) => this._handleMapClick(e, data.mapData)}
      >
        <div class="map-tools-left">
          <div class="map-modes-group">
            <button
              class="map-mode-btn ${this._mapMode === "rooms" ? "active" : ""}"
              @click=${(e) => {
                e.stopPropagation();
                this._setMapMode("rooms");
              }}
              title="Rooms"
            >
              <ha-icon icon="mdi:view-grid-outline"></ha-icon>
            </button>
            <button
              class="map-mode-btn ${this._mapMode === "zones" ? "active" : ""}"
              @click=${(e) => {
                e.stopPropagation();
                this._setMapMode("zones");
              }}
              title="Zone Draw"
            >
              <ha-icon icon="mdi:selection"></ha-icon>
            </button>
            <button
              class="map-mode-btn ${this._mapMode === "pin" ? "active" : ""}"
              @click=${(e) => {
                e.stopPropagation();
                this._setMapMode("pin");
              }}
              title="Pin & Go"
            >
              <ha-icon icon="mdi:map-marker-radius"></ha-icon>
            </button>
            <button
              class="map-mode-btn ${this._mapMode === "routines" ? "active" : ""}"
              @click=${(e) => {
                e.stopPropagation();
                this._setMapMode("routines");
                this._showRoutinePopup = true;
              }}
              title="Routines"
            >
              <ha-icon icon="mdi:playlist-check"></ha-icon>
            </button>
          </div>
        </div>

        ${data.settings.selectedMap
          ? html`
              <div class="floor-switcher-pill" @click=${(e) => e.stopPropagation()}>
                ${(data.settings.selectedMap.attributes?.options || ["Downstairs", "Upstairs"]).map(
                  (floor) => html`
                    <button
                      type="button"
                      class="floor-btn ${data.activeFloor === floor ? "active" : ""}"
                      @click=${() => this._switchFloor(floor)}
                    >
                      <span>${floor}</span>
                      ${data.isSyncingFloor && data.activeFloor === floor
                        ? html`<ha-icon icon="mdi:sync" class="spin-icon" style="--mdc-icon-size:12px; margin-left:3px;"></ha-icon>`
                        : ""}
                    </button>
                  `
                )}
              </div>
            `
          : ""}

        <div class="map-controls">
          <button
            class="map-btn ${this._mapLocked ? "active" : ""}"
            @click=${(e) => {
              e.stopPropagation();
              this._mapLocked = !this._mapLocked;
            }}
            title="${this._mapLocked ? "Unlock Zoom/Pan" : "Lock Map"}"
          >
            <ha-icon icon="${this._mapLocked ? "mdi:lock-outline" : "mdi:lock-open-outline"}"></ha-icon>
          </button>
          <button
            class="map-btn"
            @click=${(e) => {
              e.stopPropagation();
              if (!this._mapLocked) this._mapZoom = Math.min(this._mapZoom + 0.5, 4);
            }}
            title="Zoom In"
          >
            <ha-icon icon="mdi:plus"></ha-icon>
          </button>
          <button
            class="map-btn"
            @click=${(e) => {
              e.stopPropagation();
              if (!this._mapLocked) this._mapZoom = Math.max(this._mapZoom - 0.5, 1);
            }}
            title="Zoom Out"
          >
            <ha-icon icon="mdi:minus"></ha-icon>
          </button>
          <button
            class="map-btn"
            @click=${(e) => {
              e.stopPropagation();
              this._mapZoom = 1;
              this._mapPan = { x: 0, y: 0 };
            }}
            title="Reset View"
          >
            <ha-icon icon="mdi:crosshairs-gps"></ha-icon>
          </button>
        </div>

        <div
          class="map-transform"
          style="transform: translate(${this._mapPan.x}px, ${this._mapPan.y}px) scale(${this._mapZoom});"
        >
          ${data.mapUrl
            ? html`
                <div
                  id="map-wrapper"
                  class="${mapDim.loaded ? "sized" : ""}"
                  style="--map-ar: ${mapDim.loaded && mapDim.h ? mapDim.w / mapDim.h : 1};"
                >
                  <img
                    src="${data.mapUrl}"
                    @load=${(e) => {
                      const info = {
                        w: e.target.naturalWidth || 800,
                        h: e.target.naturalHeight || 800,
                        url: data.mapUrl,
                        loaded: true,
                      };
                      this._imgInfo = info;
                      if (data.mapId) {
                        this._mapDimCache = { ...this._mapDimCache, [data.mapId]: info };
                      }
                    }}
                    draggable="false"
                  />

                  ${mapDim.loaded
                    ? data.mapData.rooms.map((r) => {
                        const p1 = this._vacToPct(r.x0, r.y0, data.mapData, mapDim);
                        const p2 = this._vacToPct(r.x1, r.y1, data.mapData, mapDim);
                        if (!p1 || !p2) return "";
                        const isSelected = this._selectedRoomIds.includes(r.id);
                        return html`
                          <div
                            class="room-overlay ${isSelected ? "selected" : ""}"
                            style="left:${Math.min(p1.x, p2.x) * 100}%; top:${Math.min(p1.y, p2.y) * 100}%; width:${Math.abs(p2.x - p1.x) * 100}%; height:${Math.abs(p2.y - p1.y) * 100}%;"
                            @click=${(e) => {
                              if (this._mapMode !== "rooms") return;
                              e.stopPropagation();
                              this._selectedRoomIds = isSelected
                                ? this._selectedRoomIds.filter((id) => id !== r.id)
                                : [...this._selectedRoomIds, r.id];
                            }}
                          >
                            ${isSelected ? html`<ha-icon icon="mdi:check-circle" class="room-check"></ha-icon>` : ""}
                          </div>
                        `;
                      })
                    : ""}

                  ${this._mapMode === "pin" && this._targetPin
                    ? html`
                        <div
                          class="target-pin"
                          style="left:${this._targetPin.x * 100}%; top:${this._targetPin.y * 100}%;"
                        >
                          <ha-icon icon="mdi:map-marker"></ha-icon>
                        </div>
                      `
                    : ""}

                  ${this._mapMode === "zones" && this._customZone
                    ? (() => {
                        const zBounds = this._getZoneVacBounds(this._customZone, data.mapData, mapDim);
                        const useFeet = this.hass?.config?.unit_system?.length === "mi";
                        const dimLabel = zBounds
                          ? useFeet
                            ? `${(zBounds.widthM * 3.28084).toFixed(1)} × ${(zBounds.heightM * 3.28084).toFixed(1)} ft`
                            : `${zBounds.widthM.toFixed(1)} × ${zBounds.heightM.toFixed(1)} m`
                          : "";
                        return html`
                          <div
                            class="custom-zone"
                            style="left:${this._customZone.x * 100}%; top:${this._customZone.y * 100}%; width:${this._customZone.w * 100}%; height:${this._customZone.h * 100}%;"
                            @click=${(e) => e.stopPropagation()}
                          >
                            <div
                              class="zone-handle fill"
                              @pointerdown=${(e) => this._startZoneDrag(e, "move")}
                            ></div>
                            ${dimLabel ? html`<span class="zone-dim-badge">${dimLabel}</span>` : ""}
                            ${["tl", "tr", "bl", "br"].map(
                              (pos) => html`
                                <div
                                  class="zone-handle corner ${pos}"
                                  @pointerdown=${(e) => this._startZoneDrag(e, pos)}
                                >
                                  <div class="corner-dot"></div>
                                </div>
                              `
                            )}
                          </div>
                        `;
                      })()
                    : ""}
                </div>
              `
            : html`<div style="color:var(--secondary-text-color)">No Map Available</div>`}
        </div>

        <div class="battery-badge">
          <ha-icon
            icon="${data.isCharging ? "mdi:battery-charging" : "mdi:battery"}"
            style="color:${data.isCharging ? "#16a34a" : data.batteryLevel <= 20 ? "#ef4444" : "var(--primary-color)"}; --mdc-icon-size:16px;"
          ></ha-icon>
          <span>${data.batteryLevel}%</span>
        </div>

        ${isDryingActive
          ? html`
              <div
                class="drying-badge ${data.dock.mopDryingSwitch ? "clickable" : ""}"
                @click=${(e) => {
                  if (data.dock.mopDryingSwitch) {
                    e.stopPropagation();
                    this._toggleSwitch(
                      data.dock.mopDryingSwitch.entity_id,
                      data.dock.mopDryingSwitch.state
                    );
                  }
                }}
                title="Click to toggle Mop Drying"
              >
                <ha-icon icon="mdi:fan" class="spin-icon" style="--mdc-icon-size:15px;"></ha-icon>
                <span>Drying ${formatDryingTime(dryingTimeRaw)}</span>
              </div>
            `
          : ""}

        ${hasSelection
          ? html`
              <div class="selection-pill">
                <span>
                  ${this._mapMode === "zones"
                    ? "Zone Ready"
                    : this._mapMode === "pin"
                    ? "Target Set"
                    : this._mapMode === "routines"
                    ? "Routine Ready"
                    : `${this._selectedRoomIds.length} Room(s)`}
                </span>
                <button
                  @click=${(e) => {
                    e.stopPropagation();
                    this._customZone = null;
                    this._selectedRoomIds = [];
                    this._targetPin = null;
                    this._selectedRoutineId = null;
                    this._mapMode = "rooms";
                  }}
                >
                  <ha-icon icon="mdi:close" style="--mdc-icon-size:15px;"></ha-icon>
                </button>
              </div>
            `
          : ""}
      </div>

      ${this._renderMapQuickControls(data, hasSelection, isCleaning)}
      ${this._showRoutinePopup ? this._renderRoutinePopup(data.manualRoutines) : ""}
      ${this._renderQuickPopups(data)}
    `;
  }

  _renderSelectRow(label, icon, currentVal, options = [], onSelect) {
    const cleanOpts = (options || []).filter((o) => {
      const low = String(o).toLowerCase();
      return low !== "unknown" && low !== "unavailable";
    });
    if (cleanOpts.length === 0) return "";
    const curValid = cleanOpts.includes(currentVal) ? currentVal : cleanOpts[0];
    return html`
      <div class="passable-select-row">
        <div class="select-row-label">
          <ha-icon icon="${icon}" style="--mdc-icon-size:17px; color:var(--primary-color);"></ha-icon>
          <span>${label}</span>
        </div>
        <div class="select-wrap">
          <select
            class="passable-select"
            aria-label="${label}"
            .value=${String(curValid)}
            @change=${(e) => onSelect(e.target.value)}
          >
            ${cleanOpts.map(
              (opt) => html`<option value="${opt}" ?selected=${opt === curValid}>${formatSettingName(opt)}</option>`
            )}
          </select>
          <ha-icon icon="mdi:chevron-down" class="select-chevron"></ha-icon>
        </div>
      </div>
    `;
  }

  _renderMapQuickControls(data, hasSelection, isCleaning) {
    const prefs = this._getEffectiveCleanSettings(data);
    const showConfigPanel = this._mapMode !== "pin" && this._mapMode !== "routines";
    const configTitle =
      this._mapMode === "zones"
        ? "Zone Clean Settings"
        : this._mapMode === "rooms" && this._selectedRoomIds.length > 0
        ? "Room Clean Settings"
        : "Clean Settings";
    const modeMeta = {
      vacuum: { label: "Vacuum", icon: "mdi:vacuum-outline" },
      vac_and_mop: { label: "Vac & Mop", icon: "mdi:broom" },
      mop: { label: "Mop", icon: "mdi:water-outline" },
      custom: { label: "Custom", icon: "mdi:tune" },
    };

    const primaryLabel = this._isStartingClean
      ? "Starting..."
      : this._mapMode === "zones" && this._customZone
      ? "Clean Zone"
      : this._mapMode === "rooms" && this._selectedRoomIds.length > 0
      ? `Clean ${this._selectedRoomIds.length} Room${this._selectedRoomIds.length === 1 ? "" : "s"}`
      : this._mapMode === "pin" && this._targetPin
      ? "Go to Pin"
      : this._mapMode === "routines" && this._selectedRoutineId
      ? "Run Routine"
      : isCleaning
      ? "Pause"
      : "Start Clean";

    return html`
      <div class="controls-bar-stack">
        ${showConfigPanel
          ? html`
              <div class="clean-config-panel">
                <div class="clean-config-header">
                  <span class="clean-config-title">${configTitle}</span>
                  ${this._mapMode === "zones" || this._mapMode === "rooms"
                    ? html`
                        <button
                          type="button"
                          class="passes-chip"
                          @click=${() => (this._repeats = this._repeats >= 3 ? 1 : this._repeats + 1)}
                          title="Number of passes"
                        >
                          <ha-icon icon="mdi:repeat" style="--mdc-icon-size:14px;"></ha-icon>
                          <span>${this._repeats}× Pass${this._repeats === 1 ? "" : "es"}</span>
                        </button>
                      `
                    : ""}
                </div>

                ${prefs.modeOpts.length > 0
                  ? html`
                      <div class="mode-segment-group" role="group" aria-label="Cleaning Mode">
                        ${prefs.modeOpts.map((opt) => {
                          const meta = modeMeta[opt] || { label: formatSettingName(opt), icon: "mdi:broom" };
                          return html`
                            <button
                              type="button"
                              class="mode-seg-btn ${prefs.mode === opt ? "active" : ""}"
                              aria-pressed="${prefs.mode === opt ? "true" : "false"}"
                              @click=${() => this._selectJobMode(data, opt)}
                            >
                              <ha-icon icon="${meta.icon}" style="--mdc-icon-size:16px;"></ha-icon>
                              <span>${meta.label}</span>
                            </button>
                          `;
                        })}
                      </div>
                    `
                  : ""}

                ${prefs.mode === "custom"
                  ? html`
                      <div class="clean-custom-note">
                        <ha-icon icon="mdi:information-outline" style="--mdc-icon-size:15px;"></ha-icon>
                        <span>Uses per-room settings from the Roborock app</span>
                      </div>
                    `
                  : html`
                      <div class="clean-params-grid">
                        ${prefs.usesVacuum && prefs.suctionOpts.length > 0
                          ? html`
                              <button
                                type="button"
                                class="clean-param-btn"
                                @click=${() => (this._activePopup = "fan_speed")}
                              >
                                <span class="param-label">Suction</span>
                                <span class="param-value">
                                  <ha-icon icon="mdi:fan" style="--mdc-icon-size:15px;"></ha-icon>
                                  <span>${formatSettingName(prefs.fanSpeed || "balanced")}</span>
                                </span>
                              </button>
                            `
                          : ""}
                        ${prefs.usesMop && data.entities.mopIntensity && prefs.waterOpts.length > 0
                          ? html`
                              <button
                                type="button"
                                class="clean-param-btn"
                                @click=${() => (this._activePopup = "mop_intensity")}
                              >
                                <span class="param-label">Water Flow</span>
                                <span class="param-value">
                                  <ha-icon icon="mdi:water-outline" style="--mdc-icon-size:15px;"></ha-icon>
                                  <span>${formatSettingName(prefs.mopIntensity || "medium")}</span>
                                </span>
                              </button>
                            `
                          : ""}
                        ${prefs.usesMop && data.entities.mopMode && prefs.routeOpts.length > 0
                          ? html`
                              <button
                                type="button"
                                class="clean-param-btn"
                                @click=${() => (this._activePopup = "mop_mode")}
                              >
                                <span class="param-label">Mop Route</span>
                                <span class="param-value">
                                  <ha-icon icon="mdi:gesture-swipe" style="--mdc-icon-size:15px;"></ha-icon>
                                  <span>${formatSettingName(prefs.mopMode || "standard")}</span>
                                </span>
                              </button>
                            `
                          : ""}
                      </div>
                    `}
              </div>
            `
          : ""}

        <div class="control-pill-row">
          <button
            type="button"
            class="main-play-btn ${hasSelection ? "selection labeled" : isCleaning ? "cleaning" : ""}"
            ?disabled=${this._isStartingClean}
            @click=${() =>
              hasSelection
                ? this._cleanSelected(data.mapData)
                : isCleaning
                ? this._doAction("pause")
                : this._startFullClean(data)}
            title="${primaryLabel}"
          >
            <ha-icon
              icon="${this._isStartingClean ? "mdi:loading" : isCleaning && !hasSelection ? "mdi:pause" : "mdi:play"}"
              class="${this._isStartingClean ? "spin-icon" : ""}"
              style="--mdc-icon-size:24px;"
            ></ha-icon>
            ${hasSelection || this._isStartingClean ? html`<span>${primaryLabel}</span>` : ""}
          </button>

          <button type="button" class="control-btn" @click=${() => this._doAction("stop")} title="Stop">
            <ha-icon icon="mdi:stop"></ha-icon>
          </button>
          <button type="button" class="control-btn" @click=${() => this._doAction("return_to_base")} title="Dock">
            <ha-icon icon="mdi:home-import-outline"></ha-icon>
          </button>
          <button type="button" class="control-btn" @click=${(e) => this._locateRobot(e)} title="Locate Robot">
            <ha-icon icon="mdi:crosshairs-gps"></ha-icon>
          </button>
        </div>
      </div>
    `;
  }

  _renderQuickPopups(data) {
    const prefs = this._getEffectiveCleanSettings(data);
    const renderOptOverlay = (id, title, opts, current, onSelect) => {
      if (this._activePopup !== id) return "";
      return html`
        <div class="local-overlay" @click=${() => (this._activePopup = null)}>
          <div class="local-sheet" @click=${(e) => e.stopPropagation()}>
            <div class="local-sheet-header">
              <button
                type="button"
                class="close-button"
                @click=${() => (this._activePopup = null)}
                aria-label="Close"
                title="Close"
              >
                <ha-icon icon="mdi:close"></ha-icon>
              </button>
              <h3>${title}</h3>
            </div>
            <div class="local-sheet-body">
              ${opts.map(
                (opt) => html`
                  <button
                    class="modal-opt-btn ${current === opt ? "active" : ""}"
                    @click=${() => {
                      onSelect(opt);
                      this._activePopup = null;
                    }}
                  >
                    <span>${formatSettingName(opt)}</span>
                    ${current === opt ? html`<ha-icon icon="mdi:check"></ha-icon>` : ""}
                  </button>
                `
              )}
            </div>
          </div>
        </div>
      `;
    };
    return html`
      ${renderOptOverlay(
        "fan_speed",
        "Suction Power",
        prefs.suctionOpts,
        prefs.fanSpeed,
        (v) => this._selectJobFanSpeed(data, v)
      )}
      ${data.entities.mopIntensity
        ? renderOptOverlay(
            "mop_intensity",
            "Mop Water Flow",
            prefs.waterOpts,
            prefs.mopIntensity,
            (v) => this._selectJobMopIntensity(data, v)
          )
        : ""}
      ${data.entities.mopMode
        ? renderOptOverlay(
            "mop_mode",
            "Mop Route Pattern",
            prefs.routeOpts,
            prefs.mopMode,
            (v) => this._selectJobMopMode(data, v)
          )
        : ""}
    `;
  }

  _renderRoutinePopup(manualRoutines) {
    return html`
      <div class="local-overlay" @click=${() => (this._showRoutinePopup = false)}>
        <div class="local-sheet" @click=${(e) => e.stopPropagation()}>
          <div class="local-sheet-header">
            <button
              type="button"
              class="close-button"
              @click=${() => (this._showRoutinePopup = false)}
              aria-label="Close"
              title="Close"
            >
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
            <h3>Select Cleaning Routine</h3>
          </div>
          <div class="local-sheet-body">
            ${manualRoutines.length === 0
              ? html`<p style="color:var(--m3-on-surface-variant)">No routines discovered.</p>`
              : manualRoutines.map(
                  (r) => html`
                    <button
                      class="modal-opt-btn ${this._selectedRoutineId === r.id ? "active" : ""}"
                      @click=${() => {
                        this._selectedRoutineId = r.id;
                        this._showRoutinePopup = false;
                      }}
                    >
                      <span>${r.name}</span>
                      ${this._selectedRoutineId === r.id ? html`<ha-icon icon="mdi:check"></ha-icon>` : ""}
                    </button>
                  `
                )}
          </div>
        </div>
      </div>
    `;
  }

  _renderControlsAndDockTab(data) {
    const isWashing = data.dock.mopWashingSwitch?.state === "on";
    const isDrying =
      data.dock.mopDryingSwitch?.state === "on" || data.dock.mopDryingSensor?.state === "on";
    const isEmptying = data.dock.dustEmptyingSwitch?.state === "on";
    const hasDockErr =
      data.dock.dockError &&
      !["ok", "none", "off", "unavailable"].includes(data.dock.dockError.state.toLowerCase());

    return html`
      <!-- Q Revo Multifunctional Dock Card -->
      <div class="passable-section-card">
        <div class="passable-section-header">
          <span class="passable-section-title">Q Revo Multifunctional Dock</span>
          <span class="zone-inline-chip ${hasDockErr ? "danger" : "good"}">
            ${hasDockErr ? formatSettingName(data.dock.dockError.state) : "Dock Ready"}
          </span>
        </div>

        <div class="dock-hero-row">
          ${this._renderQRevoDockSvg(isWashing, isDrying, isEmptying, hasDockErr, 48)}
          <div class="dock-action-grid">
            ${data.dock.mopWashingSwitch
              ? html`
                  <button
                    class="dock-action-btn ${isWashing ? "active" : ""}"
                    @click=${() =>
                      this._toggleSwitch(
                        data.dock.mopWashingSwitch.entity_id,
                        data.dock.mopWashingSwitch.state
                      )}
                  >
                    <ha-icon icon="mdi:washing-machine"></ha-icon>
                    <span>${isWashing ? "Washing Mops..." : "Wash Mops"}</span>
                  </button>
                `
              : ""}
            ${data.dock.dustEmptyingSwitch
              ? html`
                  <button
                    class="dock-action-btn ${isEmptying ? "active" : ""}"
                    @click=${() =>
                      this._toggleSwitch(
                        data.dock.dustEmptyingSwitch.entity_id,
                        data.dock.dustEmptyingSwitch.state
                      )}
                  >
                    <ha-icon icon="mdi:delete-empty-outline"></ha-icon>
                    <span>${isEmptying ? "Emptying..." : "Empty Dustbin"}</span>
                  </button>
                `
              : ""}
            ${data.dock.mopDryingSwitch
              ? html`
                  <button
                    class="dock-action-btn ${isDrying ? "active" : ""}"
                    @click=${() =>
                      this._toggleSwitch(
                        data.dock.mopDryingSwitch.entity_id,
                        data.dock.mopDryingSwitch.state
                      )}
                  >
                    <ha-icon icon="mdi:fan"></ha-icon>
                    <span>
                      ${isDrying
                        ? `Drying (${formatDryingTime(data.dock.mopDryingTime?.state) || "On"})`
                        : "Dry Mops"}
                    </span>
                  </button>
                `
              : ""}
            ${data.dock.resolveErrorBtn
              ? html`
                  <button
                    class="dock-action-btn ${hasDockErr ? "warn" : ""}"
                    @click=${() => this._trigger(data.dock.resolveErrorBtn, "Resolve dock error sent")}
                  >
                    <ha-icon icon="mdi:wrench-check-outline"></ha-icon>
                    <span>Resolve Error</span>
                  </button>
                `
              : ""}
          </div>
        </div>

        ${data.dock.emptyMode
          ? this._renderSelectRow(
              "Auto-Empty Mode",
              "mdi:delete-sweep-outline",
              data.dock.emptyMode.state,
              data.dock.emptyMode.attributes?.options || [],
              (opt) => this._setSelect(data.dock.emptyMode.entity_id, opt)
            )
          : ""}

        ${data.dock.childLock
          ? html`
              <div class="drawer-row">
                <span>Dock Child Lock</span>
                <button
                  class="switch-pill ${data.dock.childLock.state === "on" ? "active" : ""}"
                  @click=${() =>
                    this._toggleSwitch(data.dock.childLock.entity_id, data.dock.childLock.state)}
                >
                  ${data.dock.childLock.state === "on" ? "ON" : "OFF"}
                </button>
              </div>
            `
          : ""}
      </div>

      <!-- Cleaning Settings -->
      ${(() => {
        const prefs = this._getEffectiveCleanSettings(data);
        const modeOptsAll = this._getModeOptions(data, false);
        return html`
          <div class="passable-section-card">
            <div class="passable-section-header">
              <span class="passable-section-title">Robot Cleaning Preferences</span>
            </div>

            ${data.entities.cleaningMode
              ? this._renderSelectRow(
                  "Cleaning Mode",
                  "mdi:broom",
                  prefs.mode,
                  modeOptsAll,
                  (opt) => this._selectJobMode(data, opt)
                )
              : ""}

            ${prefs.usesVacuum && prefs.suctionOpts.length > 0
              ? this._renderSelectRow(
                  "Suction Power",
                  "mdi:fan",
                  prefs.fanSpeed,
                  prefs.suctionOpts,
                  (opt) => this._selectJobFanSpeed(data, opt)
                )
              : ""}

            ${prefs.usesMop && data.entities.mopIntensity && prefs.waterOpts.length > 0
              ? this._renderSelectRow(
                  "Mop Water Flow",
                  "mdi:water-outline",
                  prefs.mopIntensity,
                  prefs.waterOpts,
                  (opt) => this._selectJobMopIntensity(data, opt)
                )
              : ""}

            ${prefs.usesMop && data.entities.mopMode && prefs.routeOpts.length > 0
              ? this._renderSelectRow(
                  "Mop Route Pattern",
                  "mdi:gesture-swipe",
                  prefs.mopMode,
                  prefs.routeOpts,
                  (opt) => this._selectJobMopMode(data, opt)
                )
              : ""}

            ${prefs.mode === "custom"
              ? html`
                  <div class="clean-custom-note">
                    <ha-icon icon="mdi:information-outline" style="--mdc-icon-size:15px;"></ha-icon>
                    <span>Uses per-room settings from the Roborock app</span>
                  </div>
                `
              : ""}

            ${data.settings.volume
              ? (() => {
                  const vMin = Number(data.settings.volume.attributes?.min ?? 0);
                  const vMax = Number(data.settings.volume.attributes?.max ?? 100);
                  const vVal = Math.round(parseFloat(data.settings.volume.state) || 0);
                  const vPct = vMax > vMin ? Math.max(0, Math.min(100, ((vVal - vMin) / (vMax - vMin)) * 100)) : 0;
                  return html`
                    <div class="slider-control">
                      <div class="slider-header">
                        <span>Voice Volume</span>
                        <span class="slider-val">${vVal}%</span>
                      </div>
                      <div class="p-slider-wrap">
                        <div class="p-slider-track">
                          <div class="p-slider-fill" style="width:clamp(0px, calc(${vPct}% - 8px), calc(100% - 16px));"></div>
                          <div class="p-slider-handle"></div>
                          <div class="p-slider-rest"></div>
                        </div>
                        <input
                          type="range"
                          class="p-range-input"
                          min="${vMin}"
                          max="${vMax}"
                          step="5"
                          .value=${String(vVal)}
                          @change=${(e) => this._setNum(data.settings.volume.entity_id, e.target.value)}
                        />
                      </div>
                    </div>
                  `;
                })()
              : ""}
          </div>
        `;
      })()}
    `;
  }

  _renderSchedulingTab(data) {
    const days = [
      { id: "sunday", label: "S" },
      { id: "monday", label: "M" },
      { id: "tuesday", label: "T" },
      { id: "wednesday", label: "W" },
      { id: "thursday", label: "T" },
      { id: "friday", label: "F" },
      { id: "saturday", label: "S" },
    ];
    const isEnabled = data.scheduleEnableObj?.state === "on";

    return html`
      <div class="passable-section-card">
        <div class="drawer-row">
          <div class="row-text-stack">
            <strong>Morning Cleaning Schedule</strong>
            <span>Runs configured daily routine automatically</span>
          </div>
          <button
            class="switch-pill ${isEnabled ? "active" : ""}"
            @click=${() =>
              data.scheduleEnableObj &&
              this._toggleSwitch(data.scheduleEnableId, data.scheduleEnableObj.state)}
          >
            ${isEnabled ? "ON" : "OFF"}
          </button>
        </div>

        ${data.settings.postDinnerEnable
          ? html`
              <div class="drawer-row">
                <div class="row-text-stack">
                  <strong>Post-Dinner Kitchen & Dining</strong>
                  <span>
                    ${data.settings.postDinnerCanceled?.state === "on"
                      ? "Tonight's run canceled"
                      : "Evening crumb cleanup automation"}
                  </span>
                </div>
                <button
                  class="switch-pill ${data.settings.postDinnerEnable.state === "on" ? "active" : ""}"
                  @click=${() =>
                    this._toggleSwitch(
                      data.settings.postDinnerEnable.entity_id,
                      data.settings.postDinnerEnable.state
                    )}
                >
                  ${data.settings.postDinnerEnable.state === "on" ? "ON" : "OFF"}
                </button>
              </div>
            `
          : ""}

        ${data.manualRoutines.map(
          (routine) => html`
            <div class="schedule-routine-block">
              <div class="schedule-routine-header">
                <span>${routine.name}</span>
                <button
                  class="tray-action-btn"
                  @click=${() => this._trigger(routine.id, `Running ${routine.name}`)}
                >
                  Run Now
                </button>
              </div>
              <div class="days-row">
                ${days.map((day) => {
                  const entId = `input_select.cleaning_routine_${day.id}`;
                  const selectObj = this.hass.states[entId];
                  const isSelected = selectObj?.state === routine.name;
                  const options = selectObj?.attributes?.options || [];
                  const offOption =
                    options.find((opt) =>
                      ["no cleaning", "none", "off", "disabled", "no clean"].includes(
                        opt.toLowerCase().trim()
                      )
                    ) || "No Cleaning";
                  return html`
                    <button
                      class="day-btn ${isSelected ? "active" : ""}"
                      @click=${() =>
                        selectObj &&
                        this._setInpSelect(entId, isSelected ? offOption : routine.name)}
                    >
                      ${day.label}
                    </button>
                  `;
                })}
              </div>
            </div>
          `
        )}
      </div>

      ${data.settings.dndSwitch
        ? html`
            <div class="passable-section-card">
              <div class="drawer-row">
                <div class="row-text-stack">
                  <strong>Do Not Disturb</strong>
                  <span>Silences voice prompts & dock auto-empty during quiet hours</span>
                </div>
                <button
                  class="switch-pill ${data.settings.dndSwitch.state === "on" ? "active" : ""}"
                  @click=${() =>
                    this._toggleSwitch(
                      data.settings.dndSwitch.entity_id,
                      data.settings.dndSwitch.state
                    )}
                >
                  ${data.settings.dndSwitch.state === "on" ? "ON" : "OFF"}
                </button>
              </div>
              ${data.settings.dndBegin && data.settings.dndEnd
                ? html`
                    <div class="dnd-times-row">
                      <label class="time-field">
                        <span>Begin</span>
                        <input
                          type="time"
                          .value=${String(data.settings.dndBegin.state).slice(0, 5)}
                          @change=${(e) =>
                            this._setTime(data.settings.dndBegin.entity_id, `${e.target.value}:00`)}
                        />
                      </label>
                      <label class="time-field">
                        <span>End</span>
                        <input
                          type="time"
                          .value=${String(data.settings.dndEnd.state).slice(0, 5)}
                          @change=${(e) =>
                            this._setTime(data.settings.dndEnd.entity_id, `${e.target.value}:00`)}
                        />
                      </label>
                    </div>
                  `
                : ""}
            </div>
          `
        : ""}
    `;
  }

  _renderDiagnosticsTab(data) {
    const diagRow = (label, ent, okStates = ["ok", "none", "off"]) => {
      if (!ent || ent.state === "unavailable" || ent.state === "unknown") return "";
      const valLow = String(ent.state).toLowerCase();
      const isOk = okStates.includes(valLow);
      let text = formatSettingName(ent.state);
      if (valLow === "off") text = okStates.includes("off") ? "OK" : "Missing";
      if (valLow === "on") text = okStates.includes("on") ? "Attached" : "Alert";
      return html`
        <div class="diag-row" @click=${() => this._moreInfo(ent.entity_id)}>
          <span>${label}</span>
          <strong class="${isOk ? "tone-good" : "tone-danger"}">${text}</strong>
        </div>
      `;
    };

    return html`
      ${data.entities.totalArea || data.entities.totalCount
        ? html`
            <div class="kpi-grid-3">
              ${data.entities.totalCount
                ? html`<div class="kpi-card">
                    <span class="kpi-lbl">Total Runs</span>
                    <span class="kpi-num">${Number(data.entities.totalCount.state).toLocaleString()}</span>
                  </div>`
                : ""}
              ${data.entities.totalArea
                ? html`<div class="kpi-card">
                    <span class="kpi-lbl">Total Area</span>
                    <span class="kpi-num">${Math.round(parseFloat(data.entities.totalArea.state)).toLocaleString()} m²</span>
                  </div>`
                : ""}
              ${data.entities.totalTime
                ? html`<div class="kpi-card">
                    <span class="kpi-lbl">Run Hours</span>
                    <span class="kpi-num">${Math.round(parseFloat(data.entities.totalTime.state)).toLocaleString()} h</span>
                  </div>`
                : ""}
            </div>
          `
        : ""}

      <div class="passable-section-card">
        <div class="passable-section-header">
          <span class="passable-section-title">Consumables & Maintenance</span>
        </div>
        ${data.consumables.map((item) => {
          const hasVal = item.hours !== null;
          const color = !hasVal
            ? "var(--secondary-text-color)"
            : item.overdue
            ? "#ef4444"
            : item.pct < 20
            ? "#ef4444"
            : item.pct < 50
            ? "#f59e0b"
            : "#16a34a";
          return html`
            <div class="consumable-item">
              <div class="consumable-top">
                <span class="consumable-lbl">${item.label}</span>
                <div class="consumable-right">
                  ${hasVal
                    ? item.overdue
                      ? html`<span class="zone-inline-chip danger">
                          Overdue (${Math.abs(Math.round(item.hours))}h)
                        </span>`
                      : html`<span class="consumable-hrs">${Math.round(item.hours)} h left</span>`
                    : ""}
                  ${item.reset
                    ? html`<button
                        class="reset-btn"
                        @click=${() => this._trigger(item.reset, `${item.label} reset`)}
                      >
                        <ha-ripple></ha-ripple>
                        Reset
                      </button>`
                    : ""}
                </div>
              </div>
              ${hasVal
                ? html`
                    <div class="progress-bg">
                      <div class="progress-fill" style="width:${item.pct}%; background:${color};"></div>
                      <div class="progress-rest"></div>
                    </div>
                  `
                : ""}
            </div>
          `;
        })}
      </div>

      <div class="passable-section-card">
        <div class="passable-section-header">
          <span class="passable-section-title">Dock & Sensor Hardware</span>
        </div>
        <div class="diag-list">
          ${diagRow("Vacuum Error", data.entities.vacuumError, ["none", "ok"])}
          ${diagRow("Dock Error", data.dock.dockError, ["ok", "none"])}
          ${diagRow("Clean Water Tank", data.dock.cleanWater, ["off", "ok"])}
          ${diagRow("Dirty Water Tank", data.dock.dirtyWater, ["off", "ok"])}
          ${diagRow("Water Shortage", data.entities.waterShortage, ["off"])}
          ${diagRow("Mop Pads Attached", data.entities.mopAttached, ["on"])}
          ${diagRow("Water Box Attached", data.entities.waterBoxAttached, ["on"])}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MAIN RENDER
  // =========================================================================

  render() {
    if (!this.config?.entity) {
      this._hasRenderedData = false;
      return html`
        <ha-card>
          <div class="header">
            <div class="header-left">
              <h1 class="title">
                <ha-icon icon="mdi:robot-vacuum" style="margin-right:8px; color:var(--primary-color);"></ha-icon>
                Passable Vacuum Card
              </h1>
              <p class="subtitle">Select a vacuum entity in the editor</p>
            </div>
          </div>
        </ha-card>
      `;
    }

    const data = this.data;
    if (!data) {
      this._hasRenderedData = false;
      return html`
        <ha-card>
          <div class="header">
            <div class="header-left">
              <h1 class="title">
                <ha-icon icon="mdi:robot-vacuum" style="margin-right:8px; color:var(--primary-color);"></ha-icon>
                Passable Vacuum Card
              </h1>
              <p class="subtitle">Waiting for ${this.config.entity}...</p>
            </div>
          </div>
        </ha-card>
      `;
    }
    this._hasRenderedData = true;

    const isCleaning = ["cleaning", "returning", "moving"].includes(data.state);
    const isSummaryMode = this.config.display_mode === "summary";

    return html`
      <ha-card class="container">
        <div class="toast ${this._toastMsg && !this._modalOpen ? "show" : ""}">
          <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
          <span>${this._toastMsg}</span>
        </div>

        ${this.config.show_header !== false
          ? html`
              <div class="header">
                <div class="header-left">
                  <h1 class="title">
                    <ha-icon icon="mdi:robot-vacuum" style="margin-right:8px; color:var(--primary-color);"></ha-icon>
                    ${data.vacuumName}
                  </h1>
                  <p class="subtitle">
                    ${validRoomLabel(data.entities.currentRoom?.state, data.activeFloor || data.settings.selectedMap?.state || "Floor Care")} • ${data.batteryLevel}% Battery
                  </p>
                </div>
                <div class="header-right">
                  <button
                    type="button"
                    class="strip-circle-btn"
                    @click=${(e) => this._locateRobot(e)}
                    title="Locate Robot"
                  >
                    <ha-icon icon="mdi:crosshairs-gps" style="--mdc-icon-size:15px;"></ha-icon>
                  </button>
                  <span class="status-chip ${isCleaning ? "active" : ""}">${data.state}</span>
                </div>
              </div>
            `
          : ""}

        ${isSummaryMode
          ? this._renderSummaryMode(data)
          : html`
              <div class="card-content ${this.config.show_header === false ? "no-header" : ""}">
                ${this._renderCommandCenterTabs()}
                ${this._renderActiveTabBody(data, isCleaning)}
              </div>
            `}

        ${this._modalOpen && isSummaryMode
          ? html`
              <div
                class="popup-overlay modal-shell"
                @click=${(ev) => {
                  if (ev.target === ev.currentTarget) this._closeModal();
                }}
              >
                <div
                  class="popup-content modal-shell-card"
                  @click=${(ev) => ev.stopPropagation()}
                  @touchstart=${this._handlePopupTouchStart}
                  @touchmove=${this._handlePopupTouchMove}
                  @touchend=${this._handlePopupTouchEnd}
                >
                  <div class="drag-handle"></div>
                  <div class="toast ${this._toastMsg ? "show" : ""}">
                    <ha-icon icon="mdi:check-circle" style="--mdc-icon-size:16px;"></ha-icon>
                    <span>${this._toastMsg}</span>
                  </div>
                  <div class="popup-header">
                    <button
                      type="button"
                      class="close-button"
                      @click=${() => this._closeModal()}
                      aria-label="Close"
                      title="Close"
                    >
                      <ha-icon icon="mdi:close"></ha-icon>
                    </button>
                    <div class="popup-header-left">
                      <div class="model-thumb-box compact">
                        ${this._renderQRevoRobotSvg(isCleaning, data.isCharging, false, 30)}
                      </div>
                      <div class="popup-title-stack">
                        <h3>${data.vacuumName}</h3>
                        <div class="popup-header-sub">
                          ${formatSettingName(data.state)} • ${data.batteryLevel}%
                          ${validRoomLabel(data.entities.currentRoom?.state) ? ` • ${validRoomLabel(data.entities.currentRoom?.state)}` : ""}
                        </div>
                      </div>
                    </div>
                  </div>

                  ${this._renderCommandCenterTabs()}

                  <div class="modal-scroll-area thin-scroll">
                    ${this._renderActiveTabBody(data, isCleaning)}
                  </div>
                </div>
              </div>
            `
          : ""}
      </ha-card>
    `;
  }

  static get styles() {
    return css`
      :host {
        display: block;
        width: 100%;
        box-sizing: border-box;
        font-family: var(--ha-font-family-body, var(--font-family, inherit));

        /* Material 3 Expressive Surface Hierarchy (Nerwyn Material You v5 + HA fallbacks) */
        --m3-surface-low: var(--md-sys-color-surface-container-low, var(--card-background-color, #fff));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-surface-high: var(--md-sys-color-surface-container-high, rgba(128, 128, 128, 0.12));
        --m3-surface-highest: var(--md-sys-color-surface-container-highest, rgba(128, 128, 128, 0.16));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));

        /* Material 3 Accent Roles */
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-on-primary: var(--md-sys-color-on-primary, var(--text-primary-color, #fff));
        --m3-primary-container: var(--md-sys-color-primary-container, color-mix(in srgb, var(--m3-primary) 18%, transparent));
        --m3-on-primary-container: var(--md-sys-color-on-primary-container, var(--m3-primary));
        --m3-secondary-container: var(--md-sys-color-secondary-container, color-mix(in srgb, var(--m3-primary) 14%, var(--m3-surface-high)));
        --m3-on-secondary-container: var(--md-sys-color-on-secondary-container, var(--m3-on-surface));
        --m3-tertiary: var(--md-sys-color-tertiary, #06b6d4);
        --m3-tertiary-container: var(--md-sys-color-tertiary-container, color-mix(in srgb, var(--m3-tertiary) 18%, transparent));
        --m3-on-tertiary-container: var(--md-sys-color-on-tertiary-container, var(--m3-tertiary));
        --m3-error: var(--md-sys-color-error, var(--error-color, #dc2626));
        --m3-error-container: var(--md-sys-color-error-container, color-mix(in srgb, var(--m3-error) 18%, transparent));
        --m3-on-error-container: var(--md-sys-color-on-error-container, var(--m3-error));

        /* Harmonized Semantic Vacuum & Dock Colors */
        --m3-good: var(--success-color, #16a34a);
        --m3-warn: var(--warning-color, #d97706);
        --m3-danger: var(--error-color, #dc2626);
        --m3-info: var(--info-color, #0284c7);
        --m3-dock: #06b6d4;

        /* Material 3 Expressive Shape Scale */
        --m3-radius-card: var(--ha-card-border-radius, var(--md-sys-shape-corner-extra-large, 28px));
        --m3-radius-inner: clamp(16px, calc(var(--ha-card-border-radius, 28px) - 8px), 20px);
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-radius-md: var(--md-sys-shape-corner-medium, 12px);
        --m3-radius-sm: var(--md-sys-shape-corner-small, 8px);
        --m3-radius-full: var(--md-sys-shape-corner-full, 9999px);

        /* Material 3 Expressive Spring Motion */
        --m3-spatial-fast: var(--md-sys-motion-expressive-spatial-fast, 350ms cubic-bezier(0.42, 1.67, 0.21, 0.90));
        --m3-spatial-default: var(--md-sys-motion-expressive-spatial-default, 500ms cubic-bezier(0.38, 1.21, 0.22, 1.00));
        --m3-effects-fast: var(--md-sys-motion-expressive-effects-fast, 150ms cubic-bezier(0.31, 0.94, 0.34, 1.00));
        --m3-effects-default: var(--md-sys-motion-expressive-effects-default, 200ms cubic-bezier(0.34, 0.80, 0.34, 1.00));

        /* State Layers & Focus */
        --m3-state-hover: color-mix(in srgb, var(--m3-on-surface) 8%, transparent);
        --m3-state-press: color-mix(in srgb, var(--m3-on-surface) 12%, transparent);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }

      button:focus-visible,
      select:focus-visible,
      input:focus-visible,
      .vac-summary-strip:focus-visible,
      .unit-tile-card:focus-visible,
      .diag-row:focus-visible,
      .drying-badge:focus-visible {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
      }

      ha-card.container,
      ha-card {
        border-radius: var(--m3-radius-card);
        background: var(--ha-card-background, var(--m3-surface-low));
        box-shadow: var(--ha-card-box-shadow, var(--md-sys-elevation-level1, 0 2px 4px rgba(0, 0, 0, 0.1)));
        color: var(--m3-on-surface);
        position: relative;
        overflow: hidden;
        box-sizing: border-box;
      }

      .toast {
        position: fixed;
        bottom: max(18px, env(safe-area-inset-bottom, 18px));
        left: 50%;
        transform: translateX(-50%) translateY(14px);
        background: var(--md-sys-color-inverse-surface, #313033);
        color: var(--md-sys-color-inverse-on-surface, #f4eff4);
        padding: 10px 16px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        font-size: 13px;
        font-weight: 600;
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--m3-effects-default), transform var(--m3-spatial-fast);
        z-index: 10005;
        display: flex;
        align-items: center;
        gap: 8px;
        max-width: calc(100vw - 32px);
        box-shadow: var(--md-sys-elevation-level3, 0 8px 24px rgba(0, 0, 0, 0.28));
      }
      .toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      .header {
        padding: 16px 16px 14px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
        margin-bottom: 12px;
      }
      .header-left {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-emphasized-headline-small-size, 22px);
        font-weight: var(--md-sys-typescale-emphasized-headline-small-weight, 600);
        line-height: var(--md-sys-typescale-headline-small-line-height, 28px);
        letter-spacing: var(--md-sys-typescale-headline-small-tracking, -0.01em);
        margin: 0;
        display: flex;
        align-items: center;
        color: var(--m3-on-surface);
      }
      .subtitle {
        color: var(--m3-on-surface-variant);
        font-size: var(--md-sys-typescale-body-medium-size, 14px);
        line-height: var(--md-sys-typescale-body-medium-line-height, 20px);
        margin: 4px 0 0;
      }
      .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .status-chip {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: var(--m3-radius-full);
        text-transform: uppercase;
        background: var(--m3-surface-high);
        color: var(--m3-on-surface-variant);
      }
      .status-chip.active {
        background: color-mix(in srgb, var(--m3-info) 16%, transparent);
        color: var(--m3-info);
      }

      .card-content {
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        container-type: inline-size;
      }
      .card-content.no-header {
        padding: 10px;
      }
      .header + .card-content {
        padding-top: 0;
      }

      /* SUMMARY STRIP */
      .vac-summary-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        min-height: 40px;
        border-radius: var(--m3-radius-inner);
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        cursor: pointer;
        box-sizing: border-box;
        transition: background var(--m3-effects-default), border-color var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }
      .vac-summary-strip:hover {
        background: color-mix(in srgb, var(--m3-surface) 92%, var(--m3-on-surface));
        border-color: color-mix(in srgb, var(--m3-primary) 42%, transparent);
      }
      .vac-summary-strip:active {
        transform: scale(0.99);
      }
      .vac-summary-strip.active {
        background: color-mix(in srgb, var(--m3-info) 12%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-info) 36%, transparent);
      }
      .vac-summary-strip.dock {
        background: color-mix(in srgb, var(--m3-dock) 12%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-dock) 36%, transparent);
      }
      .vac-summary-strip.warning {
        background: color-mix(in srgb, var(--m3-warn) 12%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-warn) 38%, transparent);
      }
      .vac-summary-strip.danger {
        background: color-mix(in srgb, var(--m3-danger) 12%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-danger) 45%, transparent);
      }
      .summary-strip-left {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
      }
      .summary-strip-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .summary-status-dot {
        width: 8px;
        height: 8px;
        border-radius: var(--m3-radius-full);
        flex-shrink: 0;
        background: var(--m3-good);
      }
      .summary-status-dot.active {
        background: var(--m3-info);
        box-shadow: 0 0 7px color-mix(in srgb, var(--m3-info) 65%, transparent);
      }
      .summary-status-dot.dock {
        background: var(--m3-dock);
      }
      .summary-status-dot.warning {
        background: var(--m3-warn);
      }
      .summary-status-dot.danger {
        background: var(--m3-danger);
      }
      .summary-status-label {
        font-size: 13.5px;
        font-weight: 700;
        color: var(--m3-on-surface);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .summary-sep {
        opacity: 0.4;
        font-size: 12px;
      }
      .summary-meta-pill {
        font-size: 12px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        font-variant-numeric: tabular-nums;
      }
      .strip-circle-btn {
        width: 34px;
        height: 34px;
        border-radius: var(--m3-radius-full);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        color: var(--m3-on-surface);
        cursor: pointer;
        padding: 0;
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .strip-circle-btn:hover {
        border-color: var(--m3-primary);
        background: color-mix(in srgb, var(--m3-surface-highest) 88%, var(--m3-on-surface));
      }
      .strip-circle-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.92);
      }
      .strip-circle-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }

      /* SUMMARY TILE */
      .unit-tile-card {
        position: relative;
        overflow: hidden;
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-inner);
        padding: 12px 13px 13px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        cursor: pointer;
        transition: background var(--m3-effects-default), border-color var(--m3-effects-fast), box-shadow var(--m3-effects-default), transform var(--m3-spatial-fast);
      }
      .unit-tile-card:hover {
        border-color: color-mix(in srgb, var(--m3-primary) 42%, transparent);
        box-shadow: var(--md-sys-elevation-level2, 0 3px 10px rgba(0, 0, 0, 0.1));
      }
      .unit-tile-card:active {
        transform: scale(0.992);
      }
      .unit-tile-card.state-active {
        background: color-mix(in srgb, var(--m3-info) 10%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-info) 42%, transparent);
      }
      .unit-tile-card.state-dock {
        background: color-mix(in srgb, var(--m3-dock) 10%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-dock) 36%, transparent);
      }
      .unit-tile-card.state-warning {
        background: color-mix(in srgb, var(--m3-warn) 10%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-warn) 44%, transparent);
      }
      .unit-tile-card.state-danger {
        background: color-mix(in srgb, var(--m3-danger) 10%, var(--m3-surface));
        border-color: color-mix(in srgb, var(--m3-danger) 50%, transparent);
      }
      .unit-tile-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .unit-tile-identity {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1;
        overflow: visible;
      }
      .model-thumb-box {
        width: 44px;
        height: 44px;
        border-radius: var(--m3-radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        overflow: visible;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        flex-shrink: 0;
      }
      .model-thumb-box.compact {
        width: 38px;
        height: 38px;
        border-radius: var(--m3-radius-md);
      }
      .unit-title-stack {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        flex: 1;
        overflow: hidden;
      }
      .unit-title-row {
        display: flex;
        align-items: center;
        flex-wrap: nowrap;
        gap: 5px;
        min-width: 0;
        overflow: hidden;
      }
      .unit-title {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-medium-size, 16px);
        font-weight: 700;
        margin: 0;
        color: var(--m3-on-surface);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .unit-alert-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
        padding-top: 6px;
        margin-top: 1px;
        border-top: 1px solid color-mix(in srgb, var(--m3-outline-variant) 42%, transparent);
      }
      .icon-corner-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 17px;
        height: 17px;
        padding: 0 4px;
        border-radius: var(--m3-radius-full);
        font-size: 10.5px;
        font-weight: 800;
        line-height: 17px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 0 2px var(--m3-surface);
        pointer-events: none;
        z-index: 2;
      }
      .icon-corner-badge.danger { background: var(--m3-danger); color: var(--m3-on-error, #fff); }
      .icon-corner-badge.warning { background: var(--m3-warn); color: var(--m3-on-surface, #111); }
      .icon-corner-badge.info { background: var(--m3-info, var(--m3-primary)); color: var(--m3-on-primary, #fff); }
      .icon-corner-badge.neutral { background: var(--m3-surface-highest); color: var(--m3-on-surface); }
      .icon-corner-badge.narrow-fallback { display: none; }
      @container (max-width: 340px) {
        .zone-inline-chip.compact-inline { display: none; }
        .icon-corner-badge.narrow-fallback { display: inline-flex; }
      }
      .unit-subtitle-row {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
        min-width: 0;
      }
      .sub-truncate {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .inline-tray-btn {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 3px 9px;
        min-height: 26px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .inline-tray-btn:hover {
        border-color: var(--m3-primary);
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
      }
      .inline-tray-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .inline-tray-btn ha-icon { --mdc-icon-size: 14px; }
      .unit-primary-right {
        text-align: right;
        flex-shrink: 0;
      }
      .unit-primary-val {
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: 24px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1.05;
        color: var(--m3-on-surface);
      }
      .unit-primary-sub {
        font-size: 12px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
      }

      .summary-rings-pair {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
      }
      .summary-ring-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }
      .summary-ring-wrap {
        position: relative;
        width: 42px;
        height: 42px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .summary-ring-svg {
        width: 42px;
        height: 42px;
        transform: rotate(-90deg);
      }
      .summary-ring-val {
        position: absolute;
        font-size: 10.5px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface);
      }
      .summary-ring-label {
        font-size: 10px;
        font-weight: 700;
        color: var(--m3-on-surface-variant);
      }

      .unit-telemetry-tray {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        padding-top: 8px;
        border-top: 1px dashed var(--m3-outline-variant);
      }
      .telemetry-mini-card {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 7px 9px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
      }
      .t-mini-label {
        font-size: 10.5px;
        font-weight: 700;
        color: var(--m3-on-surface-variant);
        text-transform: uppercase;
      }
      .t-mini-val {
        font-size: 12.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--m3-on-surface);
      }
      .tray-action-btn {
        position: relative;
        overflow: hidden;
        padding: 7px 12px;
        min-height: 34px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .tray-action-btn:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .tray-action-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .tray-action-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }

      .tile-hairline {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 4px;
        display: flex;
        align-items: center;
        gap: 4px;
        background: transparent;
      }
      .tile-hairline-fill {
        height: 100%;
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
        border-radius: var(--m3-radius-full);
        transition: width 0.4s ease;
      }
      .tile-hairline-rest {
        flex: 1;
        min-width: 4px;
        height: 100%;
        border-radius: var(--m3-radius-full);
        background: var(--md-sys-color-secondary-container, var(--m3-surface-highest));
        position: relative;
      }
      .tile-hairline-rest::after {
        content: "";
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
      }
      .tile-hairline-fill.shimmer::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(
          90deg,
          transparent 0%,
          rgba(255, 255, 255, 0.65) 50%,
          transparent 100%
        );
        animation: vacuum-shimmer 1.8s infinite linear;
      }
      @keyframes vacuum-shimmer {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(200%); }
      }

      .vac-footer-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: nowrap;
        min-width: 0;
        padding-top: 2px;
      }
      .footer-chips {
        display: flex;
        align-items: center;
        flex-wrap: nowrap;
        gap: 6px;
        min-width: 0;
        flex: 1;
        overflow-x: auto;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .footer-chips::-webkit-scrollbar {
        display: none;
      }
      .footer-chip {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 11px;
        min-height: 32px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .footer-chip:hover {
        border-color: var(--m3-primary);
        background: var(--m3-surface-high);
      }
      .footer-chip:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .footer-command-link {
        position: relative;
        overflow: hidden;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
        white-space: nowrap;
        background: none;
        border: none;
        padding: 6px 10px;
        min-height: 32px;
        border-radius: var(--m3-radius-full);
        color: var(--m3-primary);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        transition: background var(--m3-effects-fast), transform var(--m3-spatial-fast);
      }
      .footer-command-link:hover {
        background: var(--m3-state-hover);
      }
      .footer-command-link:active {
        transform: scale(0.96);
      }

      .zone-inline-chip {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border-radius: var(--m3-radius-full);
        font-size: 10.5px;
        font-weight: 700;
      }
      .zone-inline-chip.good { background: color-mix(in srgb, var(--m3-good) 16%, transparent); color: var(--m3-good); }
      .zone-inline-chip.info { background: color-mix(in srgb, var(--m3-info) 16%, transparent); color: var(--m3-info); }
      .zone-inline-chip.warning { background: color-mix(in srgb, var(--m3-warn) 18%, transparent); color: var(--m3-warn); }
      .zone-inline-chip.danger { background: color-mix(in srgb, var(--m3-danger) 18%, transparent); color: var(--m3-danger); }
      .zone-inline-chip.neutral { background: var(--m3-surface-highest); color: var(--m3-on-surface-variant); }

      /* TABS */
      .popup-tabs {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        background: transparent;
        padding: 0;
        gap: 2px;
        width: 100%;
        box-sizing: border-box;
      }
      .popup-tab {
        position: relative;
        overflow: hidden;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        padding: 8px 4px;
        min-height: 40px;
        border-radius: 8px;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 45%, transparent);
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 0.72rem;
        line-height: 1.15;
        font-weight: 600;
        text-align: center;
        white-space: normal;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .popup-tab:first-child {
        border-start-start-radius: var(--m3-radius-full);
        border-end-start-radius: var(--m3-radius-full);
      }
      .popup-tab:last-child {
        border-start-end-radius: var(--m3-radius-full);
        border-end-end-radius: var(--m3-radius-full);
      }
      .popup-tab ha-icon {
        --mdc-icon-size: 16px;
        flex-shrink: 0;
      }
      .popup-tab:hover {
        color: var(--m3-on-surface);
        background: var(--m3-state-hover);
      }
      .popup-tab:active {
        border-radius: 10px;
        transform: scale(0.96);
      }
      .popup-tab.active-tab {
        border-radius: var(--m3-radius-full);
        background: var(--m3-secondary-container);
        color: var(--m3-on-secondary-container);
        border-color: color-mix(in srgb, var(--m3-primary) 40%, transparent);
        font-weight: 700;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.14));
      }
      .popup-tab.active-tab ha-icon {
        color: var(--m3-on-secondary-container);
      }
      @media (max-width: 460px) {
        .popup-tabs {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }
        .popup-tab {
          padding: 7px 3px;
          font-size: 0.68rem;
        }
        .popup-tab ha-icon {
          --mdc-icon-size: 15px;
        }
      }

      .view-container {
        display: flex;
        flex-direction: column;
        gap: 10px;
        animation-duration: 0.22s;
        animation-fill-mode: both;
      }
      .slide-left { animation-name: slideLeft; }
      .slide-right { animation-name: slideRight; }
      @keyframes slideLeft {
        from { opacity: 0; transform: translateX(14px); }
        to { opacity: 1; transform: translateX(0); }
      }
      @keyframes slideRight {
        from { opacity: 0; transform: translateX(-14px); }
        to { opacity: 1; transform: translateX(0); }
      }

      /* MAP */
      .map-box {
        background: var(--m3-surface);
        border-radius: var(--m3-radius-lg);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
      }
      .map-box.locked { touch-action: auto; }
      .map-tools-left {
        position: absolute;
        left: 10px;
        top: 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        z-index: 2;
      }
      .map-controls {
        position: absolute;
        right: 10px;
        top: 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        z-index: 2;
      }
      .map-modes-group {
        display: flex;
        flex-direction: column;
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-full);
        padding: 3px;
        gap: 3px;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.16));
      }
      .map-mode-btn {
        background: transparent;
        border: none;
        border-radius: var(--m3-radius-full);
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: var(--m3-on-surface);
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .map-mode-btn:hover:not(.active) {
        background: var(--m3-state-hover);
      }
      .map-mode-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.92);
      }
      .map-mode-btn ha-icon { --mdc-icon-size: 18px; }
      .map-mode-btn.active {
        background: var(--m3-primary);
        color: var(--m3-on-primary);
      }
      .map-btn {
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-md);
        width: 38px;
        height: 38px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        color: var(--m3-on-surface);
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.16));
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .map-btn:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .map-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.92);
      }
      .map-btn ha-icon { --mdc-icon-size: 18px; }
      .map-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }

      .floor-switcher-pill {
        position: absolute;
        top: 10px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 3;
        display: flex;
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-full);
        padding: 3px;
        gap: 2px;
        box-shadow: var(--md-sys-elevation-level1, 0 2px 6px rgba(0, 0, 0, 0.16));
      }
      .floor-btn {
        display: inline-flex;
        align-items: center;
        border: none;
        background: transparent;
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 700;
        padding: 5px 11px;
        border-radius: var(--m3-radius-full);
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .floor-btn:hover:not(.active) {
        color: var(--m3-on-surface);
        background: var(--m3-state-hover);
      }
      .floor-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .floor-btn.active {
        background: var(--m3-primary);
        color: var(--m3-on-primary);
      }

      .map-transform {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        container-type: size;
      }
      #map-wrapper {
        position: relative;
        max-width: 100%;
        max-height: 100%;
      }
      #map-wrapper.sized {
        width: min(100cqw, calc(100cqh * var(--map-ar, 1)));
        height: min(100cqh, calc(100cqw / var(--map-ar, 1)));
      }
      #map-wrapper img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        pointer-events: none;
      }
      #map-wrapper.sized img {
        object-fit: fill;
      }
      .room-overlay {
        position: absolute;
        z-index: 1;
        border-radius: 4px;
        cursor: pointer;
      }
      .room-overlay.selected {
        background: color-mix(in srgb, var(--m3-primary) 35%, transparent);
        border: 1px solid var(--m3-primary);
      }
      .room-check {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: var(--m3-on-primary);
        --mdc-icon-size: 20px;
      }
      .target-pin {
        position: absolute;
        transform: translate(-50%, -100%);
        color: var(--m3-danger);
        z-index: 2;
      }
      .target-pin ha-icon { --mdc-icon-size: 28px; }
      .custom-zone {
        position: absolute;
        background: color-mix(in srgb, var(--m3-primary) 20%, transparent);
        border: 2px dashed var(--m3-primary);
        z-index: 1;
      }
      .zone-handle { position: absolute; touch-action: none; }
      .zone-handle.fill { inset: 0; cursor: move; }
      .zone-handle.corner {
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .zone-handle.corner.tl { top: -14px; left: -14px; cursor: nwse-resize; }
      .zone-handle.corner.tr { top: -14px; right: -14px; cursor: nesw-resize; }
      .zone-handle.corner.bl { bottom: -14px; left: -14px; cursor: nesw-resize; }
      .zone-handle.corner.br { bottom: -14px; right: -14px; cursor: nwse-resize; }
      .corner-dot {
        width: 12px;
        height: 12px;
        background: var(--m3-surface-low);
        border-radius: var(--m3-radius-full);
        border: 2.5px solid var(--m3-primary);
        box-shadow: var(--md-sys-elevation-level1, 0 1px 4px rgba(0, 0, 0, 0.22));
      }
      .zone-dim-badge {
        position: absolute;
        left: 50%;
        bottom: 6px;
        transform: translateX(-50%);
        background: color-mix(in srgb, var(--m3-surface-high) 92%, transparent);
        color: var(--m3-on-surface);
        border: 1px solid color-mix(in srgb, var(--m3-primary) 45%, transparent);
        border-radius: var(--m3-radius-full);
        padding: 2px 8px;
        font-size: 10.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        pointer-events: none;
        box-shadow: var(--md-sys-elevation-level1, 0 1px 3px rgba(0, 0, 0, 0.16));
      }

      .battery-badge,
      .drying-badge {
        position: absolute;
        bottom: 10px;
        display: flex;
        align-items: center;
        gap: 5px;
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        padding: 5px 11px;
        border-radius: var(--m3-radius-full);
        font-size: 12px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        z-index: 2;
        color: var(--m3-on-surface);
      }
      .battery-badge { left: 10px; }
      .drying-badge {
        right: 10px;
        color: var(--m3-info);
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast);
      }
      .drying-badge:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .selection-pill {
        position: absolute;
        bottom: 10px;
        left: 50%;
        transform: translateX(-50%);
        background: var(--m3-surface-high);
        border: 1px solid var(--m3-primary);
        border-radius: var(--m3-radius-full);
        padding: 5px 12px;
        z-index: 3;
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 700;
        color: var(--m3-on-surface);
      }
      .selection-pill button {
        background: none;
        border: none;
        padding: 4px;
        border-radius: var(--m3-radius-full);
        display: flex;
        cursor: pointer;
        color: var(--m3-on-surface-variant);
      }
      .selection-pill button:hover {
        background: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }

      /* MAP CONTROLS */
      .controls-bar-stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-items: stretch;
      }
      .clean-config-panel {
        container-type: inline-size;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 11px;
        border-radius: var(--m3-radius-lg);
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
      }
      .clean-config-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .clean-config-title {
        font-size: 11.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--m3-on-surface-variant);
      }
      .passes-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        min-height: 28px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .passes-chip:hover { background: var(--m3-surface-highest); }
      .passes-chip:active { border-radius: var(--m3-radius-sm); transform: scale(0.95); }
      .mode-segment-group {
        display: flex;
        gap: 3px;
        padding: 3px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
      }
      .mode-seg-btn {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 36px;
        padding: 6px 8px;
        border: none;
        border-radius: var(--m3-radius-sm);
        background: transparent;
        color: var(--m3-on-surface-variant);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .mode-seg-btn:first-child { border-radius: var(--m3-radius-full) var(--m3-radius-sm) var(--m3-radius-sm) var(--m3-radius-full); }
      .mode-seg-btn:last-child { border-radius: var(--m3-radius-sm) var(--m3-radius-full) var(--m3-radius-full) var(--m3-radius-sm); }
      .mode-seg-btn:only-child { border-radius: var(--m3-radius-full); }
      .mode-seg-btn:hover:not(.active) {
        background: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .mode-seg-btn:active { transform: scale(0.96); }
      .mode-seg-btn.active {
        background: var(--m3-primary);
        color: var(--m3-on-primary);
        border-radius: var(--m3-radius-full);
      }
      @container (max-width: 390px) {
        .mode-segment-group {
          border-radius: var(--m3-radius-lg);
        }
        .mode-seg-btn {
          flex: 1 1 0;
          flex-direction: column;
          gap: 2px;
          padding: 6px 4px;
          min-height: 44px;
          font-size: 11px;
          line-height: 1.15;
          border-radius: var(--m3-radius-sm);
        }
        .mode-seg-btn:first-child {
          border-radius: var(--m3-radius-md) var(--m3-radius-sm) var(--m3-radius-sm) var(--m3-radius-md);
        }
        .mode-seg-btn:last-child {
          border-radius: var(--m3-radius-sm) var(--m3-radius-md) var(--m3-radius-md) var(--m3-radius-sm);
        }
        .mode-seg-btn.active {
          border-radius: var(--m3-radius-md);
        }
      }
      .clean-params-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
        gap: 6px;
      }
      .clean-param-btn {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        padding: 8px 10px;
        min-height: 46px;
        border-radius: var(--m3-radius-md);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        cursor: pointer;
        text-align: left;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .clean-param-btn:hover {
        background: var(--m3-surface-highest);
        border-color: color-mix(in srgb, var(--m3-primary) 45%, transparent);
      }
      .clean-param-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.97);
      }
      .param-label {
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: var(--m3-on-surface-variant);
      }
      .param-value {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 12.5px;
        font-weight: 700;
        color: var(--m3-on-surface);
      }
      .param-value ha-icon { color: var(--m3-primary); }
      .clean-custom-note {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface-variant);
        font-size: 12px;
        font-weight: 500;
      }
      .passable-select-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        font-size: 12.5px;
      }
      .select-row-label {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 600;
        min-width: 0;
        color: var(--m3-on-surface);
      }
      .select-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
      }
      .passable-select {
        appearance: none;
        -webkit-appearance: none;
        min-height: 40px;
        padding: 7px 28px 7px 11px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
        max-width: 210px;
        text-overflow: ellipsis;
        transition: border-color var(--m3-effects-fast), outline-color var(--m3-effects-fast);
      }
      .passable-select:focus {
        border-color: var(--m3-primary);
        outline: 1px solid var(--m3-primary);
      }
      .select-chevron {
        position: absolute;
        right: 7px;
        pointer-events: none;
        color: var(--m3-on-surface-variant);
        --mdc-icon-size: 16px;
      }
      .control-pill-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex-wrap: wrap;
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        padding: 7px 10px;
        border-radius: var(--m3-radius-full);
      }
      .control-btn {
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-full);
        min-width: 42px;
        height: 42px;
        padding: 0 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        cursor: pointer;
        color: var(--m3-on-surface);
        font-family: inherit;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .control-btn:hover {
        background: var(--m3-surface-highest);
      }
      .control-btn:active {
        border-radius: var(--m3-radius-md);
        transform: scale(0.93);
      }
      .control-btn.dimmed { opacity: 0.45; }
      .control-btn ha-icon { --mdc-icon-size: 18px; }
      .mini-tag { font-size: 11px; font-weight: 700; }
      .main-play-btn {
        width: 48px;
        height: 48px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        color: var(--m3-on-primary);
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), filter var(--m3-effects-fast);
      }
      .main-play-btn:hover:not(:disabled) { filter: brightness(1.06); }
      .main-play-btn:active:not(:disabled) { border-radius: var(--m3-radius-lg); transform: scale(0.93); }
      .main-play-btn:disabled { opacity: 0.7; cursor: wait; }
      .main-play-btn.cleaning { background: var(--m3-warn); }
      .main-play-btn.selection { background: var(--m3-good); }
      .main-play-btn.labeled {
        width: auto;
        padding: 0 18px;
        gap: 6px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 700;
        white-space: nowrap;
      }

      /* SECTION CARDS (CONTROLS & DOCK, SCHEDULE, HEALTH) */
      .passable-section-card {
        background: var(--m3-surface);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        border-radius: var(--m3-radius-lg);
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .passable-section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .passable-section-title {
        font-size: 11.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--m3-on-surface-variant);
      }
      .dock-hero-row {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .dock-action-grid {
        flex: 1;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      .dock-action-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 38px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .dock-action-btn:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .dock-action-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .dock-action-btn ha-icon { --mdc-icon-size: 16px; }
      .dock-action-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }
      .dock-action-btn.warn {
        border-color: color-mix(in srgb, var(--m3-danger) 45%, transparent);
        background: var(--m3-error-container);
        color: var(--m3-on-error-container);
      }

      .chip-select-block { display: flex; flex-direction: column; gap: 5px; }
      .chip-select-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); }
      .chip-select-row { display: flex; flex-wrap: wrap; gap: 4px; }
      .opt-chip {
        position: relative;
        overflow: hidden;
        flex: 1;
        min-width: 65px;
        min-height: 36px;
        padding: 7px 10px;
        border-radius: 10px;
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .opt-chip:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .opt-chip:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .opt-chip.active {
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
        font-weight: 700;
      }

      .slider-control { display: flex; flex-direction: column; gap: 4px; }
      .slider-header { display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 600; color: var(--m3-on-surface); }
      .slider-val { color: var(--m3-primary); font-weight: 700; font-variant-numeric: tabular-nums; }
      .p-slider-wrap {
        position: relative;
        height: 36px;
        display: flex;
        align-items: center;
      }
      .p-slider-wrap:has(.p-range-input:focus-visible) {
        outline: var(--m3-focus-ring);
        outline-offset: 2px;
        border-radius: var(--m3-radius-sm);
      }
      .p-slider-track {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        height: 16px;
        background: transparent;
      }
      .p-slider-fill {
        height: 16px;
        background: var(--m3-primary);
        border-radius: 8px 2px 2px 8px;
        flex-shrink: 0;
        transition: width 0.06s linear;
      }
      .p-slider-handle {
        width: 4px;
        height: 28px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
        flex-shrink: 0;
        transition: width var(--m3-spatial-fast), height var(--m3-spatial-fast);
      }
      .p-slider-wrap:has(.p-range-input:active) .p-slider-handle,
      .p-slider-wrap:active .p-slider-handle {
        width: 2px;
        height: 32px;
      }
      .p-slider-rest {
        flex: 1;
        min-width: 0;
        height: 16px;
        border-radius: 2px 8px 8px 2px;
        background: var(--md-sys-color-secondary-container, var(--m3-secondary-container));
        position: relative;
      }
      .p-slider-rest::after {
        content: "";
        position: absolute;
        right: 6px;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
      }
      .p-range-input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
        z-index: 2;
      }

      .drawer-row, .diag-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        font-size: 12.5px;
        color: var(--m3-on-surface);
      }
      .diag-row {
        cursor: pointer;
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .diag-row:hover {
        background: var(--m3-surface-highest);
        border-color: var(--m3-primary);
      }
      .diag-list { display: flex; flex-direction: column; gap: 6px; }
      .row-text-stack { display: flex; flex-direction: column; gap: 2px; }
      .row-text-stack span { font-size: 11px; color: var(--m3-on-surface-variant); }
      .switch-pill {
        position: relative;
        width: 52px;
        height: 32px;
        padding: 0;
        border: 2px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        border-radius: var(--m3-radius-full);
        font-size: 0;
        line-height: 0;
        color: transparent;
        cursor: pointer;
        flex-shrink: 0;
        overflow: hidden;
        background: var(--m3-surface-highest);
        transition: background var(--m3-effects-fast), border-color var(--m3-effects-fast);
      }
      .switch-pill::after {
        content: "";
        position: absolute;
        left: 6px;
        top: 50%;
        width: 16px;
        height: 16px;
        border-radius: var(--m3-radius-full);
        background: var(--md-sys-color-outline, var(--m3-on-surface-variant));
        transform: translateY(-50%);
        transition: left var(--m3-spatial-fast), width var(--m3-spatial-fast), height var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .switch-pill:active::after {
        width: 28px;
        height: 28px;
        left: 2px;
      }
      .switch-pill.active {
        background: var(--m3-primary);
        border-color: var(--m3-primary);
      }
      .switch-pill.active::after {
        width: 24px;
        height: 24px;
        left: 22px;
        background: var(--m3-on-primary);
      }
      .switch-pill.active:active::after {
        width: 28px;
        height: 28px;
        left: 18px;
      }

      .schedule-routine-block {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 8px;
        border-top: 1px solid var(--m3-outline-variant);
      }
      .schedule-routine-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 13px;
        font-weight: 700;
        color: var(--m3-on-surface);
      }
      .days-row { display: flex; justify-content: space-between; gap: 4px; }
      .day-btn {
        width: 36px;
        height: 36px;
        border-radius: var(--m3-radius-full);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        background: var(--m3-surface-high);
        color: var(--m3-on-surface);
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .day-btn:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .day-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.92);
      }
      .day-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }
      .dnd-times-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .time-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--m3-on-surface-variant);
      }
      .time-field input {
        min-height: 40px;
        padding: 7px 10px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        box-sizing: border-box;
        transition: border-color var(--m3-effects-fast), outline-color var(--m3-effects-fast);
      }
      .time-field input:focus {
        border-color: var(--m3-primary);
        outline: 1px solid var(--m3-primary);
      }

      .kpi-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
      }
      .kpi-card {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 9px 10px;
        border-radius: var(--m3-radius-md);
        background: var(--m3-surface-high);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
      }
      .kpi-lbl { font-size: 10.5px; font-weight: 700; color: var(--m3-on-surface-variant); text-transform: uppercase; }
      .kpi-num { font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; color: var(--m3-on-surface); }

      .consumable-item { display: flex; flex-direction: column; gap: 5px; }
      .consumable-top { display: flex; justify-content: space-between; align-items: center; }
      .consumable-lbl { font-size: 13px; font-weight: 600; color: var(--m3-on-surface); }
      .consumable-right { display: flex; align-items: center; gap: 8px; }
      .consumable-hrs { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
      .progress-bg {
        display: flex;
        align-items: center;
        gap: 4px;
        width: 100%;
        height: 8px;
        background: transparent;
        overflow: visible;
      }
      .progress-fill {
        height: 100%;
        border-radius: var(--m3-radius-full);
        flex-shrink: 0;
        transition: width 0.4s ease;
      }
      .progress-rest {
        flex: 1;
        min-width: 6px;
        height: 100%;
        border-radius: var(--m3-radius-full);
        background: var(--md-sys-color-secondary-container, var(--m3-surface-highest));
        position: relative;
      }
      .progress-rest::after {
        content: "";
        position: absolute;
        right: 2px;
        top: 50%;
        transform: translateY(-50%);
        width: 4px;
        height: 4px;
        border-radius: var(--m3-radius-full);
        background: var(--m3-primary);
      }
      .reset-btn {
        position: relative;
        overflow: hidden;
        background: var(--m3-surface-highest);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 55%, transparent);
        border-radius: var(--m3-radius-full);
        padding: 4px 12px;
        min-height: 32px;
        font-family: inherit;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        color: var(--m3-on-surface);
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .reset-btn:hover {
        background: var(--m3-primary-container);
        color: var(--m3-on-primary-container);
      }
      .reset-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.95);
      }
      .tone-good { color: var(--m3-good); }
      .tone-danger { color: var(--m3-danger); }

      /* LOCAL POPUPS & MODAL SHELL */
      @keyframes ha-popup-backdrop-fade-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes ha-popup-backdrop-fade-out { from { opacity: 1; } to { opacity: 0; } }
      @keyframes ha-popup-dialog-in {
        from { opacity: 0; transform: translateY(20px) scale(0.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes ha-popup-dialog-out {
        from { opacity: 1; transform: translateY(0) scale(1); }
        to { opacity: 0; transform: translateY(12px) scale(0.97); }
      }
      @keyframes ha-popup-sheet-in {
        from { transform: translateY(100%); opacity: 0.5; }
        to { transform: translateY(0); opacity: 1; }
      }
      @keyframes ha-popup-sheet-out {
        from { transform: translateY(0); opacity: 1; }
        to { transform: translateY(100%); opacity: 0; }
      }

      .local-overlay {
        position: absolute;
        inset: 0;
        background-color: var(--mdc-dialog-scrim-color, var(--dialog-backdrop-background, rgba(0, 0, 0, 0.32)));
        backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        -webkit-backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        z-index: 6;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        animation: ha-popup-backdrop-fade-in var(--m3-effects-default) forwards;
      }
      .local-sheet {
        background-color: var(--ha-dialog-surface-background, var(--m3-surface-high));
        color: var(--m3-on-surface);
        width: 100%;
        padding: 18px;
        border-radius: var(--ha-dialog-border-radius, 28px) var(--ha-dialog-border-radius, 28px) 0 0;
        max-height: 80%;
        overflow-y: auto;
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        animation: ha-popup-sheet-in var(--m3-spatial-default) forwards;
      }
      .local-sheet-header {
        display: flex;
        justify-content: flex-start;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
      }
      .local-sheet-header h3 {
        margin: 0;
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-large-size, 1.15rem);
        font-weight: var(--md-sys-typescale-emphasized-title-large-weight, 600);
        color: var(--ha-dialog-header-title-color, var(--m3-on-surface));
      }
      .local-sheet-body { display: flex; flex-direction: column; gap: 6px; }
      .modal-opt-btn {
        width: 100%;
        padding: 12px 14px;
        border-radius: var(--m3-radius-md);
        border: 1px solid color-mix(in srgb, var(--m3-outline-variant) 50%, transparent);
        background: var(--m3-surface);
        color: var(--m3-on-surface);
        font-family: inherit;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        justify-content: space-between;
        align-items: center;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast);
      }
      .modal-opt-btn:hover:not(.active) {
        background: var(--m3-surface-highest);
      }
      .modal-opt-btn:active {
        border-radius: var(--m3-radius-sm);
        transform: scale(0.98);
      }
      .modal-opt-btn.active {
        background: var(--m3-primary);
        border-color: transparent;
        color: var(--m3-on-primary);
      }

      .popup-overlay.modal-shell {
        position: fixed;
        inset: 0;
        background-color: var(--mdc-dialog-scrim-color, var(--dialog-backdrop-background, rgba(0, 0, 0, 0.32)));
        backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        -webkit-backdrop-filter: var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, none));
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
        overscroll-behavior: contain;
        z-index: 9999;
        animation: ha-popup-backdrop-fade-in var(--m3-effects-default) forwards;
        will-change: opacity;
      }
      .popup-overlay.modal-shell.closing {
        animation: ha-popup-backdrop-fade-out var(--m3-effects-fast) forwards;
      }
      .popup-content.modal-shell-card {
        background-color: var(--ha-dialog-surface-background, var(--m3-surface-high));
        color: var(--m3-on-surface);
        border: none;
        border-radius: var(--ha-dialog-border-radius, var(--m3-radius-card));
        width: 100%;
        max-width: 540px;
        max-height: 90vh;
        padding: 16px 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        box-shadow: var(--md-sys-elevation-level3, 0 16px 40px rgba(0, 0, 0, 0.35));
        box-sizing: border-box;
        overscroll-behavior: contain;
        touch-action: pan-y;
        animation: ha-popup-dialog-in var(--m3-spatial-default) forwards;
        will-change: transform, opacity;
      }
      .popup-content.modal-shell-card.closing {
        animation: ha-popup-dialog-out var(--m3-effects-fast) forwards;
      }
      .drag-handle { display: none; }
      .popup-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--m3-outline-variant);
        flex-shrink: 0;
      }
      .popup-header-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .popup-title-stack h3 {
        margin: 0;
        font-family: var(--ha-font-family-heading, var(--font-family, inherit));
        font-size: var(--md-sys-typescale-title-large-size, 1.15rem);
        font-weight: var(--md-sys-typescale-emphasized-title-large-weight, 600);
        line-height: var(--md-sys-typescale-title-large-line-height, 1.3);
        color: var(--ha-dialog-header-title-color, var(--m3-on-surface));
      }
      .popup-header-sub { font-size: 12px; color: var(--m3-on-surface-variant); font-variant-numeric: tabular-nums; }
      .close-button {
        background: transparent;
        border: none;
        width: 40px;
        height: 40px;
        padding: 0;
        border-radius: var(--m3-radius-full);
        color: var(--m3-on-surface-variant);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: border-radius var(--m3-spatial-fast), transform var(--m3-spatial-fast), background var(--m3-effects-fast), color var(--m3-effects-fast);
      }
      .close-button:hover {
        background-color: var(--m3-state-hover);
        color: var(--m3-on-surface);
      }
      .close-button:active {
        background-color: var(--m3-state-press);
        border-radius: var(--m3-radius-md);
        transform: scale(0.92);
      }
      .close-button ha-icon { --mdc-icon-size: 20px; }
      .modal-scroll-area {
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        touch-action: pan-y;
        max-height: 66vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-right: 3px;
      }
      .thin-scroll::-webkit-scrollbar { width: 5px; }
      .thin-scroll::-webkit-scrollbar-thumb {
        background: color-mix(in srgb, var(--m3-on-surface-variant) 35%, transparent);
        border-radius: var(--m3-radius-full);
      }
      .spin-icon { animation: spin-slow 2s linear infinite; }
      @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

      @media (max-width: 768px) {
        .popup-overlay.modal-shell { align-items: flex-end; padding: 0; overscroll-behavior: contain; }
        .popup-content.modal-shell-card {
          width: 100%;
          max-width: 100%;
          border-radius: var(--ha-dialog-border-radius, 28px) var(--ha-dialog-border-radius, 28px) 0 0;
          padding-bottom: max(24px, env(safe-area-inset-bottom, 24px));
          animation: ha-popup-sheet-in var(--m3-spatial-default) forwards;
        }
        .popup-content.modal-shell-card.closing {
          animation: ha-popup-sheet-out var(--m3-effects-fast) forwards;
        }
        .drag-handle {
          display: block;
          width: 32px;
          height: 4px;
          background-color: var(--ha-bottom-sheet-handle-color, var(--m3-on-surface-variant));
          border-radius: var(--m3-radius-full);
          margin: -4px auto 12px auto;
          opacity: 0.4;
          flex-shrink: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }
}

class PassableVacuumCardEditor extends LitElement {
  static get properties() {
    return {
      hass: { attribute: false },
      _config: { state: true },
    };
  }

  setConfig(config) {
    this._config = config || {};
  }

  _updateField(key, value) {
    if (!this._config) return;
    const next = { ...this._config };
    if (value === "" || value === undefined || value === null) delete next[key];
    else next[key] = value;
    this._config = next;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this._config },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    if (!this.hass || !this._config) return html``;
    const c = this._config;
    const displayMode = c.display_mode === "summary" ? "summary" : "full";
    const showHeaderChecked =
      c.show_header !== undefined ? c.show_header !== false : displayMode === "full";

    return html`
      <div class="editor-container">
        <details class="section-card" open>
          <summary class="section-header">Display & Core Entities</summary>
          <div class="section-content">
            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Display Mode</label>
                <select
                  class="input-select"
                  .value=${displayMode}
                  @change=${(e) => this._updateField("display_mode", e.target.value)}
                >
                  <option value="full">Full Map View (Default)</option>
                  <option value="summary">Compact Summary + Popup</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Summary Tile Style</label>
                <select
                  class="input-select"
                  .value=${c.layout === "rings" ? "rings" : "hero"}
                  @change=${(e) => this._updateField("layout", e.target.value)}
                >
                  <option value="hero">Hero + Hairline</option>
                  <option value="rings">Dual Rings</option>
                </select>
              </div>
            </div>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Item Click Behavior</label>
                <select
                  class="input-select"
                  .value=${String(c.detail_mode || "expand").toLowerCase() === "popup" ? "popup" : "expand"}
                  @change=${(e) => this._updateField("detail_mode", e.target.value)}
                >
                  <option value="expand">Expand Inline (Best for Phones)</option>
                  <option value="popup">Open Popup (Best for Wall Dashboards)</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Alert Chips Layout</label>
                <select
                  class="input-select"
                  .value=${["auto", "strip", "compact", "badge"].includes(String(c.alert_layout || "auto").toLowerCase()) ? String(c.alert_layout || "auto").toLowerCase() : "auto"}
                  @change=${(e) => this._updateField("alert_layout", e.target.value)}
                >
                  <option value="auto">Auto (Follows Detail Mode)</option>
                  <option value="strip">Full-Width Alert Strip</option>
                  <option value="compact">Compact Priority Chip (+N)</option>
                  <option value="badge">Icon Corner Badge</option>
                </select>
              </div>
            </div>

            <ha-entity-picker
              .hass=${this.hass}
              .value=${c.entity || ""}
              .label=${"Vacuum Entity *"}
              .includeDomains=${["vacuum"]}
              @value-changed=${(e) => this._updateField("entity", e.detail?.value)}
              allow-custom-entity
            ></ha-entity-picker>

            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Item Click Behavior</label>
                <select
                  class="input-select"
                  .value=${String(c.detail_mode || "expand").toLowerCase() === "popup" ? "popup" : "expand"}
                  @change=${(e) => this._updateField("detail_mode", e.target.value)}
                >
                  <option value="expand">Expand Inline (Best for Phones)</option>
                  <option value="popup">Open Popup (Best for Wall Dashboards)</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Alert Chips Layout</label>
                <select
                  class="input-select"
                  .value=${["auto", "strip", "compact", "badge"].includes(String(c.alert_layout || "auto").toLowerCase()) ? String(c.alert_layout || "auto").toLowerCase() : "auto"}
                  @change=${(e) => this._updateField("alert_layout", e.target.value)}
                >
                  <option value="auto">Auto (Follows Detail Mode)</option>
                  <option value="strip">Full-Width Alert Strip</option>
                  <option value="compact">Compact Priority Chip (+N)</option>
                  <option value="badge">Icon Corner Badge</option>
                </select>
              </div>
            </div>

            <ha-entity-picker
              .hass=${this.hass}
              .value=${c.map_camera || ""}
              .label=${"Default Map Camera / Image (Auto-switches floors when set up)"}
              .includeDomains=${["camera", "image"]}
              @value-changed=${(e) => this._updateField("map_camera", e.detail?.value)}
              allow-custom-entity
            ></ha-entity-picker>

            <div class="toggle-row">
              <span>Show Card Header</span>
              <ha-switch
                .checked=${showHeaderChecked}
                @change=${(e) => this._updateField("show_header", e.target.checked)}
              ></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Summary Strip (Summary Mode)</span>
              <ha-switch
                .checked=${c.show_summary_strip !== false}
                @change=${(e) => this._updateField("show_summary_strip", e.target.checked)}
              ></ha-switch>
            </div>
            <div class="toggle-row">
              <span>Show Footer Strip (Summary Mode)</span>
              <ha-switch
                .checked=${c.show_footer_strip !== false}
                @change=${(e) => this._updateField("show_footer_strip", e.target.checked)}
              ></ha-switch>
            </div>
          </div>
        </details>

        <details class="section-card">
          <summary class="section-header">Schedule & Optional Overrides</summary>
          <div class="section-content">
            <div class="grid-2">
              <div class="field-col">
                <label class="field-label">Item Click Behavior</label>
                <select
                  class="input-select"
                  .value=${String(c.detail_mode || "expand").toLowerCase() === "popup" ? "popup" : "expand"}
                  @change=${(e) => this._updateField("detail_mode", e.target.value)}
                >
                  <option value="expand">Expand Inline (Best for Phones)</option>
                  <option value="popup">Open Popup (Best for Wall Dashboards)</option>
                </select>
              </div>
              <div class="field-col">
                <label class="field-label">Alert Chips Layout</label>
                <select
                  class="input-select"
                  .value=${["auto", "strip", "compact", "badge"].includes(String(c.alert_layout || "auto").toLowerCase()) ? String(c.alert_layout || "auto").toLowerCase() : "auto"}
                  @change=${(e) => this._updateField("alert_layout", e.target.value)}
                >
                  <option value="auto">Auto (Follows Detail Mode)</option>
                  <option value="strip">Full-Width Alert Strip</option>
                  <option value="compact">Compact Priority Chip (+N)</option>
                  <option value="badge">Icon Corner Badge</option>
                </select>
              </div>
            </div>

            <ha-entity-picker
              .hass=${this.hass}
              .value=${c.schedule_enable || ""}
              .label=${"Enable Schedule Entity (Optional)"}
              .includeDomains=${["input_boolean"]}
              @value-changed=${(e) => this._updateField("schedule_enable", e.detail?.value)}
              allow-custom-entity
            ></ha-entity-picker>
            <p class="help-text">
              Leave overrides blank to auto-discover Roborock Q Revo sensors, cleaning mode, dock controls, multi-floor maps, DND schedule, and consumable reset buttons.
            </p>
          </div>
        </details>
      </div>
    `;
  }

  static get styles() {
    return css`
      :host {
        font-family: var(--ha-font-family-body, var(--font-family, inherit));
        --m3-surface: var(--md-sys-color-surface-container, rgba(128, 128, 128, 0.08));
        --m3-surface-highest: var(--md-sys-color-surface-container-highest, rgba(128, 128, 128, 0.16));
        --m3-on-surface: var(--md-sys-color-on-surface, var(--primary-text-color));
        --m3-on-surface-variant: var(--md-sys-color-on-surface-variant, var(--secondary-text-color));
        --m3-outline-variant: var(--md-sys-color-outline-variant, var(--divider-color, rgba(128, 128, 128, 0.22)));
        --m3-primary: var(--md-sys-color-primary, var(--primary-color, #03a9f4));
        --m3-radius-lg: var(--md-sys-shape-corner-large, 16px);
        --m3-radius-sm: var(--md-sys-shape-corner-small, 8px);
        --m3-focus-ring: var(--wa-focus-ring, 3px solid var(--md-sys-color-secondary, var(--m3-primary)));
      }
      select:focus-visible, summary:focus-visible { outline: var(--m3-focus-ring); outline-offset: 2px; }
      .editor-container { display: flex; flex-direction: column; gap: 10px; padding: 8px 0; color: var(--m3-on-surface); }
      .section-card {
        border: 1px solid var(--m3-outline-variant);
        border-radius: var(--m3-radius-lg);
        background: var(--m3-surface);
        overflow: hidden;
      }
      .section-header { padding: 12px 14px; font-weight: 700; font-size: 13px; cursor: pointer; color: var(--m3-on-surface); }
      .section-content {
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        border-top: 1px solid var(--m3-outline-variant);
      }
      .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .field-col { display: flex; flex-direction: column; gap: 4px; }
      .field-label { font-size: 12px; font-weight: 600; color: var(--m3-on-surface-variant); }
      .input-select {
        min-height: 44px;
        padding: 8px 10px;
        border-radius: var(--md-sys-shape-corner-extra-small, 4px);
        border: 1px solid var(--md-sys-color-outline, var(--m3-outline-variant));
        background: transparent;
        color: var(--m3-on-surface);
        font-family: inherit;
        transition: border-color var(--m3-effects-fast), outline-color var(--m3-effects-fast);
      }
      .input-select:focus {
        border-color: var(--m3-primary);
        outline: 1px solid var(--m3-primary);
      }
      .toggle-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 500; color: var(--m3-on-surface); }
      .help-text { font-size: 12px; color: var(--m3-on-surface-variant); margin: 0; }
      ha-entity-picker { display: block; width: 100%; }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
      }
    `;
  }
}

if (!customElements.get("passable-vacuum-card-editor")) {
  customElements.define("passable-vacuum-card-editor", PassableVacuumCardEditor);
}
if (!customElements.get("vacuum-dashboard-card-editor")) {
  class LegacyVacuumCardEditor extends PassableVacuumCardEditor {}
  customElements.define("vacuum-dashboard-card-editor", LegacyVacuumCardEditor);
}

PassableVacuumCard.getConfigElement = () =>
  document.createElement("passable-vacuum-card-editor");

if (!customElements.get("passable-vacuum-card")) {
  customElements.define("passable-vacuum-card", PassableVacuumCard);
}
if (!customElements.get("vacuum-dashboard-card")) {
  class LegacyVacuumCard extends PassableVacuumCard {}
  customElements.define("vacuum-dashboard-card", LegacyVacuumCard);
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "passable-vacuum-card",
  name: "Passable Vacuum Card",
  preview: true,
  documentationURL: "https://github.com/GBear09/passable-vacuum-card",
  description:
    "Passable design-system robot vacuum card with interactive multi-floor map, compact summary mode, Q Revo dock controls, scheduling, and consumable diagnostics.",
});
