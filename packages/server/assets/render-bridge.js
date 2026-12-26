/**
 * Navigation and task bridge for sandboxed render iframes (opaque origin; postMessage '*').
 * Parent shell MUST verify event.source === iframe.contentWindow and validate payloads with
 * parseGavetaNavigateMessage / parseGavetaTaskToggleMessage from @gaveta/core before acting.
 */
(function () {
  'use strict';

  function isValidSectionId(value) {
    if (typeof value !== 'string') {
      return false;
    }
    if (
      value.length === 0 ||
      value.length > 120 ||
      value !== value.trim() ||
      value.indexOf('\0') !== -1
    ) {
      return false;
    }
    if (value.indexOf('#') !== -1 || value.indexOf('?') !== -1 || value.indexOf('/') !== -1) {
      return false;
    }
    if (/^javascript:/i.test(value) || /^data:/i.test(value)) {
      return false;
    }
    if (value.indexOf('..') !== -1) {
      return false;
    }
    return true;
  }

  function scrollToSection(sectionId) {
    if (!isValidSectionId(sectionId)) {
      return;
    }
    function run() {
      var el = document.getElementById(sectionId);
      if (el === null) {
        return;
      }
      el.scrollIntoView({ block: 'start', behavior: 'auto' });
      var top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.max(0, top - 8), behavior: 'auto' });
    }
    run();
    requestAnimationFrame(function () {
      requestAnimationFrame(run);
    });
  }

  var READING_SIZES = ['small', 'medium', 'large', 'largest'];
  var READING_WIDTHS = ['narrow', 'medium', 'wide'];
  var READING_FONTS = ['serif', 'sans'];

  /** Runs a change that reflows the note and keeps the block at the top of the window there. */
  function keepingPlace(change) {
    var content = document.querySelector('.gaveta-render__main, .gaveta-slides-deck');
    var blocks =
      content === null || window.scrollY === 0
        ? []
        : content.querySelectorAll('h1, h2, h3, h4, p, li, pre, tr');
    var block = null;
    var before = null;
    for (var i = 0; i < blocks.length; i++) {
      before = blocks[i].getBoundingClientRect();
      if (before.bottom > 0) {
        block = blocks[i];
        break;
      }
    }
    change();
    if (block === null) {
      return;
    }
    var after = block.getBoundingClientRect();
    var part = before.top < 0 ? before.top / before.height : 0;
    window.scrollBy(0, after.top - (part < 0 ? part * after.height : before.top));
  }

  /** Applies only when every value is on its fixed list; the attribute gets the listed string. */
  function applyReading(data) {
    var size = READING_SIZES.indexOf(data.size);
    var width = READING_WIDTHS.indexOf(data.width);
    var font = READING_FONTS.indexOf(data.font);
    if (size === -1 || width === -1 || font === -1) {
      return;
    }
    keepingPlace(function () {
      var root = document.documentElement;
      root.setAttribute('data-reading-size', READING_SIZES[size]);
      root.setAttribute('data-reading-width', READING_WIDTHS[width]);
      root.setAttribute('data-reading-font', READING_FONTS[font]);
    });
  }

  function findTaskItem(node) {
    if (node === null || typeof node.closest !== 'function') {
      return null;
    }
    var li = node.closest('li[data-g-task]');
    if (li === null) {
      return null;
    }
    var id = li.getAttribute('id');
    if (id === null || id.trim().length === 0) {
      return null;
    }
    return { li: li, taskId: id.trim() };
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (data === null || typeof data !== 'object') {
      return;
    }
    if (data.type === 'gaveta:theme') {
      var theme = data.theme;
      if (theme === 'light' || theme === 'dark') {
        document.documentElement.setAttribute('data-theme', theme);
      }
      return;
    }
    if (data.type === 'gaveta:reading') {
      applyReading(data);
      return;
    }
    if (data.type === 'gaveta:scroll-section') {
      var sectionId = data.sectionId;
      if (typeof sectionId === 'string') {
        scrollToSection(sectionId.trim());
      }
      return;
    }
    if (data.type !== 'gaveta:task-checked') {
      return;
    }
    var taskId = data.taskId;
    var checked = data.checked;
    if (typeof taskId !== 'string' || typeof checked !== 'boolean') {
      return;
    }
    var tasks = document.querySelectorAll('li[data-g-task]');
    for (var i = 0; i < tasks.length; i++) {
      var li = tasks[i];
      if (li.getAttribute('id') === taskId.trim()) {
        var box = li.querySelector('input[type="checkbox"]');
        if (box !== null) {
          box.checked = checked;
        }
        break;
      }
    }
  });

  // Captured before the slides script handles the key and leaves its presenting state.
  window.addEventListener(
    'keydown',
    function (event) {
      if (
        event.key === 'Escape' &&
        window.parent !== window &&
        !document.documentElement.classList.contains('gaveta-presenting')
      ) {
        window.parent.postMessage({ type: 'gaveta:escape' }, '*');
      }
    },
    true,
  );

  document.addEventListener(
    'change',
    function (event) {
      var target = event.target;
      if (
        target === null ||
        target.tagName !== 'INPUT' ||
        target.getAttribute('type') !== 'checkbox'
      ) {
        return;
      }
      var task = findTaskItem(target);
      if (task === null) {
        return;
      }
      if (window.parent !== window) {
        window.parent.postMessage(
          {
            type: 'gaveta:task-toggle',
            taskId: task.taskId,
            checked: target.checked,
          },
          '*',
        );
      }
    },
    true,
  );

  document.addEventListener(
    'click',
    function (event) {
      var target = event.target;
      if (target === null || typeof target.closest !== 'function') {
        return;
      }
      var anchor = target.closest('a[data-g-to], a[data-g-pending]');
      if (anchor === null) {
        return;
      }
      // The href names the note's file, for reading without the app. Inside the app the shell opens
      // it, because that file has no address of its own under /render.
      if (/^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(anchor.getAttribute('href') || '')) {
        return;
      }
      var ref = anchor.getAttribute('data-g-to') || anchor.getAttribute('data-g-pending');
      if (ref === null || ref.trim().length === 0) {
        return;
      }
      event.preventDefault();
      if (window.parent !== window) {
        window.parent.postMessage({ type: 'gaveta:navigate', ref: ref.trim() }, '*');
      }
    },
    true,
  );
})();
