import { byId, element, fillChips, pad, plainDashes } from "./dom.js";
import { shortName } from "./labels.js";
import { formatTime } from "../sim/timing.js";

const SIDE_STACK_LIMIT = 6;
const PREVIOUS_KEYS = new Set(["ArrowLeft", "BracketLeft"]);
const NEXT_KEYS = new Set(["ArrowRight", "BracketRight"]);
const RESULTS_STYLE = "results";

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function jobsByProject(resume) {
  const jobs = new Map();
  for (const job of resume.experience || [])
    for (const project of job.projects || [job.project || { name: job.company }]) jobs.set(project.name, { job, project });
  return jobs;
}

function externalLink(className, url, text) {
  const link = element("a", className, `${text} ↗`);
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function bulletList(items, className) {
  const list = element("ul", `project-bullets ${className}`);
  list.append(...items.map((item) => element("li", "", plainDashes(item))));
  return list;
}

function sectionNodes(subsections, description) {
  const titled = subsections.filter((subsection) => subsection.title);
  if (!titled.length) {
    const items = subsections.flatMap((subsection) => subsection.items || []);
    return [bulletList(items[0] === description ? items.slice(1) : items, "project-actions")];
  }
  const results = titled.filter((subsection) => subsection.style === RESULTS_STYLE);
  const others = titled.filter((subsection) => subsection.style !== RESULTS_STYLE);
  return [...results, ...others].map((subsection) => {
    const section = element("section", "project-section");
    const style = subsection.style === RESULTS_STYLE ? "project-results" : "project-actions";
    section.append(element("h3", "label label-yellow", subsection.title), bulletList(subsection.items || [], style));
    return section;
  });
}

function stepLabel(button, sight, direction) {
  button.hidden = !sight;
  if (!sight) return;
  const [first, ...rest] = shortName(sight).split(" ");
  const name = element("span", "project-step-name", first);
  if (rest.length) name.append(element("span", "project-step-rest", ` ${rest.join(" ")}`));
  const number = element("span", "project-step-number", pad(sight.index + 1));
  const arrow = element("span", "project-step-arrow", direction < 0 ? "‹" : "›");
  button.replaceChildren(...(direction < 0 ? [arrow, number, name] : [number, name, arrow]));
  button.setAttribute("aria-label", `${direction < 0 ? "Previous" : "Next"} project: ${pad(sight.index + 1)} ${sight.name}`);
}

export function createProjectPanel({ landmarks, resume, timing, input, onClose, onNavigate }) {
  const panel = byId("project-panel");
  const jobs = jobsByProject(resume);
  const pips = landmarks.map((sight) => {
    const pip = element("li");
    pip.style.setProperty("--sight-color", sight.color);
    return pip;
  });
  const steps = { previous: byId("project-prev"), next: byId("project-next") };
  let current = null;
  let switching = false;
  byId("project-pips").replaceChildren(...pips);

  function fillHeader(sight) {
    byId("project-number").textContent = `${pad(sight.index + 1)}/${pad(landmarks.length)}`;
    byId("project-place").textContent = sight.label;
    byId("project-altitude").textContent = ` · ${Math.round(sight.elevation)} m`;
    pips.forEach((pip, index) => pip.classList.toggle("current", index === sight.index));
  }

  function fillCompany(job) {
    const companyUrl = safeUrl(job?.companyUrl);
    const company = job?.company ?? "";
    byId("project-company").replaceChildren(companyUrl ? externalLink("", companyUrl, company) : company);
  }

  function fillBody(sight, { job, project } = {}) {
    byId("project-title").textContent = sight.role;
    fillCompany(job);
    byId("project-period").textContent = plainDashes(sight.period);
    byId("project-terms").textContent = [job?.location, job?.type].filter(Boolean).join(" · ");
    byId("project-name").textContent = sight.name;
    byId("project-description").textContent = plainDashes(sight.description);
    const projectUrl = safeUrl(project?.url);
    const link = byId("project-link");
    link.hidden = !projectUrl;
    if (projectUrl) {
      link.href = projectUrl.href;
      link.textContent = `${projectUrl.hostname.replace(/^www\./, "")} ↗`;
    }
    fillChips(byId("project-stack"), sight.stack);
    fillChips(byId("project-side-stack"), sight.stack, SIDE_STACK_LIMIT);
    byId("project-sections").replaceChildren(...sectionNodes(sight.subsections, sight.description));
  }

  function fillClock(racing) {
    const time = formatTime(timing.elapsed);
    byId("clock-paused").hidden = !racing;
    byId("clock-paused-time").textContent = time;
    byId("project-note").textContent = `${racing ? `Clock paused at ${time}. ` : ""}Checkpoint saved ✓`;
  }

  function open(sight) {
    current = sight;
    panel.style.setProperty("--sight-color", sight.color);
    fillHeader(sight);
    fillBody(sight, jobs.get(sight.name));
    const racing = timing.status === "running";
    fillClock(racing);
    stepLabel(steps.previous, racing ? null : landmarks[sight.index - 1], -1);
    stepLabel(steps.next, racing ? null : landmarks[sight.index + 1], 1);
    panel.classList.toggle("switching", switching);
    panel.hidden = false;
    byId("project-scroll").scrollTop = 0;
  }

  function close() {
    panel.hidden = true;
    if (!switching) current = null;
  }

  function setVisited(visits) {
    pips.forEach((pip, index) => pip.classList.toggle("visited", visits.has(landmarks[index].id)));
  }

  function step(direction, focusTarget) {
    const target = current && landmarks[current.index + direction];
    if (!target || timing.status === "running") return;
    switching = true;
    try {
      onNavigate(target);
    } finally {
      switching = false;
    }
    const focus = focusTarget && !focusTarget.hidden ? focusTarget : byId("project-title");
    focus.focus({ preventScroll: true });
  }

  for (const id of ["close-project", "resume-driving"]) byId(id).addEventListener("click", () => onClose());
  steps.previous.addEventListener("click", () => step(-1, steps.previous));
  steps.next.addEventListener("click", () => step(1, steps.next));
  panel.addEventListener("keydown", (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || !input.isAction(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    input.dispatch(event.code);
  });
  window.addEventListener("keydown", (event) => {
    if (panel.hidden || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("dialog")) return;
    const direction = PREVIOUS_KEYS.has(event.code) ? -1 : NEXT_KEYS.has(event.code) ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    if (!event.repeat) step(direction);
  });

  return { element: panel, open, close, setVisited };
}
