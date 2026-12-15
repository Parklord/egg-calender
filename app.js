(function () {
  'use strict';

  var Logic = window.EggCalendarLogic;
  var STATES = Logic.STATES;
  var STORAGE_KEY = 'egg_calendar_state_v2';
  var LEGACY_STORAGE_KEY = 'egg_calendar_state_v1';
  var SVG_NS = 'http://www.w3.org/2000/svg';

  var appState = loadState();
  var currentTodayKey = Logic.getTodayKey();
  var viewYear = new Date().getFullYear();
  var viewMonth = new Date().getMonth();
  var activeTab = 'calendar';
  var quickTapMode = false;
  var selectedDateKey = null;

  var els = {
    privacyPill: document.getElementById('privacy-pill'),
    brandIcon: document.querySelector('.brand-icon'),
    todayHero: document.getElementById('today-hero'),
    todayDateLabel: document.getElementById('today-date-label'),
    todayStatusTitle: document.getElementById('today-status-title'),
    todayStatusReason: document.getElementById('today-status-reason'),
    todayStatusIcon: document.getElementById('today-status-icon'),
    todayNotePreview: document.getElementById('today-note-preview'),
    tomorrowChip: document.getElementById('tomorrow-chip'),
    editTodayBtn: document.getElementById('edit-today-btn'),

    prevMonthBtn: document.getElementById('prev-month-btn'),
    nextMonthBtn: document.getElementById('next-month-btn'),
    todayJumpBtn: document.getElementById('today-jump-btn'),
    monthTitle: document.getElementById('month-title'),
    quickTapToggle: document.getElementById('quick-tap-toggle'),
    monthSummary: document.getElementById('month-summary'),
    calendarToast: document.getElementById('calendar-toast'),
    weekdayHeader: document.getElementById('weekday-header'),
    calendarGrid: document.getElementById('calendar-grid'),

    weeklyRulesList: document.getElementById('weekly-rules-list'),
    restoreDefaultsBtn: document.getElementById('restore-defaults-btn'),
    clearWeeklyBtn: document.getElementById('clear-weekly-btn'),

    weekStartSun: document.getElementById('week-start-sun'),
    weekStartMon: document.getElementById('week-start-mon'),
    exportBtn: document.getElementById('export-btn'),
    importFile: document.getElementById('import-file'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    backupFeedback: document.getElementById('backup-feedback'),

    navBtns: Array.prototype.slice.call(document.querySelectorAll('.nav-btn')),
    panels: {
      calendar: document.getElementById('panel-calendar'),
      rules: document.getElementById('panel-rules'),
      settings: document.getElementById('panel-settings')
    },

    sheetBackdrop: document.getElementById('day-sheet-backdrop'),
    sheetDateTitle: document.getElementById('sheet-date-title'),
    sheetSourceInfo: document.getElementById('sheet-source-info'),
    sheetLockBanner: document.getElementById('sheet-lock-banner'),
    closeSheetBtn: document.getElementById('close-sheet-btn'),
    choiceBtns: Array.prototype.slice.call(document.querySelectorAll('.choice-btn')),
    resetOverrideBtn: document.getElementById('reset-override-btn'),
    dayNoteInput: document.getElementById('day-note-input'),
    saveNoteBtn: document.getElementById('save-note-btn')
  };

  function loadState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        var validated = Logic.validateAndNormalizeImport(parsed);
        return validated.ok ? validated.state : Logic.createDefaultState();
      }

      var legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        var legacyParsed = JSON.parse(legacyRaw);
        var legacyValidated = Logic.validateAndNormalizeImport(legacyParsed);
        if (legacyValidated.ok) {
          var migrated = legacyValidated.state;
          for (var i = 0; i < Logic.STRICT_NO_EGG_WEEKDAYS.length; i += 1) {
            var wk = String(Logic.STRICT_NO_EGG_WEEKDAYS[i]);
            migrated.weeklyRules[wk] = STATES.BLOCKED;
            migrated.lockedRules[wk] = true;
          }
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          return migrated;
        }
      }
      return Logic.createDefaultState();
    } catch (_err) {
      return Logic.createDefaultState();
    }
  }

  function saveState(nextState) {
    appState = Logic.cloneState(nextState);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (_err) {
      var msg =
        window.location.protocol === 'content:'
          ? 'Opened inside a temporary app viewer (content://). Save to Downloads and open via file:// in Chrome so changes save.'
          : 'Could not persist to local storage on this device.';
      showBackupFeedback(msg, 'error');
      showCalendarToast(msg);
    }
  }

  function checkStorageAccess() {
    try {
      var probeKey = '__eggcal_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
    } catch (_err) {
      var msg =
        window.location.protocol === 'content:'
          ? 'Temporary preview mode (content://) cannot save edits. Save this file to Downloads and open it in Chrome.'
          : 'Local storage is blocked in this viewer; edits will not persist after closing.';
      showCalendarToast(msg);
      showBackupFeedback(msg, 'error');
    }
  }

  function statusLabel(status) {
    if (status === STATES.ALLOWED) {
      return 'Can have eggs';
    }
    if (status === STATES.BLOCKED) {
      return 'No eggs';
    }
    return 'Unset';
  }

  function formatDisplayDate(dateKey) {
    var d = Logic.parseDateKey(dateKey);
    if (!d) {
      return dateKey;
    }
    var weekday = Logic.WEEKDAY_NAMES_FULL[d.getDay()];
    var month = Logic.MONTH_NAMES[d.getMonth()].slice(0, 3);
    return weekday + ', ' + month + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  function createSvgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    var keys = Object.keys(attrs);
    for (var i = 0; i < keys.length; i += 1) {
      el.setAttribute(keys[i], attrs[keys[i]]);
    }
    return el;
  }

  function createStatusIcon(status, size) {
    var svg = createSvgEl('svg', {
      width: String(size),
      height: String(size),
      viewBox: '0 0 24 24',
      fill: 'none',
      'aria-hidden': 'true'
    });

    if (status === STATES.ALLOWED) {
      svg.appendChild(
        createSvgEl('path', {
          d: 'M12 3C8.5 3 6 8.2 6 13.2C6 17.5 8.6 20.5 12 20.5C15.4 20.5 18 17.5 18 13.2C18 8.2 15.5 3 12 3Z',
          fill: 'currentColor',
          'fill-opacity': '0.2',
          stroke: 'currentColor',
          'stroke-width': '2'
        })
      );
      svg.appendChild(
        createSvgEl('path', {
          d: 'M9.3 13.3L11.2 15.2L14.9 11.2',
          stroke: 'currentColor',
          'stroke-width': '2.1',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        })
      );
      return svg;
    }

    if (status === STATES.BLOCKED) {
      svg.appendChild(
        createSvgEl('circle', {
          cx: '12',
          cy: '12',
          r: '8.5',
          stroke: 'currentColor',
          'stroke-width': '2'
        })
      );
      svg.appendChild(
        createSvgEl('path', {
          d: 'M8.5 8.5L15.5 15.5',
          stroke: 'currentColor',
          'stroke-width': '2.1',
          'stroke-linecap': 'round'
        })
      );
      return svg;
    }

    svg.appendChild(
      createSvgEl('circle', {
        cx: '12',
        cy: '12',
        r: '7.5',
        stroke: 'currentColor',
        'stroke-width': '1.8',
        'stroke-dasharray': '3 3'
      })
    );
    return svg;
  }

  function renderBrandIcon() {
    els.brandIcon.textContent = '';
    var svg = createSvgEl('svg', {
      width: '22',
      height: '22',
      viewBox: '0 0 24 24',
      fill: 'none',
      'aria-hidden': 'true'
    });
    svg.appendChild(
      createSvgEl('path', {
        d: 'M12 3.2C8.7 3.2 6.5 8.3 6.5 13C6.5 17 8.9 19.8 12 19.8C15.1 19.8 17.5 17 17.5 13C17.5 8.3 15.3 3.2 12 3.2Z',
        fill: '#fffaf0'
      })
    );
    svg.appendChild(
      createSvgEl('circle', {
        cx: '12',
        cy: '14',
        r: '2.6',
        fill: '#f59e0b'
      })
    );
    els.brandIcon.appendChild(svg);
  }

  function describeSource(resolved) {
    if (resolved.source === 'locked') {
      return 'Strict ' + resolved.weekdayName + ' rule (locked)';
    }
    if (resolved.source === 'override') {
      return 'Custom override for this date';
    }
    if (resolved.source === 'weekly') {
      return 'From ' + resolved.weekdayName + ' weekly rule';
    }
    return 'Not set (tap to set or configure weekly rules)';
  }

  function renderTodayHero() {
    currentTodayKey = Logic.getTodayKey();
    var todayResolved = Logic.resolveDayStatus(appState, currentTodayKey);
    var tomorrowKey = Logic.addDaysToKey(currentTodayKey, 1);
    var tomorrowResolved = Logic.resolveDayStatus(appState, tomorrowKey);

    els.todayHero.classList.remove('status-allowed', 'status-blocked', 'status-unset');
    els.todayHero.classList.add('status-' + todayResolved.status);

    els.todayDateLabel.textContent = 'Today · ' + formatDisplayDate(currentTodayKey);
    if (todayResolved.status === STATES.ALLOWED) {
      els.todayStatusTitle.textContent = 'You can have eggs today';
    } else if (todayResolved.status === STATES.BLOCKED) {
      els.todayStatusTitle.textContent = 'No eggs today';
    } else {
      els.todayStatusTitle.textContent = 'Not set for today';
    }
    els.todayStatusReason.textContent = describeSource(todayResolved);

    els.todayStatusIcon.textContent = '';
    els.todayStatusIcon.appendChild(createStatusIcon(todayResolved.status, 28));

    if (todayResolved.note) {
      els.todayNotePreview.textContent = 'Note: ' + todayResolved.note;
      els.todayNotePreview.classList.remove('hidden');
    } else {
      els.todayNotePreview.textContent = '';
      els.todayNotePreview.classList.add('hidden');
    }

    els.tomorrowChip.textContent = 'Tomorrow: ' + statusLabel(tomorrowResolved.status);
  }

  function renderCalendar() {
    var gridData = Logic.buildMonthGrid(
      viewYear,
      viewMonth,
      appState.weekStartsOn,
      appState,
      currentTodayKey
    );

    els.monthTitle.textContent = gridData.monthName + ' ' + gridData.year;

    // Month summary strip
    els.monthSummary.textContent = '';
    var summaryItems = [
      { cls: 'allowed', text: gridData.counts.allowed + ' Egg days' },
      { cls: 'blocked', text: gridData.counts.blocked + ' No-egg days' },
      { cls: 'unset', text: gridData.counts.unset + ' Unset' }
    ];
    for (var s = 0; s < summaryItems.length; s += 1) {
      var pill = document.createElement('span');
      pill.className = 'summary-pill ' + summaryItems[s].cls;
      pill.textContent = summaryItems[s].text;
      els.monthSummary.appendChild(pill);
    }

    // Weekday headers
    els.weekdayHeader.textContent = '';
    var orderedWeekdays = Logic.getOrderedWeekdays(appState.weekStartsOn);
    for (var w = 0; w < orderedWeekdays.length; w += 1) {
      var wEl = document.createElement('div');
      wEl.className = 'weekday-cell';
      wEl.textContent = orderedWeekdays[w].shortName;
      els.weekdayHeader.appendChild(wEl);
    }

    // Day cells
    els.calendarGrid.textContent = '';
    for (var i = 0; i < gridData.cells.length; i += 1) {
      var cell = gridData.cells[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-cell status-' + cell.resolved.status;
      if (!cell.inCurrentMonth) {
        btn.classList.add('outside-month');
      }
      if (cell.isToday) {
        btn.classList.add('is-today');
      }
      btn.dataset.dateKey = cell.dateKey;
      btn.setAttribute(
        'aria-label',
        formatDisplayDate(cell.dateKey) + ': ' + statusLabel(cell.resolved.status)
      );

      if (cell.resolved.isLocked) {
        var lockEl = document.createElement('span');
        lockEl.className = 'lock-badge';
        lockEl.textContent = '🔒';
        lockEl.setAttribute('aria-hidden', 'true');
        btn.appendChild(lockEl);
      } else if (cell.resolved.hasOverride) {
        var oDot = document.createElement('span');
        oDot.className = 'override-dot';
        oDot.setAttribute('aria-hidden', 'true');
        btn.appendChild(oDot);
      }

      if (cell.resolved.note) {
        var nDot = document.createElement('span');
        nDot.className = 'note-dot';
        nDot.setAttribute('aria-hidden', 'true');
        btn.appendChild(nDot);
      }

      var numEl = document.createElement('span');
      numEl.className = 'day-num';
      numEl.textContent = String(cell.dayNumber);
      btn.appendChild(numEl);

      var iconWrap = document.createElement('span');
      iconWrap.className = 'day-state-icon';
      iconWrap.appendChild(createStatusIcon(cell.resolved.status, 16));
      btn.appendChild(iconWrap);

      els.calendarGrid.appendChild(btn);
    }
  }

  function renderWeeklyRules() {
    els.weeklyRulesList.textContent = '';
    var ordered = Logic.getOrderedWeekdays(appState.weekStartsOn);
    var options = [
      { value: STATES.ALLOWED, label: 'Eggs' },
      { value: STATES.BLOCKED, label: 'No Eggs' },
      { value: STATES.UNSET, label: 'Unset' }
    ];

    for (var i = 0; i < ordered.length; i += 1) {
      var day = ordered[i];
      var wk = String(day.index);
      var currentRule = appState.weeklyRules[wk] || STATES.UNSET;
      var isLocked = Boolean(appState.lockedRules && appState.lockedRules[wk]);

      var row = document.createElement('div');
      row.className = 'rule-row';

      var label = document.createElement('span');
      label.className = 'rule-day';
      label.textContent = day.fullName;
      row.appendChild(label);

      var controls = document.createElement('div');
      controls.className = 'rule-controls';

      var seg = document.createElement('div');
      seg.className = 'segmented';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', day.fullName + ' egg rule');

      for (var j = 0; j < options.length; j += 1) {
        var opt = options[j];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'seg-btn';
        b.textContent = opt.label;
        b.dataset.weekday = wk;
        b.dataset.rule = opt.value;
        b.disabled = isLocked;
        var isSelected = currentRule === opt.value;
        b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        if (isSelected) {
          b.classList.add('active-' + opt.value);
        }
        seg.appendChild(b);
      }

      var lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = 'lock-toggle-btn' + (isLocked ? ' is-locked' : '');
      lockBtn.dataset.weekday = wk;
      lockBtn.dataset.action = 'toggle-lock';
      lockBtn.disabled = !isLocked && currentRule === STATES.UNSET;
      lockBtn.setAttribute('aria-pressed', isLocked ? 'true' : 'false');
      lockBtn.setAttribute(
        'aria-label',
        isLocked ? 'Unlock ' + day.fullName + ' rule' : 'Lock ' + day.fullName + ' rule'
      );
      lockBtn.textContent = isLocked ? '🔒 Locked' : '🔓 Lock';

      controls.appendChild(seg);
      controls.appendChild(lockBtn);
      row.appendChild(controls);
      els.weeklyRulesList.appendChild(row);
    }
  }

  function renderSettings() {
    var isMon = appState.weekStartsOn === 1;
    els.weekStartSun.classList.toggle('active', !isMon);
    els.weekStartMon.classList.toggle('active', isMon);
    els.weekStartSun.setAttribute('aria-pressed', !isMon ? 'true' : 'false');
    els.weekStartMon.setAttribute('aria-pressed', isMon ? 'true' : 'false');
  }

  function renderDaySheet() {
    if (!selectedDateKey) {
      return;
    }
    var resolved = Logic.resolveDayStatus(appState, selectedDateKey);
    if (!resolved) {
      return;
    }

    els.sheetDateTitle.textContent = formatDisplayDate(selectedDateKey);
    els.sheetSourceInfo.textContent =
      statusLabel(resolved.status) + ' · ' + describeSource(resolved);
    els.sheetLockBanner.classList.toggle('hidden', !resolved.isLocked);

    for (var i = 0; i < els.choiceBtns.length; i += 1) {
      var btn = els.choiceBtns[i];
      var isSelected = btn.dataset.choice === resolved.status;
      btn.classList.toggle('selected', isSelected);
      btn.disabled = resolved.isLocked;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }

    if (!resolved.isLocked && resolved.hasOverride) {
      els.resetOverrideBtn.textContent =
        'Follow Weekly Rule (' + statusLabel(resolved.weeklyStatus) + ')';
      els.resetOverrideBtn.classList.remove('hidden');
    } else {
      els.resetOverrideBtn.classList.add('hidden');
    }

    els.dayNoteInput.value = resolved.note;
  }

  function renderAll() {
    renderTodayHero();
    renderCalendar();
    renderWeeklyRules();
    renderSettings();
    if (selectedDateKey) {
      renderDaySheet();
    }
  }

  function switchTab(tabName) {
    activeTab = tabName;
    var tabKeys = Object.keys(els.panels);
    for (var i = 0; i < tabKeys.length; i += 1) {
      var k = tabKeys[i];
      els.panels[k].classList.toggle('hidden', k !== tabName);
    }
    for (var j = 0; j < els.navBtns.length; j += 1) {
      var btn = els.navBtns[j];
      var isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
  }

  function openDaySheet(dateKey) {
    var parsed = Logic.parseDateKey(dateKey);
    if (!parsed) {
      return;
    }
    selectedDateKey = dateKey;
    renderDaySheet();
    els.sheetBackdrop.classList.remove('hidden');
    els.sheetBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeDaySheet() {
    selectedDateKey = null;
    els.sheetBackdrop.classList.add('hidden');
    els.sheetBackdrop.setAttribute('aria-hidden', 'true');
  }

  var toastTimer = null;

  function showCalendarToast(message) {
    els.calendarToast.textContent = message;
    els.calendarToast.className = 'feedback-msg error';
    els.calendarToast.classList.remove('hidden');
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(function () {
      els.calendarToast.classList.add('hidden');
    }, 3200);
  }

  function showBackupFeedback(message, type) {
    els.backupFeedback.textContent = message;
    els.backupFeedback.className = 'feedback-msg ' + (type || '');
    els.backupFeedback.classList.remove('hidden');
  }

  function bindEvents() {
    els.privacyPill.addEventListener('click', function () {
      switchTab('settings');
    });

    els.editTodayBtn.addEventListener('click', function () {
      openDaySheet(Logic.getTodayKey());
    });

    els.prevMonthBtn.addEventListener('click', function () {
      viewMonth -= 1;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear -= 1;
      }
      renderCalendar();
    });

    els.nextMonthBtn.addEventListener('click', function () {
      viewMonth += 1;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear += 1;
      }
      renderCalendar();
    });

    els.todayJumpBtn.addEventListener('click', function () {
      var now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      renderCalendar();
    });

    els.quickTapToggle.addEventListener('click', function () {
      quickTapMode = !quickTapMode;
      els.quickTapToggle.setAttribute('aria-pressed', quickTapMode ? 'true' : 'false');
      els.quickTapToggle.textContent = quickTapMode ? 'Quick Tap: On' : 'Quick Tap: Off';
    });

    els.calendarGrid.addEventListener('click', function (evt) {
      var cellBtn = evt.target.closest('.day-cell');
      if (!cellBtn) {
        return;
      }
      var dateKey = cellBtn.dataset.dateKey;
      if (!dateKey) {
        return;
      }

      var parsed = Logic.parseDateKey(dateKey);
      if (parsed && (parsed.getFullYear() !== viewYear || parsed.getMonth() !== viewMonth)) {
        viewYear = parsed.getFullYear();
        viewMonth = parsed.getMonth();
      }

      if (quickTapMode) {
        var resolved = Logic.resolveDayStatus(appState, dateKey);
        if (resolved && resolved.isLocked) {
          showCalendarToast(
            resolved.weekdayName + 's are locked to No Eggs. Unlock in Weekly Rules to edit.'
          );
          return;
        }
        var nextOverride = Logic.getNextQuickTapOverride(resolved);
        saveState(Logic.setDateOverride(appState, dateKey, nextOverride));
        renderAll();
      } else {
        openDaySheet(dateKey);
      }
    });

    els.weeklyRulesList.addEventListener('click', function (evt) {
      var lockBtn = evt.target.closest('.lock-toggle-btn');
      if (lockBtn) {
        var lockDay = Number(lockBtn.dataset.weekday);
        var currentlyLocked = Boolean(
          appState.lockedRules && appState.lockedRules[String(lockDay)]
        );
        saveState(Logic.setWeekdayLock(appState, lockDay, !currentlyLocked));
        renderAll();
        return;
      }

      var segBtn = evt.target.closest('.seg-btn');
      if (!segBtn || segBtn.disabled) {
        return;
      }
      var weekday = Number(segBtn.dataset.weekday);
      var rule = segBtn.dataset.rule;
      saveState(Logic.setWeeklyRule(appState, weekday, rule));
      renderAll();
    });

    els.restoreDefaultsBtn.addEventListener('click', function () {
      var next = Logic.cloneState(appState);
      for (var i = 0; i < Logic.STRICT_NO_EGG_WEEKDAYS.length; i += 1) {
        var wk = String(Logic.STRICT_NO_EGG_WEEKDAYS[i]);
        next.weeklyRules[wk] = STATES.BLOCKED;
        next.lockedRules[wk] = true;
      }
      saveState(next);
      renderAll();
    });

    els.clearWeeklyBtn.addEventListener('click', function () {
      var next = Logic.cloneState(appState);
      for (var i = 0; i < 7; i += 1) {
        var wk = String(i);
        if (!next.lockedRules[wk]) {
          next.weeklyRules[wk] = STATES.UNSET;
        }
      }
      saveState(next);
      renderAll();
    });

    els.weekStartSun.addEventListener('click', function () {
      var next = Logic.cloneState(appState);
      next.weekStartsOn = 0;
      saveState(next);
      renderAll();
    });

    els.weekStartMon.addEventListener('click', function () {
      var next = Logic.cloneState(appState);
      next.weekStartsOn = 1;
      saveState(next);
      renderAll();
    });

    els.exportBtn.addEventListener('click', function () {
      var payload = JSON.stringify(appState, null, 2);
      var blob = new Blob([payload], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'egg-calendar-backup-' + Logic.getTodayKey() + '.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showBackupFeedback('Backup exported to your Downloads folder.', 'success');
    });

    els.importFile.addEventListener('change', function (evt) {
      var file = evt.target.files && evt.target.files[0];
      if (!file) {
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          var validated = Logic.validateAndNormalizeImport(parsed);
          if (!validated.ok) {
            showBackupFeedback(validated.error, 'error');
            return;
          }
          saveState(validated.state);
          renderAll();
          showBackupFeedback('Backup restored successfully.', 'success');
        } catch (_err) {
          showBackupFeedback('Selected file is not valid JSON.', 'error');
        } finally {
          els.importFile.value = '';
        }
      };
      reader.readAsText(file);
    });

    els.clearAllBtn.addEventListener('click', function () {
      var confirmed = window.confirm(
        'Erase all weekly rules, date overrides, and notes stored on this device?'
      );
      if (!confirmed) {
        return;
      }
      saveState(Logic.createDefaultState());
      renderAll();
      showBackupFeedback('All local calendar data has been erased.', 'success');
    });

    for (var i = 0; i < els.navBtns.length; i += 1) {
      els.navBtns[i].addEventListener('click', function (evt) {
        var targetTab = evt.currentTarget.dataset.tab;
        if (targetTab) {
          switchTab(targetTab);
        }
      });
    }

    els.closeSheetBtn.addEventListener('click', closeDaySheet);

    els.sheetBackdrop.addEventListener('click', function (evt) {
      if (evt.target === els.sheetBackdrop) {
        closeDaySheet();
      }
    });

    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape' && selectedDateKey) {
        closeDaySheet();
      }
    });

    for (var j = 0; j < els.choiceBtns.length; j += 1) {
      els.choiceBtns[j].addEventListener('click', function (evt) {
        if (!selectedDateKey) {
          return;
        }
        var choice = evt.currentTarget.dataset.choice;
        saveState(Logic.setDateOverride(appState, selectedDateKey, choice));
        renderAll();
      });
    }

    els.resetOverrideBtn.addEventListener('click', function () {
      if (!selectedDateKey) {
        return;
      }
      saveState(Logic.setDateOverride(appState, selectedDateKey, null));
      renderAll();
    });

    els.saveNoteBtn.addEventListener('click', function () {
      if (!selectedDateKey) {
        return;
      }
      saveState(Logic.setDateNote(appState, selectedDateKey, els.dayNoteInput.value));
      renderAll();
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Logic.getTodayKey() !== currentTodayKey) {
        renderAll();
      }
    });
  }

  function registerOfflineWorker() {
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {
          // Safe fallback: app continues working normally without service worker.
        });
      });
    }
  }

  renderBrandIcon();
  bindEvents();
  renderAll();
  checkStorageAccess();
  registerOfflineWorker();
})();
