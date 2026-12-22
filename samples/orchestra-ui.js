/* Desktop folder-picker controls for the full VSCO 2 CE library. */
(function (global) {
  const BUTTON_LABEL = "Use Full Orchestra Library (PC)";
  const RECONNECT_LABEL = "Reconnect Full Orchestra Library (PC)";
  const WEB_LABEL = "Use Website Orchestra Samples";

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("is-error", "is-ok", "is-busy");
    if (kind) el.classList.add(kind);
  }

  async function scanAndApply(handle, statusEl, button, webButton) {
    const Full = global.StudioVscoFull;
    const Orchestra = global.StudioOrchestra;
    setStatus(statusEl, "Scanning the full orchestra library…", "is-busy");
    const scan = await Full.scanDirectoryHandle(handle);
    if (!scan.ok) {
      setStatus(statusEl, scan.error, "is-error");
      if (button) button.textContent = BUTTON_LABEL;
      return scan;
    }
    await Orchestra.applyFullLibrary(scan);
    try { await Full.rememberHandle(handle); } catch (err) {}
    const count = scan.mapped.instrumentCount;
    setStatus(statusEl, "Full orchestra library loaded: " + count + " instruments", "is-ok");
    if (button) button.textContent = BUTTON_LABEL;
    if (webButton) webButton.hidden = false;
    return scan;
  }

  async function pickFolder(statusEl, button, webButton) {
    const Full = global.StudioVscoFull;
    try {
      const handle = await global.showDirectoryPicker({
        id: "vsco-2-ce-library",
        mode: "read",
        startIn: "music",
      });
      await scanAndApply(handle, statusEl, button, webButton);
    } catch (err) {
      if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) {
        setStatus(statusEl, "Folder choice cancelled. Website orchestra samples are still in use.", "");
        return;
      }
      setStatus(statusEl, "Could not open that folder. Website orchestra samples are still in use.", "is-error");
    }
  }

  async function reconnect(handle, statusEl, button, webButton) {
    const Full = global.StudioVscoFull;
    try {
      const permission = await Full.requestHandlePermission(handle);
      if (permission !== "granted") {
        setStatus(statusEl, "Permission is needed to read the full orchestra library. Tap Reconnect Full Orchestra Library (PC).", "is-error");
        if (button) button.textContent = RECONNECT_LABEL;
        return;
      }
      await scanAndApply(handle, statusEl, button, webButton);
    } catch (err) {
      setStatus(statusEl, "Could not reconnect the full orchestra library. Tap the button and choose the VSCO-2-CE folder again.", "is-error");
      if (button) button.textContent = BUTTON_LABEL;
    }
  }

  async function mount(options) {
    const opts = options || {};
    const panel = opts.panel || $("fullLibraryPanel");
    if (!panel) return null;
    const Full = global.StudioVscoFull;
    const Orchestra = global.StudioOrchestra;
    if (!Full || !Orchestra || !Full.canUseFolderPicker()) {
      panel.hidden = true;
      panel.setAttribute("aria-hidden", "true");
      return null;
    }

    panel.hidden = false;
    panel.removeAttribute("aria-hidden");
    panel.innerHTML = "";

    const heading = document.createElement("h3");
    heading.className = "full-library-title";
    heading.textContent = "Full orchestra library on this PC";

    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Choose the VSCO-2-CE folder on BigLenovo. The website keeps using the smaller orchestra samples until the full library is loaded.";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn wide full-library-btn";
    button.id = opts.buttonId || "btnFullOrchestraLibrary";
    button.textContent = BUTTON_LABEL;

    const webButton = document.createElement("button");
    webButton.type = "button";
    webButton.className = "btn wide full-library-web-btn";
    webButton.id = opts.webButtonId || "btnWebsiteOrchestra";
    webButton.textContent = WEB_LABEL;
    webButton.hidden = true;

    const statusEl = document.createElement("p");
    statusEl.className = "full-library-status";
    statusEl.id = opts.statusId || "fullLibraryStatus";
    statusEl.setAttribute("aria-live", "polite");
    statusEl.textContent = "Website orchestra samples are in use.";

    panel.appendChild(heading);
    panel.appendChild(hint);
    panel.appendChild(button);
    panel.appendChild(webButton);
    panel.appendChild(statusEl);

    let remembered = await Full.loadRememberedHandle();
    if (remembered) {
      const permission = await Full.queryHandlePermission(remembered);
      if (permission === "granted") {
        await scanAndApply(remembered, statusEl, button, webButton);
      } else {
        button.textContent = RECONNECT_LABEL;
        setStatus(statusEl, "Tap Reconnect Full Orchestra Library (PC) to use the folder chosen last time.", "");
      }
    }

    button.addEventListener("click", async () => {
      if (remembered && button.textContent === RECONNECT_LABEL) {
        await reconnect(remembered, statusEl, button, webButton);
        const permission = await Full.queryHandlePermission(remembered);
        if (permission === "granted") return;
      }
      remembered = null;
      await pickFolder(statusEl, button, webButton);
      remembered = await Full.loadRememberedHandle();
    });

    webButton.addEventListener("click", async () => {
      await Orchestra.useWebSubset();
      webButton.hidden = true;
      button.textContent = remembered ? RECONNECT_LABEL : BUTTON_LABEL;
      setStatus(statusEl, "Website orchestra samples are in use.", "");
    });

    return { panel, button, statusEl, webButton };
  }

  global.StudioOrchestraUi = {
    BUTTON_LABEL,
    RECONNECT_LABEL,
    WEB_LABEL,
    mount,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { mount(); });
  } else {
    mount();
  }
})(window);
