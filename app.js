const chatMessages = document.querySelector("#chat-messages");
const appStatus = document.querySelector("#app-status");
const courseTitle = document.querySelector("#course-title");
const courseMeta = document.querySelector("#course-meta");
const studentGreeting = document.querySelector("#student-greeting");
const messageCount = document.querySelector("#message-count");

const inspectorKicker = document.querySelector("#inspector-kicker");
const inspectorTitle = document.querySelector("#inspector-title");
const inspectorDescription = document.querySelector("#inspector-description");

const mobileInspector = document.querySelector("#mobile-inspector");
const mobileInspectorTitle = document.querySelector("#mobile-inspector-title");
const mobileInspectorDescription = document.querySelector(
  "#mobile-inspector-description"
);

const openInspectorButton = document.querySelector("#open-inspector-button");
const closeInspectorButton = document.querySelector("#close-inspector-button");
const drawerBackdrop = document.querySelector("#drawer-backdrop");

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

function citationLabel(citation) {
  return `${getShortLectureName(citation.lecture)} · Slide ${citation.slide}`;
}

function renderMarkdown(content) {
  const contentElement = document.createElement("div");
  contentElement.className = "message-markdown";

  // Conversation data is local, provided course material.
  contentElement.innerHTML = window.marked.parse(content, {
    breaks: true,
    gfm: true
  });

  window.renderMathInElement(contentElement, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false }
    ],
    throwOnError: false
  });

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
    avatar.className = "mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-bold text-white";
    avatar.textContent = "S";
    avatar.setAttribute("aria-label", "Scholera tutor");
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
    const citationArea = document.createElement("div");
    citationArea.className = "mt-5 border-t border-slate-200 pt-3";

    const citationLabelElement = document.createElement("p");
    citationLabelElement.className =
      "mb-2 text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500";
    citationLabelElement.textContent = "Course sources";
    citationArea.append(citationLabelElement);

    const citationList = document.createElement("div");
    citationList.className = "flex flex-wrap gap-2";

    message.citations.forEach((citation) => {
      citationList.append(createCitationButton(citation));
    });

    citationArea.append(citationList);
    contentWrapper.append(citationArea);
  }

  article.append(contentWrapper);
  return article;
}

function updateInspector(lecture, slide) {
  const selectedText = `${getShortLectureName(lecture)}, Slide ${slide}`;
  const description =
    "Source selected. In Phase 3, this panel will fetch and display the exact slide content, speaker notes, and equations.";

  inspectorKicker.textContent = "Selected source";
  inspectorTitle.textContent = selectedText;
  inspectorDescription.textContent = description;

  mobileInspectorTitle.textContent = selectedText;
  mobileInspectorDescription.textContent = description;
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

function handleCitationClick(event) {
  const citationButton = event.target.closest(".citation-badge");

  if (!citationButton) {
    return;
  }

  updateInspector(citationButton.dataset.lecture, citationButton.dataset.slide);

  if (window.innerWidth < 1024) {
    openMobileInspector();
  }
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
  messageCount.textContent = `${messages.length} messages`;

  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  messages.forEach((message) => {
    chatMessages.append(createMessageElement(message));
  });

  appStatus.textContent = "Conversation loaded";
}

function renderError(error) {
  chatMessages.innerHTML = "";
  chatMessages.setAttribute("aria-busy", "false");

  const errorBox = document.createElement("div");
  errorBox.className =
    "rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800";
  errorBox.textContent =
    "The conversation could not load. Start this project through Live Server or another local server, then refresh the page.";

  chatMessages.append(errorBox);
  appStatus.textContent = "Could not load data";
  console.error(error);
}

openInspectorButton.addEventListener("click", openMobileInspector);
closeInspectorButton.addEventListener("click", closeMobileInspector);
drawerBackdrop.addEventListener("click", closeMobileInspector);
chatMessages.addEventListener("click", handleCitationClick);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !mobileInspector.classList.contains("hidden")) {
    closeMobileInspector();
  }
});

loadConversation().then(renderConversation).catch(renderError);