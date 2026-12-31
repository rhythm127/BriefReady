const PRESETS = {
  clothing: "I need a modern website for my clothing business. Something simple, maybe 4-5 pages. Launch by Friday, actually next month is fine. I'll provide the logo, you handle everything else.",
  ecommerce: "Need an e-commerce website ASAP with login and payment gateway. Make it look amazing and clean. I'll send product photos later.",
  hinglish: "Bhai ek mast portfolio website bana do jaldi. 3-4 pages shayad, mobile pe sahi chalni chahiye. Budget baad mein discuss kar lenge, content tum hi dekh lena."
};

let currentItems = [];
let currentContradictions = [];
let customChecklistItems = [];
let dirtyOutputs = { brief: false, questions: false };
let activeStatusFilter = "ALL";
let activeCategoryFilter = "ALL";
let nextUid = 1;
let currentOriginalText = "";
let isSampleMode = false;
let editingItemIdx = null;

const collapsedBar = document.getElementById("collapsedBar");
const sampleModeBadge = document.getElementById("sampleModeBadge");
const quoteReadiness = document.getElementById("quoteReadiness");
const exportMdBtn = document.getElementById("exportMdBtn");
const editModal = document.getElementById("editModal");
const editModalMeta = document.getElementById("editModalMeta");
const editModalInput = document.getElementById("editModalInput");
const saveEditModalBtn = document.getElementById("saveEditModalBtn");
const cancelEditModalBtn = document.getElementById("cancelEditModalBtn");
const inputSection = document.getElementById("inputSection");
const msgInput = document.getElementById("clientMessage");
const charCount = document.getElementById("charCount");
const analyzeBtn = document.getElementById("analyzeBtn");
const backToResultsBtn = document.getElementById("backToResultsBtn");
const statusBanner = document.getElementById("statusBanner");
const workspace = document.getElementById("workspace");
const workspaceSplit = document.getElementById("workspaceSplit");
const noRequestBox = document.getElementById("noRequestBox");
const noRequestOriginal = document.getElementById("noRequestOriginal");
const noRequestEditBtn = document.getElementById("noRequestEditBtn");
const expandBriefBtn = document.getElementById("expandBriefBtn");
const briefModal = document.getElementById("briefModal");
const briefModalEditor = document.getElementById("briefModalEditor");
const modalCopyBriefBtn = document.getElementById("modalCopyBriefBtn");
const closeBriefModalBtn = document.getElementById("closeBriefModalBtn");
const editRequestBtn = document.getElementById("editRequestBtn");
const originalPanel = document.getElementById("originalPanel");
const contradictionsBox = document.getElementById("contradictionsBox");
const contradictionsList = document.getElementById("contradictionsList");
const statusFilterBar = document.getElementById("statusFilterBar");
const verifiedSummary = document.getElementById("verifiedSummary");
const categorySelect = document.getElementById("categorySelect");
const findingsCount = document.getElementById("findingsCount");
const findingsGrid = document.getElementById("findingsGrid");
const briefOutput = document.getElementById("briefOutput");
const questionsOutput = document.getElementById("questionsOutput");
const checklistCount = document.getElementById("checklistCount");
const checklistContainer = document.getElementById("checklistContainer");
const newCheckInput = document.getElementById("newCheckInput");
const addCheckBtn = document.getElementById("addCheckBtn");
const copyChecklistBtn = document.getElementById("copyChecklistBtn");

const syncButtons = {
  brief: document.getElementById("syncBriefBtn"),
  questions: document.getElementById("syncQuestionsBtn"),
};

const outputElements = {
  brief: briefOutput,
  questions: questionsOutput,
};

document.addEventListener(
  "pointermove",
  (e) => {
    const target = e.target.closest(".surface, .bento-front");
    if (!target) return;
    const rect = target.getBoundingClientRect();
    target.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    target.style.setProperty("--my", `${e.clientY - rect.top}px`);
  },
  { passive: true }
);

function highlightOriginalQuote(quote) {
  if (!originalPanel) return;
  originalPanel.replaceChildren();
  const q = String(quote || "").trim();
  if (!q || !currentOriginalText) {
    originalPanel.textContent = currentOriginalText;
    if (collapsedBar) collapsedBar.classList.remove("is-tracing");
    return;
  }

  let idx = currentOriginalText.indexOf(q);
  if (idx === -1) {
    idx = currentOriginalText.toLowerCase().indexOf(q.toLowerCase());
  }
  if (idx === -1) {
    originalPanel.textContent = currentOriginalText;
    if (collapsedBar) collapsedBar.classList.remove("is-tracing");
    return;
  }

  if (idx > 0) {
    originalPanel.appendChild(document.createTextNode(currentOriginalText.slice(0, idx)));
  }
  const mark = document.createElement("mark");
  mark.className = "quote-hit";
  mark.textContent = currentOriginalText.slice(idx, idx + q.length);
  originalPanel.appendChild(mark);
  if (idx + q.length < currentOriginalText.length) {
    originalPanel.appendChild(document.createTextNode(currentOriginalText.slice(idx + q.length)));
  }
  if (collapsedBar) collapsedBar.classList.add("is-tracing");
  mark.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function updateCharCount() {
  charCount.textContent = `${msgInput.value.length.toLocaleString()} / 6,000 characters`;
}
msgInput.addEventListener("input", updateCharCount);

function showBanner(text, isInfo = false, allowSampleFallback = false) {
  statusBanner.replaceChildren();
  statusBanner.classList.toggle("info", isInfo);

  const row = document.createElement("div");
  row.className = "banner-row";

  const msgSpan = document.createElement("span");
  msgSpan.textContent = text;
  row.appendChild(msgSpan);

  if (allowSampleFallback) {
    const sampleBtn = document.createElement("button");
    sampleBtn.type = "button";
    sampleBtn.className = "btn-outline btn-sm";
    sampleBtn.textContent = "Load Offline Demo (Sample Data)";
    sampleBtn.addEventListener("click", () => loadOfflineSample());
    row.appendChild(sampleBtn);
  }

  statusBanner.appendChild(row);
  statusBanner.classList.remove("hidden");
}

function hideBanner() {
  statusBanner.classList.add("hidden");
}

function formatCategory(category) {
  return String(category || "").replaceAll("_", " ");
}

function formatPriorityLabel(priority) {
  if (priority === "Before quoting") return "Ask before pricing";
  if (priority === "Before starting") return "Ask before starting";
  if (priority === "Clarify later") return "Ask later";
  return priority || "";
}

function titleCase(text) {
  return String(text || "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function sentenceCase(text) {
  const s = String(text || "").trim();
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function stripTrailingPeriod(text) {
  return String(text || "").trim().replace(/\.+$/, "");
}

function setDirty(key, isDirty) {
  dirtyOutputs[key] = isDirty;
  const btn = syncButtons[key];
  if (btn) btn.classList.toggle("hidden", !isDirty);
}

function resetAllDirty() {
  Object.keys(dirtyOutputs).forEach((key) => setDirty(key, false));
}

Object.entries(outputElements).forEach(([key, el]) => {
  el.addEventListener("input", () => setDirty(key, true));
});

document.querySelectorAll("[data-sync]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.sync;
    setDirty(key, false);
    rebuildTextOutputs(key);
  });
});

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    msgInput.value = PRESETS[btn.dataset.preset] || "";
    updateCharCount();
    hideBanner();
  });
});

categorySelect.addEventListener("change", () => {
  activeCategoryFilter = categorySelect.value;
  renderFindingsGrid();
});

async function copyTextWithFeedback(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = old; }, 1200);
  } catch {
    const tmp = document.createElement("textarea");
    tmp.value = text;
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand("copy");
    document.body.removeChild(tmp);
  }
}

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.copy);
    if (target) copyTextWithFeedback(target.value, btn);
  });
});

copyChecklistBtn.addEventListener("click", () => {
  copyTextWithFeedback(buildChecklistCopyText(), copyChecklistBtn);
});

function openBriefModal() {
  briefModalEditor.value = briefOutput.value;
  briefModal.classList.remove("hidden");
  briefModalEditor.focus();
  briefModalEditor.scrollTop = 0;
}

function closeBriefModal() {
  briefModal.classList.add("hidden");
}

expandBriefBtn.addEventListener("click", openBriefModal);
closeBriefModalBtn.addEventListener("click", closeBriefModal);
briefModal.addEventListener("click", (e) => {
  if (e.target === briefModal) closeBriefModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!editModal.classList.contains("hidden")) {
      closeEditModal();
    } else if (!briefModal.classList.contains("hidden")) {
      closeBriefModal();
    }
  }
});
briefModalEditor.addEventListener("input", () => {
  briefOutput.value = briefModalEditor.value;
  setDirty("brief", true);
});
modalCopyBriefBtn.addEventListener("click", () => {
  copyTextWithFeedback(briefModalEditor.value, modalCopyBriefBtn);
});

function openEditModal(idx) {
  const item = currentItems[idx];
  if (!item) return;
  editingItemIdx = idx;
  editModalMeta.textContent = `${item.status} · ${titleCase(formatCategory(item.category))}`;
  editModalInput.value = item.interpreted_requirement || "";
  editModal.classList.remove("hidden");
  editModalInput.focus();
  editModalInput.select();
}

function closeEditModal() {
  editingItemIdx = null;
  editModal.classList.add("hidden");
}

function saveEditModal() {
  if (editingItemIdx === null || !currentItems[editingItemIdx]) return;
  const updated = editModalInput.value.trim();
  if (!updated) return;
  currentItems[editingItemIdx].interpreted_requirement = updated;
  currentItems[editingItemIdx].reading_edited = true;
  closeEditModal();
  renderAll();
}

cancelEditModalBtn.addEventListener("click", closeEditModal);
saveEditModalBtn.addEventListener("click", saveEditModal);
editModal.addEventListener("click", (e) => {
  if (e.target === editModal) closeEditModal();
});
editModalInput.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    saveEditModal();
  }
});

exportMdBtn.addEventListener("click", () => {
  const sections = [
    "# BriefReady — Project Scope Pack",
    "",
    "## Original Client Message",
    `> ${currentOriginalText.replace(/\n/g, "\n> ")}`,
    "",
    "## Project Brief",
    briefOutput.value.trim(),
    "",
    "## Deliverables Checklist",
    buildChecklistCopyText().trim(),
    "",
    "## Client Follow-Up",
    questionsOutput.value.trim(),
    "",
  ];
  const blob = new Blob([sections.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "BriefReady-Scope-Pack.md";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

noRequestEditBtn.addEventListener("click", () => {
  workspace.classList.add("hidden");
  inputSection.classList.remove("hidden");
  backToResultsBtn.classList.add("hidden");
  msgInput.focus();
});

editRequestBtn.addEventListener("click", () => {
  workspace.classList.add("hidden");
  inputSection.classList.remove("hidden");
  msgInput.value = "";
  updateCharCount();
  hideBanner();
  backToResultsBtn.classList.toggle("hidden", currentItems.length === 0);
  msgInput.focus();
});

backToResultsBtn.addEventListener("click", () => {
  inputSection.classList.add("hidden");
  workspace.classList.remove("hidden");
});

function addCustomChecklistItem() {
  const text = newCheckInput.value.trim();
  if (!text) return;
  customChecklistItems.push({
    uid: `custom-${nextUid++}`,
    text,
    checked: false,
  });
  newCheckInput.value = "";
  renderChecklist();
}

addCheckBtn.addEventListener("click", addCustomChecklistItem);
newCheckInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addCustomChecklistItem();
  }
});

function applyAnalysisResponse(data, fallbackText, fromSample) {
  isSampleMode = fromSample;
  sampleModeBadge.classList.toggle("hidden", !fromSample);

  currentItems = ((data && data.items) || []).map((item) => ({
    ...item,
    uid: `item-${nextUid++}`,
    included_in_brief: item.status === "Confirmed" && item.evidence_check === "Verified",
    in_checklist: true,
    reading_edited: false,
    checked: false,
    flipped: false,
  }));
  currentContradictions = (data && data.contradictions) || [];
  customChecklistItems = [];

  const orig = (data && data.original_message) || fallbackText;
  currentOriginalText = orig;
  highlightOriginalQuote("");
  originalPanel.classList.remove("is-expanded");

  activeStatusFilter = "ALL";
  activeCategoryFilter = "ALL";
  resetAllDirty();
  hideBanner();

  inputSection.classList.add("hidden");
  workspace.classList.remove("hidden");

  const noRequest = currentItems.length === 0 && currentContradictions.length === 0;
  if (noRequest) {
    noRequestOriginal.textContent = orig;
    noRequestBox.classList.remove("hidden");
    workspaceSplit.classList.add("hidden");
  } else {
    noRequestBox.classList.add("hidden");
    workspaceSplit.classList.remove("hidden");
    renderAll();
    window.requestAnimationFrame(() => {
      briefOutput.scrollTop = 0;
      questionsOutput.scrollTop = 0;
    });
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadOfflineSample() {
  hideBanner();
  try {
    const res = await fetch("/api/sample", { method: "GET" });
    if (!res.ok) throw new Error(`Sample request failed with status ${res.status}.`);
    const data = await res.json();
    const sampleText = (data && data.original_message) || "";
    msgInput.value = sampleText;
    updateCharCount();
    applyAnalysisResponse(data, sampleText, true);
  } catch (err) {
    showBanner(`Error: ${err.message}`);
  }
}

async function runAnalysis(text) {
  hideBanner();
  analyzeBtn.disabled = true;
  inputSection.classList.add("is-loading");
  let elapsed = 0;
  analyzeBtn.textContent = "Analyzing... 0s";
  const timerId = window.setInterval(() => {
    elapsed += 1;
    analyzeBtn.textContent = `Analyzing... ${elapsed}s`;
    if (elapsed === 15) {
      showBanner("Still waiting on Gemini API (switching fallback if overloaded)...", true);
    }
  }, 1000);

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const detail = data && data.detail
        ? (typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail))
        : `Request failed with status ${res.status}.`;
      throw new Error(detail);
    }

    applyAnalysisResponse(data, text, false);
  } catch (err) {
    showBanner(`Error: ${err.message}`, false, true);
  } finally {
    window.clearInterval(timerId);
    inputSection.classList.remove("is-loading");
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analyze Request";
  }
}

analyzeBtn.addEventListener("click", () => {
  const text = msgInput.value.trim();
  if (text.length < 10) {
    showBanner("Please paste at least 10 characters of a client request.");
    return;
  }
  if (text.length > 6000) {
    showBanner("Client message exceeds the 6,000-character limit.");
    return;
  }
  runAnalysis(text);
});

function getCardSortRank(item) {
  if (item.evidence_check === "Check source") return 0;
  if (item.status === "Confirmed") return 1;
  if (item.status === "Unclear") return 2;
  return 3;
}

function getFilteredIndexedItems() {
  return currentItems
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => getCardSortRank(a.item) - getCardSortRank(b.item) || a.idx - b.idx)
    .filter(({ item }) => {
      if (activeStatusFilter === "Flagged" && item.evidence_check !== "Check source") return false;
      if (activeStatusFilter !== "ALL" && activeStatusFilter !== "Flagged" && item.status !== activeStatusFilter) {
        return false;
      }
      if (activeCategoryFilter !== "ALL" && item.category !== activeCategoryFilter) return false;
      return true;
    });
}

function renderAll() {
  renderContradictions();
  renderControls();
  renderFindingsGrid();
  renderChecklist();
  rebuildTextOutputs();
}

function renderContradictions() {
  contradictionsList.replaceChildren();
  if (!currentContradictions.length) {
    contradictionsBox.classList.add("hidden");
    return;
  }

  currentContradictions.forEach((c) => {
    const isFlagged = c.evidence_check === "Check source";
    const card = document.createElement("div");
    card.className = `contradiction-card${isFlagged ? " flagged" : ""}`;

    const head = document.createElement("div");
    head.className = "contradiction-head";

    const topic = document.createElement("span");
    topic.className = "contradiction-topic";
    topic.textContent = c.topic || "Contradiction";
    head.appendChild(topic);

    const badge = document.createElement("span");
    badge.className = isFlagged ? "flag-label" : "verified-label";
    badge.textContent = isFlagged ? "Check source" : "Verified";
    head.appendChild(badge);
    card.appendChild(head);

    const ev = document.createElement("div");
    ev.className = "contradiction-evidence";
    ev.textContent = `"${c.evidence_a || ""}" vs "${c.evidence_b || ""}"`;
    card.appendChild(ev);

    if (c.explanation) {
      const exp = document.createElement("div");
      exp.className = "contradiction-explanation";
      exp.textContent = c.explanation;
      card.appendChild(exp);
    }

    contradictionsList.appendChild(card);
  });

  contradictionsBox.classList.remove("hidden");
}

function renderControls() {
  statusFilterBar.replaceChildren();

  const counts = { Confirmed: 0, Unclear: 0, Missing: 0, Flagged: 0, verified: 0, checked: 0 };
  currentItems.forEach((it) => {
    counts[it.status] = (counts[it.status] || 0) + 1;
    if (it.status !== "Missing") {
      counts.checked += 1;
      if (it.evidence_check === "Verified") counts.verified += 1;
    }
    if (it.evidence_check === "Check source") counts.Flagged += 1;
  });

  const tabDefs = [
    { key: "ALL", label: "All", count: currentItems.length, dot: null },
    { key: "Confirmed", label: "Confirmed", count: counts.Confirmed, dot: "dot-confirmed" },
    { key: "Unclear", label: "Unclear", count: counts.Unclear, dot: "dot-unclear" },
    { key: "Missing", label: "Missing", count: counts.Missing, dot: "dot-missing" },
  ];
  if (counts.Flagged > 0) {
    tabDefs.push({ key: "Flagged", label: "Check source", count: counts.Flagged, dot: "dot-flag" });
  }

  tabDefs.forEach(({ key, label, count, dot }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `status-tab${activeStatusFilter === key ? " active" : ""}`;

    if (dot) {
      const d = document.createElement("span");
      d.className = `stat-dot ${dot}`;
      btn.appendChild(d);
    }
    btn.appendChild(document.createTextNode(label));

    const num = document.createElement("span");
    num.className = "tab-count";
    num.textContent = String(count);
    btn.appendChild(num);

    btn.addEventListener("click", () => {
      activeStatusFilter = key;
      renderControls();
      renderFindingsGrid();
    });
    statusFilterBar.appendChild(btn);
  });

  if (counts.checked > 0) {
    verifiedSummary.textContent = `${counts.verified}/${counts.checked} Quotes verified`;
    verifiedSummary.classList.remove("hidden");
  } else {
    verifiedSummary.classList.add("hidden");
  }

  const beforeQuoting = currentItems.filter(
    (i) => i.status !== "Confirmed" && i.priority === "Before quoting"
  ).length;
  const quoteBlockers = beforeQuoting > 0 ? beforeQuoting : currentContradictions.length;
  if (currentItems.length === 0) {
    quoteReadiness.classList.add("hidden");
  } else if (quoteBlockers > 0) {
    quoteReadiness.className = "readiness-pill is-blocked";
    quoteReadiness.textContent = `${quoteBlockers} Needed Before Pricing`;
  } else {
    quoteReadiness.className = "readiness-pill is-ready";
    quoteReadiness.textContent = "Ready to Price";
  }

  const presentCats = Array.from(new Set(currentItems.map((i) => i.category)));
  if (activeCategoryFilter !== "ALL" && !presentCats.includes(activeCategoryFilter)) {
    activeCategoryFilter = "ALL";
  }

  categorySelect.replaceChildren();
  const allOpt = document.createElement("option");
  allOpt.value = "ALL";
  allOpt.textContent = "Category: All";
  categorySelect.appendChild(allOpt);

  presentCats.forEach((cat) => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = `Category: ${titleCase(formatCategory(cat))}`;
    categorySelect.appendChild(opt);
  });
  categorySelect.value = activeCategoryFilter;
}

function renderFindingsGrid() {
  findingsGrid.replaceChildren();
  const filtered = getFilteredIndexedItems();
  findingsCount.textContent = `${filtered.length} of ${currentItems.length}`;

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "grid-empty";
    empty.textContent = "No findings match this filter.";
    findingsGrid.appendChild(empty);
    return;
  }

  filtered.forEach(({ item, idx }, renderIdx) => {
    const isFlagged = item.evidence_check === "Check source";
    const isVerified = item.evidence_check === "Verified";
    const isVerifiedConfirmed = item.status === "Confirmed" && isVerified;
    const isExcluded = isVerifiedConfirmed && !item.included_in_brief;

    const makeEditBtn = (className) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = className;
      btn.textContent = "Edit";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openEditModal(idx);
      });
      return btn;
    };

    const makeRemoveBtn = (className) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = className;
      btn.textContent = "Remove";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        currentItems.splice(idx, 1);
        renderAll();
      });
      return btn;
    };

    const wrap = document.createElement("div");
    wrap.className = "bento-card-wrap";
    wrap.style.setProperty("--card-idx", String(Math.min(renderIdx, 12)));
    if (item.source_quote) {
      wrap.addEventListener("mouseenter", () => highlightOriginalQuote(item.source_quote));
      wrap.addEventListener("mouseleave", () => highlightOriginalQuote(""));
    }

    const card = document.createElement("div");
    card.className = `bento-card ${item.status}${isFlagged ? " flagged" : ""}${isExcluded ? " excluded" : ""}${item.flipped ? " is-flipped" : ""}`;

    card.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      currentItems[idx].flipped = !currentItems[idx].flipped;
      card.classList.toggle("is-flipped", currentItems[idx].flipped);
    });

    /* --- Front Face --- */
    const front = document.createElement("div");
    front.className = "bento-face bento-front";

    const top = document.createElement("div");
    top.className = "card-top";

    const left = document.createElement("div");
    left.className = "card-status-row";

    const stLabel = document.createElement("span");
    stLabel.className = `status-label ${item.status}`;
    stLabel.textContent = item.status;
    left.appendChild(stLabel);

    const sep = document.createElement("span");
    sep.className = "label-muted";
    sep.textContent = "·";
    left.appendChild(sep);

    const cat = document.createElement("span");
    cat.className = "cat-pill";
    cat.textContent = formatCategory(item.category);
    left.appendChild(cat);

    top.appendChild(left);

    if (isFlagged) {
      const badge = document.createElement("span");
      badge.className = "flag-label";
      badge.textContent = "Check source";
      top.appendChild(badge);
    } else if (isVerified) {
      const badge = document.createElement("span");
      badge.className = "verified-label";
      badge.textContent = "Verified";
      top.appendChild(badge);
    }
    front.appendChild(top);

    const reading = document.createElement("div");
    reading.className = "card-reading";
    reading.textContent = item.interpreted_requirement;
    front.appendChild(reading);

    if (item.source_quote) {
      const qPreview = document.createElement("div");
      qPreview.className = "card-quote-preview";
      qPreview.textContent = `"${item.source_quote}"`;
      front.appendChild(qPreview);
    }

    const foot = document.createElement("div");
    foot.className = "card-foot";

    const leftFoot = document.createElement("span");
    if (isExcluded) {
      leftFoot.className = "foot-tag foot-muted";
      leftFoot.textContent = "Excluded from brief";
    } else if (item.priority && item.priority !== "Not applicable") {
      leftFoot.className = item.priority === "Before quoting" ? "foot-tag foot-urgent" : "foot-tag";
      leftFoot.textContent = formatPriorityLabel(item.priority);
    } else {
      leftFoot.className = "foot-tag foot-ok";
      leftFoot.textContent = "In brief";
    }
    foot.appendChild(leftFoot);

    const frontActions = document.createElement("div");
    frontActions.className = "front-actions";
    frontActions.appendChild(makeEditBtn("btn-card-action"));
    frontActions.appendChild(makeRemoveBtn("btn-card-action btn-card-remove"));

    const flipHint = document.createElement("span");
    flipHint.className = "flip-hint";
    flipHint.textContent = "Flip →";
    frontActions.appendChild(flipHint);

    foot.appendChild(frontActions);
    front.appendChild(foot);

    /* --- Back Face --- */
    const back = document.createElement("div");
    back.className = "bento-face bento-back";

    const backContent = document.createElement("div");
    backContent.style.display = "flex";
    backContent.style.flexDirection = "column";
    backContent.style.gap = "7px";

    if (item.source_quote) {
      const bq = document.createElement("div");
      bq.className = "back-quote";
      bq.textContent = `"${item.source_quote}"`;
      backContent.appendChild(bq);
    }

    if (item.suggested_question) {
      const qEl = document.createElement("div");
      qEl.className = "back-detail";
      qEl.textContent = `Ask: ${item.suggested_question}`;
      backContent.appendChild(qEl);
    } else if (item.uncertainty_reason) {
      const rEl = document.createElement("div");
      rEl.className = "back-detail";
      rEl.textContent = item.uncertainty_reason;
      backContent.appendChild(rEl);
    } else if (item.warning) {
      const wEl = document.createElement("div");
      wEl.className = "back-detail";
      wEl.textContent = item.warning;
      backContent.appendChild(wEl);
    } else {
      const okEl = document.createElement("div");
      okEl.className = "back-detail";
      okEl.textContent = item.interpreted_requirement;
      backContent.appendChild(okEl);
    }

    back.appendChild(backContent);

    const actions = document.createElement("div");
    actions.className = "card-actions";

    if (isVerifiedConfirmed) {
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = item.included_in_brief ? "btn-toggle-on" : "btn-toggle-off";
      toggleBtn.textContent = item.included_in_brief ? "In Brief" : "Excluded";
      toggleBtn.addEventListener("click", () => {
        currentItems[idx].included_in_brief = !currentItems[idx].included_in_brief;
        renderAll();
      });
      actions.appendChild(toggleBtn);
    }

    actions.appendChild(makeEditBtn("btn-outline"));
    actions.appendChild(makeRemoveBtn("btn-ghost btn-card-remove"));

    const flipBackBtn = document.createElement("button");
    flipBackBtn.type = "button";
    flipBackBtn.className = "btn-ghost";
    flipBackBtn.textContent = "←";
    flipBackBtn.setAttribute("aria-label", "Flip back");
    flipBackBtn.addEventListener("click", () => {
      currentItems[idx].flipped = false;
      card.classList.remove("is-flipped");
    });
    actions.appendChild(flipBackBtn);

    back.appendChild(actions);

    card.appendChild(front);
    card.appendChild(back);
    wrap.appendChild(card);
    findingsGrid.appendChild(wrap);
  });
}

function getChecklistEntries() {
  const fromConfirmed = currentItems
    .filter((i) => i.status === "Confirmed" && i.evidence_check === "Verified" && i.included_in_brief && i.in_checklist !== false && ["deliverable", "feature"].includes(i.category))
    .map((i) => ({
      uid: i.uid,
      text: sentenceCase(stripTrailingPeriod(i.interpreted_requirement)),
      category: formatCategory(i.category),
      checked: Boolean(i.checked),
      isCustom: false,
      ref: i,
    }));

  const fromCustom = customChecklistItems.map((c) => ({
    uid: c.uid,
    text: c.text,
    category: "Custom",
    checked: Boolean(c.checked),
    isCustom: true,
    ref: c,
  }));

  return [...fromConfirmed, ...fromCustom];
}

function renderChecklist() {
  checklistContainer.replaceChildren();
  const entries = getChecklistEntries();
  const doneCount = entries.filter((e) => e.checked).length;
  checklistCount.textContent = `${doneCount} / ${entries.length}`;

  if (!entries.length) {
    const empty = document.createElement("div");
    empty.className = "check-empty";
    empty.textContent = "No confirmed deliverables included yet. Add one below or confirm details with the client.";
    checklistContainer.appendChild(empty);
    return;
  }

  entries.forEach((entry) => {
    const row = document.createElement("div");
    row.className = `check-row${entry.checked ? " is-done" : ""}`;

    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "check-box";
    box.id = `chk-${entry.uid}`;
    box.checked = entry.checked;
    box.addEventListener("change", () => {
      entry.ref.checked = box.checked;
      renderChecklist();
    });
    row.appendChild(box);

    const label = document.createElement("label");
    label.className = "check-label";
    label.htmlFor = box.id;
    label.textContent = entry.text;
    row.appendChild(label);

    const cat = document.createElement("span");
    cat.className = "check-cat";
    cat.textContent = entry.category;
    row.appendChild(cat);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "check-del";
    del.textContent = "×";
    del.setAttribute("aria-label", `Remove ${entry.text} from checklist`);
    del.addEventListener("click", () => {
      if (entry.isCustom) {
        customChecklistItems = customChecklistItems.filter((c) => c.uid !== entry.uid);
      } else {
        entry.ref.in_checklist = false;
      }
      renderChecklist();
    });
    row.appendChild(del);

    checklistContainer.appendChild(row);
  });
}

function buildChecklistCopyText() {
  const entries = getChecklistEntries();
  if (!entries.length) return "Deliverables Checklist\n- [ ] Confirm core deliverables with the client first.";
  const lines = ["Deliverables Checklist", ""];
  entries.forEach((e) => {
    lines.push(`- [${e.checked ? "x" : " "}] ${e.text}`);
  });
  return lines.join("\n");
}

function buildBriefText() {
  const includedConfirmed = currentItems.filter(
    (i) => i.status === "Confirmed" && i.evidence_check === "Verified" && i.included_in_brief
  );
  const unflaggedOpen = currentItems.filter(
    (i) => i.status !== "Confirmed" && i.evidence_check !== "Check source"
  );
  const verifiedContras = currentContradictions.filter(
    (c) => c.evidence_check !== "Check source"
  );
  const flaggedCount = currentItems.filter((i) => i.evidence_check === "Check source").length;

  const formatGrouped = (items) => {
    const grouped = new Map();
    items.forEach((i) => {
      const key = i.source_quote;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      const readings = grouped.get(key);
      const cleanReading = stripTrailingPeriod(i.interpreted_requirement);
      if (cleanReading && !readings.includes(cleanReading)) {
        readings.push(cleanReading);
      }
    });
    const out = [];
    grouped.forEach((readings, quote) => {
      out.push(`• ${sentenceCase(readings.join("; "))} ("${quote}")`);
    });
    return out;
  };

  const lines = [];
  if (!includedConfirmed.length) {
    lines.push("Confirmed:", "• Nothing confirmed and included yet.");
  } else {
    const sections = [
      ["Deliverables & Features:", includedConfirmed.filter((i) => ["deliverable", "feature"].includes(i.category))],
      ["Scope Boundaries:", includedConfirmed.filter((i) => i.category === "constraint")],
      ["Confirmed Project Details:", includedConfirmed.filter((i) => ["budget", "date"].includes(i.category))],
      ["Responsibilities:", includedConfirmed.filter((i) => i.category === "responsibility")],
      [
        "Acceptance Criteria & Context:",
        includedConfirmed.filter(
          (i) => !["deliverable", "feature", "constraint", "budget", "date", "responsibility"].includes(i.category)
        ),
      ],
    ];

    sections.forEach(([heading, items]) => {
      if (!items.length) return;
      if (lines.length) lines.push("");
      lines.push(heading, ...formatGrouped(items));
    });
  }

  if (verifiedContras.length) {
    lines.push("", "Unresolved Contradictions:");
    verifiedContras.forEach((c) => {
      lines.push(`• ${c.topic || "Conflict"}: "${c.evidence_a || ""}" vs "${c.evidence_b || ""}"`);
    });
  }

  lines.push("", "To be confirmed:");
  if (!unflaggedOpen.length) {
    lines.push("• All major details are covered.");
  } else {
    unflaggedOpen.forEach((i) => {
      const reading = sentenceCase(stripTrailingPeriod(i.interpreted_requirement));
      const detail = i.uncertainty_reason ? ` — ${stripTrailingPeriod(i.uncertainty_reason)}` : "";
      lines.push(`• ${reading}${detail}`);
    });
  }

  if (flaggedCount > 0) {
    lines.push(
      "",
      `Review note: ${flaggedCount} extracted item(s) could not be matched verbatim to the original message and were left out pending manual review.`
    );
  }
  if (includedConfirmed.length) {
    lines.push("", "Note: Any vague wording inside quoted sentences still needs confirmation above.");
  }
  return lines.join("\n");
}

function normalizeQuestionKey(q) {
  return String(q || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|is|are|do|you|we|for|this|project|your|our|to|in|on|of|please|could|would|can|should|will|be)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildQuestionsText() {
  const unflaggedOpen = currentItems.filter(
    (i) => i.status !== "Confirmed" && i.evidence_check !== "Check source"
  );

  const priorityOrder = ["Before quoting", "Before starting", "Clarify later"];
  const groups = {
    "Before quoting": [],
    "Before starting": [],
    "Clarify later": [],
  };
  const seenKeys = new Set();

  priorityOrder.forEach((prio) => {
    unflaggedOpen.forEach((i) => {
      const itemPrio = groups[i.priority] ? i.priority : "Clarify later";
      if (itemPrio !== prio) return;
      const q = String(i.suggested_question || "").trim();
      if (!q) return;
      const normKey = normalizeQuestionKey(q);
      if (normKey && seenKeys.has(normKey)) return;
      if (normKey) seenKeys.add(normKey);
      groups[prio].push(q);
    });
  });

  const lines = ["Hey! Thanks for sharing the details — happy to help with this."];
  let num = 1;

  if (groups["Before quoting"].length) {
    lines.push("", "Before I share the price and timeline, could you confirm:");
    groups["Before quoting"].forEach((q) => lines.push(`${num++}. ${q}`));
  }

  if (groups["Before starting"].length) {
    lines.push("", "Before we start working, it would also help to know:");
    groups["Before starting"].forEach((q) => lines.push(`${num++}. ${q}`));
  }

  if (groups["Clarify later"].length) {
    lines.push("", "And whenever you get a chance:");
    groups["Clarify later"].forEach((q) => lines.push(`${num++}. ${q}`));
  }

  if (num === 1) {
    lines.push("", "Thanks for sharing these details — I'll review everything and confirm the next steps shortly.");
  } else {
    lines.push("", "Thanks — once you confirm these, I'll review everything and share the next steps.");
  }

  return lines.join("\n");
}

function rebuildTextOutputs(onlyKey = null) {
  if ((!onlyKey || onlyKey === "brief") && !dirtyOutputs.brief) {
    briefOutput.value = buildBriefText();
    briefOutput.scrollTop = 0;
  }
  if ((!onlyKey || onlyKey === "questions") && !dirtyOutputs.questions) {
    questionsOutput.value = buildQuestionsText();
    questionsOutput.scrollTop = 0;
  }
}

updateCharCount();
