import { getScenario, listScenarios, streamResponse } from "./mock-stream.mjs";

const chatMessages = document.querySelector("#chat-messages");
const appStatus = document.querySelector("#app-status");
const courseTitle = document.querySelector("#course-title");
const courseMeta = document.querySelector("#course-meta");
const studentGreeting = document.querySelector("#student-greeting");
const messageCount = document.querySelector("#message-count");
const chatHeading = document.querySelector("#chat-heading");
const viewLabel = document.querySelector("#view-label");

const desktopInspectorContent = document.querySelector("#desktop-inspector-content");
const mobileInspector = document.querySelector("#mobile-inspector");
const mobileInspectorTitle = document.querySelector("#mobile-inspector-title");
const mobileInspectorContent = document.querySelector("#mobile-inspector-content");

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const sendButton = document.querySelector("#send-button");
const stopButton = document.querySelector("#stop-button");
const streamNotice = document.querySelector("#stream-notice");
const scenarioSelect = document.querySelector("#scenario-select");
const examEveToggle = document.querySelector("#exam-eve-toggle");
const presetButtons = document.querySelectorAll("[data-preset]");

const openInspectorButton = document.querySelector("#open-inspector-button");
const closeInspectorButton = document.querySelector("#close-inspector-button");
const drawerBackdrop = document.querySelector("#drawer-backdrop");

const lectureFiles = {
  1: "./lectures/lecture-01-linear-models.json",
  2: "./lectures/lecture-02-gradient-descent.json",
  3: "./lectures/lecture-03-regularization.json"
};

const lectureCache = new Map();

let currentConversation = null;
let currentPreset = "preloaded";
let examEveMode = false;
let activeStream = null;
let lastRequest = null;
let currentSelectionId = 0;
let pinnedMessageIds = new Set();

const dependenciesReady =
  typeof window.marked !== "undefined" &&
  typeof window.katex !== "undefined" &&
  typeof window.renderMathInElement !== "undefined";

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getShortLectureName(lectureName) {
  const weekMatch = lectureName.match(/Week\s+(\d+)/i);
  const week = weekMatch ? `Lecture ${weekMatch[1]}` : "Lecture";

  return lectureName.includes("—")
    ? `${week}, ${lectureName.split("—")[1].trim()}`
    : lectureName;
}

function getLectureWeek(lectureName) {
  const match = lectureName.match(/Week\s+(\d+)/i);

  if (!match) {
    throw new Error(`Could not identify lecture week from "${lectureName}".`);
  }

  return Number(match[1]);
}

function citationLabel(citation) {
  return `${getShortLectureName(citation.lecture)} · Slide ${citation.slide}`;
}

function renderMath(element) {
  window.renderMathInElement(element, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false }
    ],
    throwOnError: false
  });
}

function renderMarkdown(content) {
  const contentElement = document.createElement("div");
  contentElement.className = "message-markdown";
  contentElement.innerHTML = window.marked.parse(content, {
    breaks: true,
    gfm: true
  });

  renderMath(contentElement);
  return contentElement;
}

function createCitationButton(citation) {
  const button = document.createElement("button");
  button.className = "citation-badge";
  button.type = "button";
  button.dataset.lecture = citation.lecture;
  button.dataset.slide = citation.slide;
  button.textContent = citationLabel(citation);
  button.setAttribute(
    "aria-label",
    `Open source: ${citation.lecture}, slide ${citation.slide}`
  );

  return button;
}

function appendCitations(container, citations) {
  const citationArea = document.createElement("div");
  citationArea.className = "mt-5 border-t border-slate-200 pt-3";

  const citationTitle = document.createElement("p");
  citationTitle.className =
    "mb-2 text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500";
  citationTitle.textContent = "Course sources";

  const citationList = document.createElement("div");
  citationList.className = "flex flex-wrap gap-2";

  citations.forEach((citation) => {
    citationList.append(createCitationButton(citation));
  });

  citationArea.append(citationTitle, citationList);
  container.append(citationArea);
}

function createPinButton(messageId) {
  const isPinned = pinnedMessageIds.has(messageId);
  const button = document.createElement("button");

  button.className = isPinned ? "pin-button is-pinned" : "pin-button";
  button.type = "button";
  button.dataset.pinMessageId = messageId;
  button.setAttribute("aria-pressed", String(isPinned));
  button.textContent = isPinned ? "Pinned" : "Pin";

  return button;
}

function createMessageElement(message) {
  const article = document.createElement("article");
  const isTutor = message.role === "assistant";

  article.className = isTutor
    ? "flex items-start gap-3"
    : "flex items-start justify-end gap-3";

  const contentWrapper = document.createElement("div");
  contentWrapper.className = isTutor
    ? "message-card tutor-message"
    : "message-card student-message";

  if (isTutor) {
    const avatar = document.createElement("div");
    avatar.className =
      "mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-bold text-white";
    avatar.textContent = "S";
    article.append(avatar);
  }

  const topRow = document.createElement("div");
  topRow.className = "mb-2 flex items-center justify-between gap-3";

  const roleLabel = document.createElement("p");
  roleLabel.className = "text-xs font-bold uppercase tracking-[0.13em]";

  if (isTutor) {
    roleLabel.classList.add("text-navy");
    roleLabel.textContent = "Scholera Tutor";
    topRow.append(roleLabel, createPinButton(message.id));
  } else {
    roleLabel.classList.add("text-slate-500");
    roleLabel.textContent = "You";
    topRow.append(roleLabel);
  }

  contentWrapper.append(topRow);

  if (isTutor) {
    contentWrapper.append(renderMarkdown(message.content));
  } else {
    const studentText = document.createElement("p");
    studentText.className = "whitespace-pre-wrap text-sm leading-6";
    studentText.textContent = message.content;
    contentWrapper.append(studentText);
  }

  if (isTutor && message.citations?.length) {
    appendCitations(contentWrapper, message.citations);
  }

  article.append(contentWrapper);
  return article;
}

function createStreamingTutorMessage() {
  const article = document.createElement("article");
  article.className = "flex items-start gap-3";

  const avatar = document.createElement("div");
  avatar.className =
    "mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-bold text-white";
  avatar.textContent = "S";

  const contentWrapper = document.createElement("div");
  contentWrapper.className = "message-card tutor-message";

  const topRow = document.createElement("div");
  topRow.className = "mb-2 flex items-center justify-between gap-3";

  const roleLabel = document.createElement("p");
  roleLabel.className =
    "text-xs font-bold uppercase tracking-[0.13em] text-navy";
  roleLabel.textContent = "Scholera Tutor";

  topRow.append(roleLabel);

  const streamText = document.createElement("div");
  streamText.className = "streaming-text";

  const streamState = document.createElement("p");
  streamState.className = "mt-3 text-xs font-medium text-slate-500";
  streamState.textContent = "Generating response…";

  contentWrapper.append(topRow, streamText, streamState);
  article.append(avatar, contentWrapper);

  return { article, contentWrapper, topRow, streamText, streamState };
}

function updateMessageCount() {
  const count = currentConversation?.messages.length || 0;
  messageCount.textContent = `${count} messages`;
}

function scrollChatToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderEmptyState() {
  const emptyState = document.createElement("div");
  emptyState.className =
    "mx-auto mt-16 max-w-md rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm";

  emptyState.innerHTML = `
    <p class="text-sm font-bold uppercase tracking-[0.16em] text-navy">Fresh revision session</p>
    <h2 class="mt-3 text-2xl font-bold text-ink">What would you like to revise?</h2>
    <p class="mt-3 text-sm leading-6 text-muted">
      Ask a question below, or choose a test prompt to replay a source-aware tutor response.
    </p>
  `;

  chatMessages.append(emptyState);
}

function renderNormalConversation() {
  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  if (!currentConversation.messages.length) {
    renderEmptyState();
    return;
  }

  currentConversation.messages.forEach((message) => {
    chatMessages.append(createMessageElement(message));
  });

  scrollChatToBottom();
}

function removeMarkdown(content) {
  return content
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\$\$[\s\S]*?\$\$/g, "")
    .replace(/\$[^$]+\$/g, "")
    .replace(/\*\*|__|\*|_/g, "")
    .replace(/\|/g, " ")
    .replace(/#+\s/g, "")
    .replace(/\n+/g, " ")
    .trim();
}

function extractFormulas(content) {
  const formulas = [];
  const displayMatches = content.matchAll(/\$\$([\s\S]*?)\$\$/g);
  const inlineMatches = content.matchAll(/\$([^$\n]+?)\$/g);

  for (const match of displayMatches) {
    formulas.push(match[1].trim());
  }

  for (const match of inlineMatches) {
    formulas.push(match[1].trim());
  }

  return [...new Set(formulas)].slice(0, 3);
}

function createExamSummaryCard(message) {
  const card = document.createElement("article");
  card.className = "exam-card";

  const topRow = document.createElement("div");
  topRow.className = "flex items-start justify-between gap-3";

  const label = document.createElement("p");
  label.className =
    "text-[11px] font-bold uppercase tracking-[0.14em] text-navy";
  label.textContent = "Pinned key concept";

  topRow.append(label, createPinButton(message.id));

  const summary = document.createElement("p");
  summary.className = "mt-3 text-sm leading-6 text-slate-700";
  summary.textContent = removeMarkdown(message.content).slice(0, 280);

  card.append(topRow, summary);

  const formulas = extractFormulas(message.content);

  if (formulas.length) {
    const formulaSection = document.createElement("div");
    formulaSection.className = "exam-formulas";

    const formulaTitle = document.createElement("p");
    formulaTitle.className =
      "text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500";
    formulaTitle.textContent = "Math to remember";

    formulaSection.append(formulaTitle);

    formulas.forEach((formula) => {
      const formulaElement = document.createElement("div");
      formulaElement.textContent = `$$${formula}$$`;
      formulaSection.append(formulaElement);
    });

    renderMath(formulaSection);
    card.append(formulaSection);
  }

  if (message.citations?.length) {
    const citations = document.createElement("div");
    citations.className = "mt-4 flex flex-wrap gap-2";

    message.citations.forEach((citation) => {
      citations.append(createCitationButton(citation));
    });

    card.append(citations);
  }

  return card;
}

function renderExamEveMode() {
  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  const heading = document.createElement("div");
  heading.className =
    "rounded-2xl border border-indigo-100 bg-indigo-50 px-5 py-4";

  heading.innerHTML = `
    <p class="text-xs font-bold uppercase tracking-[0.16em] text-navy">Exam Eve Mode</p>
    <p class="mt-1 text-sm leading-6 text-slate-700">
      Dense revision notes from your pinned tutor responses, equations, and citations.
    </p>
  `;

  chatMessages.append(heading);

  const pinnedMessages = currentConversation.messages.filter(
    (message) =>
      message.role === "assistant" && pinnedMessageIds.has(message.id)
  );

  if (!pinnedMessages.length) {
    const emptyPins = document.createElement("div");
    emptyPins.className =
      "rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm leading-6 text-muted";
    emptyPins.textContent =
      "No tutor responses are pinned. Return to the normal conversation and use Pin on a tutor response.";
    chatMessages.append(emptyPins);
    return;
  }

  pinnedMessages.forEach((message) => {
    chatMessages.append(createExamSummaryCard(message));
  });
}

function renderCurrentView() {
  if (examEveMode) {
    renderExamEveMode();
  } else {
    renderNormalConversation();
  }

  updateMessageCount();
}

function setExamEveMode(enabled) {
  examEveMode = enabled;
  examEveToggle.setAttribute("aria-pressed", String(enabled));
  examEveToggle.classList.toggle("is-active", enabled);

  viewLabel.textContent = enabled ? "Your final revision sheet" : "Your revision session";
  chatHeading.textContent = enabled
    ? "Exam Eve summary"
    : "Calm, source-aware tutoring";

  renderCurrentView();
}

function updatePresetButtons() {
  presetButtons.forEach((button) => {
    button.classList.toggle(
      "is-active",
      button.dataset.preset === currentPreset
    );
  });
}

function setComposerState(isStreaming) {
  chatInput.disabled = isStreaming;
  sendButton.disabled = isStreaming || !chatInput.value.trim();
  stopButton.classList.toggle("hidden", !isStreaming);
  scenarioSelect.disabled = isStreaming;
  examEveToggle.disabled = isStreaming;

  presetButtons.forEach((button) => {
    button.disabled = isStreaming;
  });
}

function findScenarioId(prompt) {
  const normalisedPrompt = prompt.trim().toLowerCase();
  const exactMatch = listScenarios().find(
    (scenario) => scenario.prompt.toLowerCase() === normalisedPrompt
  );

  return exactMatch?.id || "plain";
}

function appendRetryBanner(request, failedArticle) {
  const banner = document.createElement("div");
  banner.className =
    "rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900";

  banner.innerHTML = `
    <p class="font-semibold">The response stream was interrupted.</p>
    <p class="mt-1 text-rose-800">Retry the same local response.</p>
    <button class="retry-button mt-3 rounded-xl bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-800" type="button">
      Retry response
    </button>
  `;

  banner.querySelector(".retry-button").addEventListener("click", () => {
    failedArticle.remove();
    banner.remove();
    startTutorStream(request.prompt, request.scenarioId, false);
  });

  chatMessages.append(banner);
  scrollChatToBottom();
}

function stopActiveStream() {
  if (!activeStream) {
    return;
  }

  const stream = activeStream;
  stream.finished = true;
  stream.controller.abort();
  clearTimeout(stream.slowTimer);

  stream.streamMessage.streamState.textContent = "Generation stopped.";
  stream.streamMessage.streamText.classList.remove("streaming-text");
  stream.streamMessage.streamText.classList.add("partial-stream-text");

  streamNotice.classList.add("hidden");
  appStatus.textContent = "Generation stopped";
  activeStream = null;
  setComposerState(false);
}

async function startTutorStream(prompt, scenarioId, appendUserMessage = true) {
  if (activeStream) {
    return;
  }

  if (examEveMode) {
    setExamEveMode(false);
  }

  const scenario = getScenario(scenarioId);
  lastRequest = { prompt, scenarioId };

  if (appendUserMessage) {
    currentConversation.messages.push({
      id: createId("user"),
      role: "user",
      content: prompt
    });

    chatMessages.append(
      createMessageElement(currentConversation.messages.at(-1))
    );
  }

  const streamMessage = createStreamingTutorMessage();
  chatMessages.append(streamMessage.article);
  scrollChatToBottom();

  const controller = new AbortController();
  const stream = {
    controller,
    streamMessage,
    slowTimer: null,
    finished: false
  };

  activeStream = stream;
  chatInput.value = "";
  streamNotice.classList.add("hidden");
  appStatus.textContent = "Tutor is responding";
  setComposerState(true);
  updateMessageCount();

  stream.slowTimer = window.setTimeout(() => {
    if (activeStream === stream && !stream.finished) {
      streamNotice.classList.remove("hidden");
    }
  }, 4000);

  let content = "";

  try {
    for await (const chunk of streamResponse(scenario.id, {
      signal: controller.signal
    })) {
      if (stream.finished) {
        return;
      }

      content += chunk;
      streamMessage.streamText.textContent = content;
      scrollChatToBottom();
    }

    if (stream.finished || controller.signal.aborted) {
      return;
    }

    clearTimeout(stream.slowTimer);
    streamNotice.classList.add("hidden");

    const assistantMessage = {
      id: createId("assistant"),
      role: "assistant",
      content,
      citations: scenario.citations
    };

    currentConversation.messages.push(assistantMessage);

    streamMessage.streamText.replaceWith(renderMarkdown(content));
    streamMessage.streamState.remove();
    streamMessage.topRow.append(createPinButton(assistantMessage.id));

    if (scenario.citations.length) {
      appendCitations(streamMessage.contentWrapper, scenario.citations);
    }

    appStatus.textContent = "Response complete";
    updateMessageCount();
  } catch (error) {
    if (stream.finished || controller.signal.aborted) {
      return;
    }

    clearTimeout(stream.slowTimer);
    streamNotice.classList.add("hidden");

    streamMessage.streamState.textContent = "Connection interrupted.";
    streamMessage.streamText.classList.remove("streaming-text");
    streamMessage.streamText.classList.add("partial-stream-text");

    appendRetryBanner(lastRequest, streamMessage.article);
    appStatus.textContent = "Response interrupted";
    console.error(error);
  } finally {
    if (activeStream === stream && !stream.finished) {
      clearTimeout(stream.slowTimer);
      streamNotice.classList.add("hidden");
      activeStream = null;
      setComposerState(false);
    }
  }
}

function createInspectorLoading(lecture, slideNumber) {
  const wrapper = document.createElement("div");
  wrapper.className = "space-y-4";
  wrapper.innerHTML = `
    <p class="text-xs font-bold uppercase tracking-[0.16em] text-navy">Loading source</p>
    <h3 class="text-lg font-bold">${getShortLectureName(lecture)} · Slide ${slideNumber}</h3>
    <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-muted">
      Fetching the original lecture slide…
    </div>
  `;

  return wrapper;
}

function createSlideInspector(lecture, slide) {
  const wrapper = document.createElement("div");
  wrapper.className = "space-y-5";

  const header = document.createElement("div");
  header.innerHTML = `
    <p class="text-xs font-bold uppercase tracking-[0.16em] text-navy">Week ${lecture.week} · Slide ${slide.slide_number}</p>
    <h3 class="mt-1 text-xl font-bold leading-tight text-ink"></h3>
    <p class="mt-1 text-sm text-muted"></p>
  `;

  header.querySelector("h3").textContent = slide.title;
  header.querySelectorAll("p")[1].textContent = lecture.title;
  wrapper.append(header);

  if (slide.bullets?.length) {
    const list = document.createElement("ul");
    list.className =
      "slide-bullet-list space-y-3 text-sm leading-6 text-slate-700";

    slide.bullets.forEach((bullet) => {
      const item = document.createElement("li");
      item.textContent = bullet;
      list.append(item);
    });

    wrapper.append(list);
  }

  if (slide.formulas?.length) {
    const formulas = document.createElement("section");
    formulas.className = "rounded-2xl bg-slate-50 p-4";

    slide.formulas.forEach((formula) => {
      const formulaElement = document.createElement("div");
      formulaElement.textContent = `$$${formula}$$`;
      formulas.append(formulaElement);
    });

    renderMath(formulas);
    wrapper.append(formulas);
  }

  if (slide.figure?.description) {
    const figure = document.createElement("section");
    figure.className =
      "rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm leading-6 text-slate-700";
    figure.textContent = slide.figure.description;
    wrapper.append(figure);
  }

  if (slide.notes) {
    const notes = document.createElement("section");
    notes.className =
      "rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm leading-6 text-slate-700";
    notes.innerHTML =
      '<p class="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Speaker notes</p>';

    const text = document.createElement("p");
    text.textContent = slide.notes;
    notes.append(text);
    wrapper.append(notes);
  }

  return wrapper;
}

function renderInspectorContent(content) {
  desktopInspectorContent.innerHTML = "";
  desktopInspectorContent.append(content);

  mobileInspectorContent.innerHTML = "";
  mobileInspectorContent.append(content.cloneNode(true));
  renderMath(mobileInspectorContent);
}

function openMobileInspector() {
  mobileInspector.classList.remove("hidden");
  mobileInspector.setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
  closeInspectorButton.focus();
}

function closeMobileInspector() {
  mobileInspector.classList.add("hidden");
  mobileInspector.setAttribute("aria-hidden", "true");
  document.body.classList.remove("drawer-open");
  openInspectorButton.focus();
}

async function showCitationSource(lectureName, slideNumber) {
  const selectionId = ++currentSelectionId;
  mobileInspectorTitle.textContent = `${getShortLectureName(lectureName)} · Slide ${slideNumber}`;

  renderInspectorContent(createInspectorLoading(lectureName, slideNumber));

  try {
    const week = getLectureWeek(lectureName);
    let lecture = lectureCache.get(week);

    if (!lecture) {
      const response = await fetch(lectureFiles[week]);

      if (!response.ok) {
        throw new Error(`Lecture data could not load (${response.status}).`);
      }

      lecture = await response.json();
      lectureCache.set(week, lecture);
    }

    const slide = lecture.slides.find(
      (item) => item.slide_number === Number(slideNumber)
    );

    if (!slide || selectionId !== currentSelectionId) {
      return;
    }

    mobileInspectorTitle.textContent = `Slide ${slide.slide_number}: ${slide.title}`;
    renderInspectorContent(createSlideInspector(lecture, slide));
  } catch (error) {
    console.error(error);
  }
}

async function loadPreset(preset) {
  const fileName =
    preset === "empty"
      ? "./conversation-empty.json"
      : "./conversation.json";

  chatMessages.innerHTML =
    '<div class="rounded-2xl bg-white p-4 text-sm text-muted shadow-sm">Loading conversation…</div>';

  try {
    const response = await fetch(fileName);

    if (!response.ok) {
      throw new Error(`Conversation could not load (${response.status}).`);
    }

    currentConversation = await response.json();
    currentPreset = preset;

    courseTitle.textContent = currentConversation.course.title;
    courseMeta.textContent = `${currentConversation.course.code} · ${currentConversation.course.instructor}`;
    studentGreeting.textContent = `A focused revision session for ${currentConversation.student.name}.`;

    pinnedMessageIds = new Set(
      currentConversation.messages
        .filter(
          (message) =>
            message.role === "assistant" && message.citations?.length
        )
        .map((message) => message.id)
    );

    updatePresetButtons();
    renderCurrentView();
    appStatus.textContent =
      preset === "empty" ? "Fresh session loaded" : "Conversation loaded";
  } catch (error) {
    chatMessages.innerHTML =
      '<div class="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Could not load the conversation. Run the project using Live Server and refresh.</div>';
    appStatus.textContent = "Could not load data";
    console.error(error);
  }
}

function populateScenarioSelect() {
  listScenarios().forEach((scenario) => {
    const option = document.createElement("option");
    option.value = scenario.id;
    option.textContent = scenario.id.replaceAll("-", " ");
    scenarioSelect.append(option);
  });
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const prompt = chatInput.value.trim();

  if (!prompt || activeStream) {
    return;
  }

  const scenarioId = scenarioSelect.value || findScenarioId(prompt);
  startTutorStream(prompt, scenarioId);
});

chatInput.addEventListener("input", () => {
  if (!activeStream) {
    setComposerState(false);
  }
});

scenarioSelect.addEventListener("change", () => {
  if (!scenarioSelect.value) {
    return;
  }

  chatInput.value = getScenario(scenarioSelect.value).prompt;
  chatInput.focus();
  setComposerState(false);
});

chatMessages.addEventListener("click", (event) => {
  const pinButton = event.target.closest("[data-pin-message-id]");

  if (pinButton) {
    const messageId = pinButton.dataset.pinMessageId;

    if (pinnedMessageIds.has(messageId)) {
      pinnedMessageIds.delete(messageId);
    } else {
      pinnedMessageIds.add(messageId);
    }

    renderCurrentView();
    return;
  }

  const citationButton = event.target.closest(".citation-badge");

  if (citationButton) {
    showCitationSource(citationButton.dataset.lecture, citationButton.dataset.slide);

    if (window.innerWidth < 1024) {
      openMobileInspector();
    }
  }
});

presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setExamEveMode(false);
    loadPreset(button.dataset.preset);
  });
});

examEveToggle.addEventListener("click", () => {
  setExamEveMode(!examEveMode);
});

stopButton.addEventListener("click", stopActiveStream);
openInspectorButton.addEventListener("click", openMobileInspector);
closeInspectorButton.addEventListener("click", closeMobileInspector);
drawerBackdrop.addEventListener("click", closeMobileInspector);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !mobileInspector.classList.contains("hidden")) {
    closeMobileInspector();
  }
});

if (!dependenciesReady) {
  appStatus.textContent = "Dependency check needed";
  console.error("Marked.js or KaTeX did not load.");
} else {
  populateScenarioSelect();
  loadPreset("preloaded");
}