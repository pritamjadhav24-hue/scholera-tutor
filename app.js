import {
  getScenario,
  listScenarios,
  streamResponse
} from "./mock-stream.mjs";

const chatMessages = document.querySelector("#chat-messages");
const appStatus = document.querySelector("#app-status");
const courseTitle = document.querySelector("#course-title");
const courseMeta = document.querySelector("#course-meta");
const studentGreeting = document.querySelector("#student-greeting");
const messageCount = document.querySelector("#message-count");

const desktopInspectorContent = document.querySelector(
  "#desktop-inspector-content"
);
const mobileInspector = document.querySelector("#mobile-inspector");
const mobileInspectorTitle = document.querySelector("#mobile-inspector-title");
const mobileInspectorContent = document.querySelector(
  "#mobile-inspector-content"
);

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const sendButton = document.querySelector("#send-button");
const stopButton = document.querySelector("#stop-button");
const streamNotice = document.querySelector("#stream-notice");
const scenarioSelect = document.querySelector("#scenario-select");

const openInspectorButton = document.querySelector("#open-inspector-button");
const closeInspectorButton = document.querySelector("#close-inspector-button");
const drawerBackdrop = document.querySelector("#drawer-backdrop");

const lectureFiles = {
  1: "./lectures/lecture-01-linear-models.json",
  2: "./lectures/lecture-02-gradient-descent.json",
  3: "./lectures/lecture-03-regularization.json"
};

const lectureCache = new Map();
let currentSelectionId = 0;
let activeStream = null;
let lastRequest = null;
let renderedMessageCount = 0;

const dependenciesReady =
  typeof window.marked !== "undefined" &&
  typeof window.katex !== "undefined" &&
  typeof window.renderMathInElement !== "undefined";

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
    throw new Error(`Could not identify the lecture week from "${lectureName}".`);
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

  const roleLabel = document.createElement("p");
  roleLabel.className = "mb-2 text-xs font-bold uppercase tracking-[0.13em]";

  if (isTutor) {
    roleLabel.classList.add("text-navy");
    roleLabel.textContent = "Scholera Tutor";
  } else {
    roleLabel.classList.add("text-slate-500");
    roleLabel.textContent = "You";
  }

  contentWrapper.append(roleLabel);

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

function appendCitations(contentWrapper, citations) {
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
  contentWrapper.append(citationArea);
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

  const roleLabel = document.createElement("p");
  roleLabel.className =
    "mb-2 text-xs font-bold uppercase tracking-[0.13em] text-navy";
  roleLabel.textContent = "Scholera Tutor";

  const streamText = document.createElement("div");
  streamText.className = "streaming-text";
  streamText.textContent = "";

  const streamState = document.createElement("p");
  streamState.className = "mt-3 text-xs font-medium text-slate-500";
  streamState.textContent = "Generating response…";

  contentWrapper.append(roleLabel, streamText, streamState);
  article.append(avatar, contentWrapper);

  return {
    article,
    contentWrapper,
    streamText,
    streamState
  };
}

function updateMessageCount() {
  messageCount.textContent = `${renderedMessageCount} messages`;
}

function scrollChatToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function createInspectorLoading(lecture, slideNumber) {
  const wrapper = document.createElement("div");
  wrapper.className = "space-y-4";

  const label = document.createElement("p");
  label.className = "text-xs font-bold uppercase tracking-[0.16em] text-navy";
  label.textContent = "Loading source";

  const title = document.createElement("h3");
  title.className = "text-lg font-bold";
  title.textContent = `${getShortLectureName(lecture)} · Slide ${slideNumber}`;

  const message = document.createElement("div");
  message.className =
    "rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-muted";
  message.textContent = "Fetching the original lecture slide…";

  wrapper.append(label, title, message);
  return wrapper;
}

function createInspectorError(error) {
  const wrapper = document.createElement("div");
  wrapper.className =
    "rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800";
  wrapper.textContent =
    "This course source could not load. Confirm that Live Server is running and the lecture JSON files are inside the lectures folder.";

  console.error(error);
  return wrapper;
}

function createSlideInspector(lecture, slide) {
  const wrapper = document.createElement("div");
  wrapper.className = "space-y-5";

  const sourceLabel = document.createElement("p");
  sourceLabel.className =
    "text-xs font-bold uppercase tracking-[0.16em] text-navy";
  sourceLabel.textContent = `Week ${lecture.week} · Slide ${slide.slide_number}`;

  const title = document.createElement("h3");
  title.className = "text-xl font-bold leading-tight text-ink";
  title.textContent = slide.title;

  const lectureName = document.createElement("p");
  lectureName.className = "text-sm text-muted";
  lectureName.textContent = lecture.title;

  const sourceHeader = document.createElement("div");
  sourceHeader.append(sourceLabel, title, lectureName);
  wrapper.append(sourceHeader);

  if (slide.bullets?.length) {
    const section = document.createElement("section");
    const heading = document.createElement("p");
    heading.className =
      "text-xs font-bold uppercase tracking-[0.16em] text-muted";
    heading.textContent = "Key points";

    const list = document.createElement("ul");
    list.className =
      "slide-bullet-list mt-3 space-y-3 text-sm leading-6 text-slate-700";

    slide.bullets.forEach((bullet) => {
      const item = document.createElement("li");
      item.textContent = bullet;
      list.append(item);
    });

    section.append(heading, list);
    wrapper.append(section);
  }

  if (slide.formulas?.length) {
    const section = document.createElement("section");
    section.className = "rounded-2xl bg-slate-50 p-4";

    const heading = document.createElement("p");
    heading.className =
      "text-xs font-bold uppercase tracking-[0.16em] text-navy";
    heading.textContent = "Formulae";
    section.append(heading);

    slide.formulas.forEach((formula) => {
      const formulaElement = document.createElement("div");
      formulaElement.className = "slide-formula";
      formulaElement.textContent = `$$${formula}$$`;
      section.append(formulaElement);
    });

    renderMath(section);
    wrapper.append(section);
  }

  if (slide.figure?.description) {
    const section = document.createElement("section");
    section.className =
      "rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4";

    const heading = document.createElement("p");
    heading.className =
      "text-xs font-bold uppercase tracking-[0.16em] text-navy";
    heading.textContent = "Figure description";

    const description = document.createElement("p");
    description.className = "mt-2 text-sm leading-6 text-slate-700";
    description.textContent = slide.figure.description;

    section.append(heading, description);
    wrapper.append(section);
  }

  if (slide.notes) {
    const section = document.createElement("section");
    section.className =
      "rounded-2xl border border-amber-100 bg-amber-50 p-4";

    const heading = document.createElement("p");
    heading.className =
      "text-xs font-bold uppercase tracking-[0.16em] text-amber-800";
    heading.textContent = "Speaker notes";

    const notes = document.createElement("p");
    notes.className = "mt-2 text-sm leading-6 text-slate-700";
    notes.textContent = slide.notes;

    section.append(heading, notes);
    wrapper.append(section);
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

async function getLecture(week) {
  if (lectureCache.has(week)) {
    return lectureCache.get(week);
  }

  const response = await fetch(lectureFiles[week]);

  if (!response.ok) {
    throw new Error(`Lecture data could not load (${response.status}).`);
  }

  const lecture = await response.json();
  lectureCache.set(week, lecture);
  return lecture;
}

async function showCitationSource(lectureName, slideNumber) {
  const selectionId = ++currentSelectionId;

  mobileInspectorTitle.textContent = `${getShortLectureName(
    lectureName
  )} · Slide ${slideNumber}`;

  renderInspectorContent(createInspectorLoading(lectureName, slideNumber));

  try {
    const lecture = await getLecture(getLectureWeek(lectureName));
    const slide = lecture.slides.find(
      (item) => item.slide_number === Number(slideNumber)
    );

    if (!slide) {
      throw new Error(`Slide ${slideNumber} was not found.`);
    }

    if (selectionId !== currentSelectionId) {
      return;
    }

    mobileInspectorTitle.textContent = `Slide ${slide.slide_number}: ${slide.title}`;
    renderInspectorContent(createSlideInspector(lecture, slide));
    appStatus.textContent = `Viewing Week ${lecture.week}, Slide ${slide.slide_number}`;
  } catch (error) {
    if (selectionId !== currentSelectionId) {
      return;
    }

    renderInspectorContent(createInspectorError(error));
    appStatus.textContent = "Source unavailable";
  }
}

function setComposerState(isStreaming) {
  chatInput.disabled = isStreaming;
  sendButton.disabled = isStreaming || !chatInput.value.trim();
  stopButton.classList.toggle("hidden", !isStreaming);
  scenarioSelect.disabled = isStreaming;
}

function findScenarioId(prompt) {
  const normalisedPrompt = prompt.trim().toLowerCase();
  const exactMatch = listScenarios().find(
    (scenario) => scenario.prompt.toLowerCase() === normalisedPrompt
  );

  return exactMatch?.id || "plain";
}

function appendRetryBanner(request) {
  const banner = document.createElement("div");
  banner.className =
    "retry-banner rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900";
  banner.innerHTML = `
    <p class="font-semibold">The response stream was interrupted.</p>
    <p class="mt-1 text-rose-800">Your question is still here. You can retry the same local response.</p>
    <button class="retry-button mt-3 rounded-xl bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-800" type="button">
      Retry response
    </button>
  `;

  banner.querySelector(".retry-button").addEventListener("click", () => {
    banner.remove();
    startTutorStream(request.prompt, request.scenarioId, false);
  });

  chatMessages.append(banner);
  scrollChatToBottom();
}

function completeStreamMessage(streamMessage, content, citations) {
  streamMessage.streamText.replaceWith(renderMarkdown(content));
  streamMessage.streamState.remove();

  if (citations.length) {
    appendCitations(streamMessage.contentWrapper, citations);
  }

  renderedMessageCount += 1;
  updateMessageCount();
}

function stopActiveStream() {
  if (!activeStream) {
    return;
  }

  const stream = activeStream;
  stream.controller.abort();
  stream.finished = true;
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

  const scenario = getScenario(scenarioId);
  lastRequest = { prompt, scenarioId };

  if (appendUserMessage) {
    chatMessages.append(
      createMessageElement({
        role: "user",
        content: prompt
      })
    );

    renderedMessageCount += 1;
    updateMessageCount();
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
      streamMessage.streamState.textContent = "Generating response…";
      scrollChatToBottom();
    }

    if (stream.finished || controller.signal.aborted) {
      return;
    }

    clearTimeout(stream.slowTimer);
    streamNotice.classList.add("hidden");
    completeStreamMessage(streamMessage, content, scenario.citations);
    appStatus.textContent = "Response complete";
  } catch (error) {
    if (stream.finished || controller.signal.aborted) {
      return;
    }

    clearTimeout(stream.slowTimer);
    streamNotice.classList.add("hidden");

    streamMessage.streamState.textContent = "Connection interrupted.";
    streamMessage.streamText.classList.remove("streaming-text");
    streamMessage.streamText.classList.add("partial-stream-text");

    appendRetryBanner(lastRequest);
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

function populateScenarioSelect() {
  listScenarios().forEach((scenario) => {
    const option = document.createElement("option");
    option.value = scenario.id;
    option.textContent = scenario.id.replaceAll("-", " ");
    scenarioSelect.append(option);
  });
}

async function loadConversation() {
  if (!dependenciesReady) {
    throw new Error("Marked.js or KaTeX failed to load.");
  }

  const response = await fetch("./conversation.json");

  if (!response.ok) {
    throw new Error(`Conversation could not load (${response.status}).`);
  }

  return response.json();
}

function renderConversation(conversation) {
  const { course, student, messages } = conversation;

  document.title = `${course.title} | The Revision Canvas`;
  courseTitle.textContent = course.title;
  courseMeta.textContent = `${course.code} · ${course.instructor}`;
  studentGreeting.textContent = `A focused revision session for ${student.name}.`;

  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  messages.forEach((message) => {
    chatMessages.append(createMessageElement(message));
  });

  renderedMessageCount = messages.length;
  updateMessageCount();
  appStatus.textContent = "Conversation loaded";
  setComposerState(false);
}

function renderConversationError(error) {
  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  const errorBox = document.createElement("div");
  errorBox.className =
    "rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800";
  errorBox.textContent =
    "The conversation could not load. Start the project through Live Server, then refresh the page.";

  chatMessages.append(errorBox);
  appStatus.textContent = "Could not load data";
  console.error(error);
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const prompt = chatInput.value.trim();

  if (!prompt || activeStream) {
    return;
  }

  const selectedScenario = scenarioSelect.value;
  const scenarioId = selectedScenario || findScenarioId(prompt);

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

  const scenario = getScenario(scenarioSelect.value);
  chatInput.value = scenario.prompt;
  chatInput.focus();
  setComposerState(false);
});

stopButton.addEventListener("click", stopActiveStream);
openInspectorButton.addEventListener("click", openMobileInspector);
closeInspectorButton.addEventListener("click", closeMobileInspector);
drawerBackdrop.addEventListener("click", closeMobileInspector);

chatMessages.addEventListener("click", (event) => {
  const citationButton = event.target.closest(".citation-badge");

  if (!citationButton) {
    return;
  }

  showCitationSource(citationButton.dataset.lecture, citationButton.dataset.slide);

  if (window.innerWidth < 1024) {
    openMobileInspector();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !mobileInspector.classList.contains("hidden")) {
    closeMobileInspector();
  }
});

populateScenarioSelect();
loadConversation().then(renderConversation).catch(renderConversationError);