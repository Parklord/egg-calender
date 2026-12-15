(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EggCalendarLogic = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STATES = Object.freeze({
    ALLOWED: 'allowed',
    BLOCKED: 'blocked',
    UNSET: 'unset'
  });

  var STRICT_NO_EGG_WEEKDAYS = Object.freeze([1, 4, 5]); // Mon, Thu, Fri
  var VALID_STATES = new Set([STATES.ALLOWED, STATES.BLOCKED, STATES.UNSET]);
  var DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  var MAX_NOTE_LENGTH = 200;
  var WEEKDAY_NAMES_SHORT = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  var WEEKDAY_NAMES_FULL = Object.freeze([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ]);
  var MONTH_NAMES = Object.freeze([
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ]);

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function pad2(n) {
    return n < 10 ? '0' + String(n) : String(n);
  }

  function formatDateKey(year, monthIndex, day) {
    return String(year) + '-' + pad2(monthIndex + 1) + '-' + pad2(day);
  }

  function parseDateKey(dateKey) {
    if (typeof dateKey !== 'string' || !DATE_KEY_RE.test(dateKey)) {
      return null;
    }
    var parts = dateKey.split('-');
    var year = Number(parts[0]);
    var monthIndex = Number(parts[1]) - 1;
    var day = Number(parts[2]);
    if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
      return null;
    }
    var date = new Date(year, monthIndex, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== monthIndex ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function getTodayKey(now) {
    var d = now instanceof Date ? now : new Date();
    return formatDateKey(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function addDaysToKey(dateKey, deltaDays) {
    var parsed = parseDateKey(dateKey);
    if (!parsed) {
      return null;
    }
    var next = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() + deltaDays);
    return formatDateKey(next.getFullYear(), next.getMonth(), next.getDate());
  }

  function createEmptyState() {
    var weeklyRules = {};
    var lockedRules = {};
    for (var i = 0; i < 7; i += 1) {
      var k = String(i);
      weeklyRules[k] = STATES.UNSET;
      lockedRules[k] = false;
    }
    return {
      version: 1,
      weekStartsOn: 0,
      weeklyRules: weeklyRules,
      lockedRules: lockedRules,
      overrides: {},
      notes: {}
    };
  }

  function createDefaultState() {
    var state = createEmptyState();
    for (var i = 0; i < STRICT_NO_EGG_WEEKDAYS.length; i += 1) {
      var k = String(STRICT_NO_EGG_WEEKDAYS[i]);
      state.weeklyRules[k] = STATES.BLOCKED;
      state.lockedRules[k] = true;
    }
    return state;
  }

  function cloneState(state) {
    var base = createEmptyState();
    if (!state || typeof state !== 'object') {
      return createDefaultState();
    }
    base.weekStartsOn = state.weekStartsOn === 1 ? 1 : 0;
    for (var i = 0; i < 7; i += 1) {
      var k = String(i);
      if (state.weeklyRules && VALID_STATES.has(state.weeklyRules[k])) {
        base.weeklyRules[k] = state.weeklyRules[k];
      }
      if (
        state.lockedRules &&
        state.lockedRules[k] === true &&
        base.weeklyRules[k] !== STATES.UNSET
      ) {
        base.lockedRules[k] = true;
      }
    }
    if (state.overrides && typeof state.overrides === 'object') {
      var overrideKeys = Object.keys(state.overrides);
      for (var j = 0; j < overrideKeys.length; j += 1) {
        var dk = overrideKeys[j];
        if (parseDateKey(dk) && VALID_STATES.has(state.overrides[dk])) {
          base.overrides[dk] = state.overrides[dk];
        }
      }
    }
    if (state.notes && typeof state.notes === 'object') {
      var noteKeys = Object.keys(state.notes);
      for (var m = 0; m < noteKeys.length; m += 1) {
        var nk = noteKeys[m];
        if (parseDateKey(nk) && typeof state.notes[nk] === 'string') {
          var trimmed = state.notes[nk].trim().slice(0, MAX_NOTE_LENGTH);
          if (trimmed.length > 0) {
            base.notes[nk] = trimmed;
          }
        }
      }
    }
    return base;
  }

  function validateAndNormalizeImport(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: 'Backup file must contain a JSON object.' };
    }
    if (raw.version !== undefined && raw.version !== 1) {
      return { ok: false, error: 'Unsupported backup version.' };
    }
    var normalized = createEmptyState();
    if (raw.weekStartsOn !== undefined) {
      if (raw.weekStartsOn !== 0 && raw.weekStartsOn !== 1) {
        return { ok: false, error: 'Invalid weekStartsOn setting in backup.' };
      }
      normalized.weekStartsOn = raw.weekStartsOn;
    }
    if (raw.weeklyRules !== undefined) {
      if (!raw.weeklyRules || typeof raw.weeklyRules !== 'object' || Array.isArray(raw.weeklyRules)) {
        return { ok: false, error: 'Invalid weeklyRules format in backup.' };
      }
      for (var i = 0; i < 7; i += 1) {
        var wk = String(i);
        if (hasOwn(raw.weeklyRules, wk)) {
          if (!VALID_STATES.has(raw.weeklyRules[wk])) {
            return { ok: false, error: 'Invalid weekly rule state for weekday ' + wk + '.' };
          }
          normalized.weeklyRules[wk] = raw.weeklyRules[wk];
        }
      }
    }
    if (raw.lockedRules !== undefined) {
      if (!raw.lockedRules || typeof raw.lockedRules !== 'object' || Array.isArray(raw.lockedRules)) {
        return { ok: false, error: 'Invalid lockedRules format in backup.' };
      }
      for (var l = 0; l < 7; l += 1) {
        var lk = String(l);
        if (hasOwn(raw.lockedRules, lk)) {
          if (typeof raw.lockedRules[lk] !== 'boolean') {
            return { ok: false, error: 'Invalid lock flag for weekday ' + lk + '.' };
          }
          normalized.lockedRules[lk] =
            raw.lockedRules[lk] && normalized.weeklyRules[lk] !== STATES.UNSET;
        }
      }
    }
    if (raw.overrides !== undefined) {
      if (!raw.overrides || typeof raw.overrides !== 'object' || Array.isArray(raw.overrides)) {
        return { ok: false, error: 'Invalid overrides format in backup.' };
      }
      var oKeys = Object.keys(raw.overrides);
      for (var j = 0; j < oKeys.length; j += 1) {
        var dk = oKeys[j];
        if (!parseDateKey(dk)) {
          return { ok: false, error: 'Invalid override date key: ' + dk };
        }
        if (!VALID_STATES.has(raw.overrides[dk])) {
          return { ok: false, error: 'Invalid override state for ' + dk };
        }
        normalized.overrides[dk] = raw.overrides[dk];
      }
    }
    if (raw.notes !== undefined) {
      if (!raw.notes || typeof raw.notes !== 'object' || Array.isArray(raw.notes)) {
        return { ok: false, error: 'Invalid notes format in backup.' };
      }
      var nKeys = Object.keys(raw.notes);
      for (var m = 0; m < nKeys.length; m += 1) {
        var nk = nKeys[m];
        if (!parseDateKey(nk)) {
          return { ok: false, error: 'Invalid note date key: ' + nk };
        }
        if (typeof raw.notes[nk] !== 'string') {
          return { ok: false, error: 'Invalid note text for ' + nk };
        }
        var cleanNote = raw.notes[nk].trim().slice(0, MAX_NOTE_LENGTH);
        if (cleanNote.length > 0) {
          normalized.notes[nk] = cleanNote;
        }
      }
    }
    return { ok: true, state: normalized };
  }

  function resolveDayStatus(state, dateKey) {
    var parsed = parseDateKey(dateKey);
    if (!parsed) {
      return null;
    }
    var weekday = parsed.getDay();
    var wk = String(weekday);
    var weeklyStatus =
      state && state.weeklyRules && VALID_STATES.has(state.weeklyRules[wk])
        ? state.weeklyRules[wk]
        : STATES.UNSET;
    var isLocked = Boolean(
      state &&
        state.lockedRules &&
        state.lockedRules[wk] === true &&
        weeklyStatus !== STATES.UNSET
    );
    var hasOverride = Boolean(
      !isLocked &&
        state &&
        state.overrides &&
        hasOwn(state.overrides, dateKey) &&
        VALID_STATES.has(state.overrides[dateKey])
    );
    var overrideStatus = hasOverride ? state.overrides[dateKey] : null;
    var status = hasOverride ? overrideStatus : weeklyStatus;
    var source = isLocked
      ? 'locked'
      : hasOverride
        ? 'override'
        : weeklyStatus !== STATES.UNSET
          ? 'weekly'
          : 'default';
    var note =
      state && state.notes && hasOwn(state.notes, dateKey) && typeof state.notes[dateKey] === 'string'
        ? state.notes[dateKey]
        : '';

    return {
      dateKey: dateKey,
      weekday: weekday,
      weekdayName: WEEKDAY_NAMES_FULL[weekday],
      status: status,
      source: source,
      isLocked: isLocked,
      hasOverride: hasOverride,
      weeklyStatus: weeklyStatus,
      overrideStatus: overrideStatus,
      note: note
    };
  }

  function setWeeklyRule(state, weekday, status) {
    var next = cloneState(state);
    var wk = String(weekday);
    if (weekday >= 0 && weekday <= 6 && VALID_STATES.has(status)) {
      if (next.lockedRules[wk]) {
        return next;
      }
      next.weeklyRules[wk] = status;
    }
    return next;
  }

  function setWeekdayLock(state, weekday, isLocked) {
    var next = cloneState(state);
    var wk = String(weekday);
    if (weekday >= 0 && weekday <= 6) {
      next.lockedRules[wk] = Boolean(isLocked) && next.weeklyRules[wk] !== STATES.UNSET;
    }
    return next;
  }

  function setDateOverride(state, dateKey, statusOrNull) {
    var parsed = parseDateKey(dateKey);
    if (!parsed) {
      return cloneState(state);
    }
    var next = cloneState(state);
    var wk = String(parsed.getDay());
    if (next.lockedRules[wk]) {
      return next;
    }
    if (statusOrNull === null || statusOrNull === undefined) {
      delete next.overrides[dateKey];
    } else if (VALID_STATES.has(statusOrNull)) {
      next.overrides[dateKey] = statusOrNull;
    }
    return next;
  }

  function setDateNote(state, dateKey, noteText) {
    if (!parseDateKey(dateKey)) {
      return cloneState(state);
    }
    var next = cloneState(state);
    var clean = typeof noteText === 'string' ? noteText.trim().slice(0, MAX_NOTE_LENGTH) : '';
    if (clean.length > 0) {
      next.notes[dateKey] = clean;
    } else {
      delete next.notes[dateKey];
    }
    return next;
  }

  function getNextQuickTapOverride(resolved) {
    if (!resolved || resolved.isLocked) {
      return null;
    }
    var weekly = resolved.weeklyStatus;
    var current = resolved.status;

    if (weekly === STATES.UNSET) {
      if (current === STATES.UNSET) {
        return STATES.ALLOWED;
      }
      if (current === STATES.ALLOWED) {
        return STATES.BLOCKED;
      }
      return null;
    }

    if (!resolved.hasOverride) {
      return weekly === STATES.ALLOWED ? STATES.BLOCKED : STATES.ALLOWED;
    }

    if (current === STATES.ALLOWED) {
      return weekly === STATES.BLOCKED ? STATES.UNSET : STATES.BLOCKED;
    }
    if (current === STATES.BLOCKED) {
      return STATES.UNSET;
    }
    return null;
  }

  function buildMonthGrid(year, monthIndex, weekStartsOn, state, todayKey) {
    var startOffsetSetting = weekStartsOn === 1 ? 1 : 0;
    var firstDayOfMonth = new Date(year, monthIndex, 1);
    var daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    var firstWeekday = firstDayOfMonth.getDay();
    var leadingBlanks = (firstWeekday - startOffsetSetting + 7) % 7;
    var totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;

    var cells = [];
    var counts = {
      allowed: 0,
      blocked: 0,
      unset: 0,
      overrides: 0
    };

    for (var idx = 0; idx < totalCells; idx += 1) {
      var dayNum = idx - leadingBlanks + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        var overflowDate = new Date(year, monthIndex, dayNum);
        var overflowKey = formatDateKey(
          overflowDate.getFullYear(),
          overflowDate.getMonth(),
          overflowDate.getDate()
        );
        var overflowResolved = resolveDayStatus(state, overflowKey);
        cells.push({
          inCurrentMonth: false,
          dayNumber: overflowDate.getDate(),
          dateKey: overflowKey,
          isToday: overflowKey === todayKey,
          resolved: overflowResolved
        });
      } else {
        var dateKey = formatDateKey(year, monthIndex, dayNum);
        var resolved = resolveDayStatus(state, dateKey);
        if (resolved.status === STATES.ALLOWED) {
          counts.allowed += 1;
        } else if (resolved.status === STATES.BLOCKED) {
          counts.blocked += 1;
        } else {
          counts.unset += 1;
        }
        if (resolved.hasOverride) {
          counts.overrides += 1;
        }
        cells.push({
          inCurrentMonth: true,
          dayNumber: dayNum,
          dateKey: dateKey,
          isToday: dateKey === todayKey,
          resolved: resolved
        });
      }
    }

    return {
      year: year,
      monthIndex: monthIndex,
      monthName: MONTH_NAMES[monthIndex],
      cells: cells,
      counts: counts
    };
  }

  function getOrderedWeekdays(weekStartsOn) {
    var start = weekStartsOn === 1 ? 1 : 0;
    var order = [];
    for (var i = 0; i < 7; i += 1) {
      var idx = (start + i) % 7;
      order.push({
        index: idx,
        shortName: WEEKDAY_NAMES_SHORT[idx],
        fullName: WEEKDAY_NAMES_FULL[idx]
      });
    }
    return order;
  }

  return {
    STATES: STATES,
    STRICT_NO_EGG_WEEKDAYS: STRICT_NO_EGG_WEEKDAYS,
    MAX_NOTE_LENGTH: MAX_NOTE_LENGTH,
    WEEKDAY_NAMES_SHORT: WEEKDAY_NAMES_SHORT,
    WEEKDAY_NAMES_FULL: WEEKDAY_NAMES_FULL,
    MONTH_NAMES: MONTH_NAMES,
    formatDateKey: formatDateKey,
    parseDateKey: parseDateKey,
    getTodayKey: getTodayKey,
    addDaysToKey: addDaysToKey,
    createEmptyState: createEmptyState,
    createDefaultState: createDefaultState,
    cloneState: cloneState,
    validateAndNormalizeImport: validateAndNormalizeImport,
    resolveDayStatus: resolveDayStatus,
    setWeeklyRule: setWeeklyRule,
    setWeekdayLock: setWeekdayLock,
    setDateOverride: setDateOverride,
    setDateNote: setDateNote,
    getNextQuickTapOverride: getNextQuickTapOverride,
    buildMonthGrid: buildMonthGrid,
    getOrderedWeekdays: getOrderedWeekdays
  };
});
