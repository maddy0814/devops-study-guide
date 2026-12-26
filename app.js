/* DevOps Interview Study Guide: single-page app, works offline. */
(function () {
  "use strict";

  const G = window.GUIDE;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const main = $("#main");
  const sidebar = $("#sidebar");

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("dg_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("dg_" + k, JSON.stringify(v)); } catch (e) {} },
  };
  let learned = new Set(store.get("learned", []));
  let quiz = store.get("quiz", false);
  let theme = store.get("theme", window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  // ---------- data ----------
  const topics = G.topics;
  const topicById = Object.fromEntries(topics.map(t => [t.id, t]));
  const fileToTopic = {};
  topics.forEach(t => { fileToTopic[t.file.toLowerCase()] = t; fileToTopic[t.id.toLowerCase()] = t; });

  // flat page order for prev/next: overview then each non-group section
  const pages = [];
  topics.forEach(t => {
    if (t.intro) pages.push({ t, s: null });
    t.sections.forEach(s => { if (!s.group) pages.push({ t, s }); });
  });
  const questionPages = pages.filter(p => p.s);
  // A phone may still have the previous content.js cached after deployment.
  questionPages.forEach(({s}) => { if (!s.companies) s.companies = []; });
  const key = (t, s) => t.id + "::" + s.slug;
  const shortTitle = t => t.name;
  const guided = topics.flatMap(t => t.guide.map(({ slug, label }) => ({
    t, s: t.sections.find(s => s.slug === slug), label
  })));
  const stages = [...new Set(topics.map(t => t.stage))];
  const isLearned = p => learned.has(key(p.t, p.s));
  const guidedRoute = p => `#/learn/${p.t.id}/${p.s.slug}`;
  function resumeLesson() {
    const last = store.get("lastLesson", "");
    const i = guided.findIndex(p => key(p.t, p.s) === last);
    return guided.slice(Math.max(0, i)).find(p => !isLearned(p)) || guided.find(p => !isLearned(p));
  }
  function lessonLinks(t) {
    return dailyItems(t).map((p, i) =>
      `<a href="${guidedRoute(p)}">${isLearned(p) ? "✓" : i + 1 + "."} ${esc(p.label)}</a>`
    ).join('<span aria-hidden="true"> → </span>');
  }

  // ---------- markdown ----------
  marked.setOptions({ gfm: true, breaks: false });
  const LANG = { hcl: "ini", terraform: "ini", tf: "ini", sh: "bash", shell: "bash", ps1: "powershell", yml: "yaml", promql: "plaintext", kusto: "plaintext" };

  const CALLOUTS = [
    [/^in simple words/i, "c-simple"],
    [/^(why it exists|why they ask)/i, "c-why"],
    [/^connects to/i, "c-links"],
    [/^(how to answer|best answer|production answer)/i, "c-answer"],
    [/^(details|say while writing|points to say|key line|use case|what to monitor|concepts|bash concepts)/i, "c-details"],
  ];

  function renderMarkdown(md, ctx) {
    const wrap = document.createElement("div");
    wrap.className = "md";
    wrap.innerHTML = marked.parse(md);

    // Follow-ups stay readable as question + quoted answer in plain Markdown.
    $$(":scope > p", wrap).forEach(p => {
      const answer = p.nextElementSibling;
      if (p.firstElementChild?.tagName !== "STRONG" ||
          p.firstElementChild.textContent !== "Follow-up" || answer?.tagName !== "BLOCKQUOTE") return;
      const card = document.createElement("details");
      card.className = "practice";
      card.open = !quiz;
      const question = document.createElement("summary");
      p.firstElementChild.remove();
      question.append(...p.childNodes);
      p.replaceWith(card);
      card.append(question, answer);
    });

    // diagrams
    $$("pre > code.language-mermaid", wrap).forEach((code,i) => {
      const div = document.createElement("div");
      div.className = "diagram";
      div.picture = ctx?.pictures?.[i];
      div.dataset.src = code.textContent;
      div.dataset.title = ctx && ctx.title ? ctx.title : "";
      code.parentElement.replaceWith(div);
    });

    // code highlighting + copy button
    $$("pre > code", wrap).forEach(code => {
      const m = /language-([\w-]+)/.exec(code.className || "");
      let lang = m ? m[1].toLowerCase() : "";
      lang = LANG[lang] || lang;
      try {
        if (lang && lang !== "plaintext" && hljs.getLanguage(lang)) hljs.highlightElement(code);
        else if (!lang) { /* leave plain */ }
      } catch (e) { /* ignore */ }
      const b = document.createElement("button");
      b.className = "copy-btn"; b.textContent = "Copy";
      b.onclick = ev => {
        ev.stopPropagation();
        navigator.clipboard && navigator.clipboard.writeText(code.textContent).then(() => { b.textContent = "Copied"; setTimeout(() => b.textContent = "Copy", 1200); });
      };
      code.parentElement.appendChild(b);
    });

    // tables scroll
    $$("table", wrap).forEach(tb => {
      const d = document.createElement("div"); d.className = "table-wrap";
      tb.replaceWith(d); d.appendChild(tb);
    });

    // callout cards
    $$(":scope > p", wrap).forEach(p => {
      const first = p.firstElementChild;
      if (!first || first.tagName !== "STRONG" || p.firstChild !== first) return;
      const label = first.textContent.trim();
      const hit = CALLOUTS.find(([rx]) => rx.test(label));
      if (!hit) return;
      const box = document.createElement("div");
      box.className = "callout " + hit[1];
      p.before(box);
      box.appendChild(p);
      // pull following list / quote into the card
      let n = box.nextElementSibling;
      if (hit[1] === "c-simple" && n?.firstElementChild?.textContent === "Real-world example") {
        box.appendChild(n);
        n = box.nextElementSibling;
      }
      while (n && ["UL", "OL", "BLOCKQUOTE"].includes(n.tagName)) {
        const next = n.nextElementSibling;
        box.appendChild(n);
        n = next;
      }
      if (hit[1] === "c-answer") {
        const reveal = document.createElement("button");
        reveal.className = "reveal-answer";
        reveal.type = "button";
        reveal.textContent = "Show answer";
        reveal.setAttribute("aria-expanded", "false");
        reveal.onclick = () => {
          const open = box.classList.toggle("revealed");
          reveal.setAttribute("aria-expanded", String(open));
          reveal.textContent = open ? "Hide answer" : "Show answer";
        };
        p.append(reveal);
      }
    });

    // Keep a longer spoken example available without showing two answers at once.
    $$(":scope > p", wrap).forEach(p => {
      const label = p.firstChild;
      if (label?.nodeName !== "STRONG" || label.textContent !== "More detail") return;
      const quote = p.nextElementSibling;
      const standalone = p.textContent.trim() === "More detail";
      if (standalone ? quote?.nodeName !== "BLOCKQUOTE" : !p.textContent.trim().endsWith('"')) return;
      const details = document.createElement("details");
      details.className = "follow-up";
      details.innerHTML = "<summary>More detail for follow-up questions</summary>";
      p.before(details);
      if (standalone) { details.append(quote); p.remove(); }
      else { label.remove(); details.append(p); }
    });

    // links between files
    $$("a[href]", wrap).forEach(a => {
      const href = a.getAttribute("href");
      if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener"; return; }
      const route = resolveLink(href, ctx && ctx.topic);
      if (route) a.setAttribute("href", route);
    });
    return wrap;
  }

  function resolveLink(href, curTopic) {
    if (href.startsWith("#/")) return href;
    if (href === "../site/practice.html") return "practice.html";
    const [path, anchor] = href.split("#");
    let t = curTopic;
    if (path) {
      const base = path.split("/").pop().toLowerCase();
      if (base === "27-definitions.md") return "#/definitions";
      if (base === "readme.md") return "#/home";
      t = fileToTopic[base] || fileToTopic[base.replace(/\.md$/, "")];
      if (!t) return null;
    }
    if (!t) return null;
    if (anchor) {
      const s = t.sections.find(x => x.slug === anchor.toLowerCase());
      if (s) return "#/t/" + t.id + "/" + s.slug;
    }
    return "#/t/" + t.id;
  }

  // Use a compact, page-specific reader. Keep examples, commands and diagrams intact.
  const references = {
    "PowerShell": "https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/write-host",
    "Git": "https://git-scm.com/docs/git-pull",
    "PR": "https://learn.microsoft.com/en-us/azure/devops/pipelines/yaml-schema/pr",
    "pipeline": "https://learn.microsoft.com/en-us/azure/devops/pipelines/process/pipeline-triggers",
    "Dockerfile": "https://docs.docker.com/reference/dockerfile/",
    "COPY": "https://docs.docker.com/build/building/multi-stage/",
    "ENTRYPOINT": "https://docs.docker.com/reference/dockerfile/",
    "CMD": "https://docs.docker.com/reference/dockerfile/",
    "USER": "https://docs.docker.com/reference/dockerfile/",
    "Docker": "https://docs.docker.com/engine/containers/run/",
    "state lock": "https://developer.hashicorp.com/terraform/language/state/locking",
    "terraform import": "https://developer.hashicorp.com/terraform/cli/commands/import",
    "backend": "https://developer.hashicorp.com/terraform/language/backend/s3",
    ".tfvars": "https://developer.hashicorp.com/terraform/language/values/variables",
    "AKS": "https://learn.microsoft.com/en-us/azure/aks/operator-best-practices-network",
    "NGINX": "https://learn.microsoft.com/en-us/azure/aks/app-routing",
    "ACR": "https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration",
    "Kubernetes Deployment": "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    "rolling update": "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    "RWO": "https://kubernetes.io/docs/concepts/storage/persistent-volumes/",
    "RWX": "https://kubernetes.io/docs/concepts/storage/persistent-volumes/",
    "PV": "https://kubernetes.io/docs/concepts/storage/persistent-volumes/",
    "PVC": "https://kubernetes.io/docs/concepts/storage/persistent-volumes/",
    "readiness probe": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "liveness probe": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "readiness": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "liveness": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "startup probe": "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "taint": "https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/",
    "toleration": "https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/",
    "node failure": "https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/",
    "NACL": "https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html",
    "SCP": "https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html",
    "SQS": "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html",
    "CNI": "https://learn.microsoft.com/en-us/azure/aks/azure-cni-overlay",
    "Istio": "https://istio.io/latest/docs/tasks/security/authorization/authz-custom/",
    "DORA": "https://dora.dev/guides/dora-metrics-four-keys/",
    "Helm": "https://helm.sh/docs/helm/helm_upgrade/",
    "EKS": "https://docs.aws.amazon.com/eks/latest/userguide/access-entries.html",
    "HPA": "https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/",
    "Ingress": "https://kubernetes.io/docs/concepts/services-networking/ingress/",
    "Private Link": "https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview",
    "private DNS": "https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns-integration",
    "Conditional Access": "https://learn.microsoft.com/en-us/entra/identity/conditional-access/overview",
    "subnet": "https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access",
    "NSG": "https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview",
    "LRS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy",
    "ZRS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy",
    "GRS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy",
    "GZRS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy",
    "RA-GRS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy",
    "agent": "https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/linux-agent",
    "RRF": "https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking",
    "hybrid search": "https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking",
    "vector index": "https://learn.microsoft.com/en-us/azure/search/vector-search-ranking",
    "cosine similarity": "https://learn.microsoft.com/en-us/azure/search/vector-search-ranking",
    "TPM": "https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/quota",
    "RPM": "https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/quota",
    "RAG": "https://learn.microsoft.com/en-us/azure/search/retrieval-augmented-generation-overview",
    "SAS": "https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview",
    "CSA": "https://www.fda.gov/regulatory-information/search-fda-guidance-documents/computer-software-assurance-production-and-quality-management-system-software",
    "OWASP DC": "https://owasp.org/www-project-dependency-check/",
    "system-assigned": "https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview",
    "user-assigned": "https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview",
    "AcrPush": "https://learn.microsoft.com/en-us/azure/container-registry/container-registry-rbac-abac-repository-permissions",
    "GitHub Actions": "https://docs.github.com/en/actions/reference/security/secure-use",
    "NetworkPolicy": "https://kubernetes.io/docs/concepts/services-networking/network-policies/",
    "PDB": "https://kubernetes.io/docs/concepts/workloads/pods/disruptions/",
    DaemonSet: "https://kubernetes.io/docs/concepts/workloads/controllers/daemonset/",
    StatefulSet: "https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/",
    "node affinity": "https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/",
    "managed identity": "https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview",
    "service principal": "https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview",
    AcrPull: "https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration",
    PE: "https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy"
  };
  function lessonText(key) {
    const item = G.lessons[key];
    return `<b>${esc(key)}</b>${item.full ? " · " + esc(item.full) : ""}
      <p>${esc(item.what)}</p>
      <p><strong>How it works</strong> ${esc(item.how)}</p>
      <strong>Why it matters</strong> ${esc(item.why)}
      ${item.example ? `<p><strong>In practice</strong> ${esc(item.example)}</p>` : ""}
      ${references[key] ? `<a href="${references[key]}" target="_blank" rel="noopener noreferrer">Official documentation ↗</a>` : ""}`;
  }

  function wordGuide(s, text) {
    const hits = s.terms.filter(k=> G.lessons[k].aliases.some(a =>
      new RegExp("(?<!\\w)" + a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?!\\w)", /^[A-Z0-9]+$/.test(a) ? "" : "i").test(text)));
    if (!hits.length) return "";
    return `<details class="quick-terms"><summary>Terms in this answer (${hits.length})</summary>
      ${hits.map(k=>`<article>${lessonText(k)}</article>`).join("")}</details>`;
  }
  function addLessons(wrap, keys) {
    if (!keys || !keys.length) return;
    const panel = document.createElement("section");
    panel.className = "lessons";
    const sorted = [...keys].sort((a, b) => a.localeCompare(b));
    const abbreviations = sorted.filter(k => G.lessons[k].full && G.lessons[k].full !== k);
    panel.innerHTML = (abbreviations.length ? `<details class="expansions"><summary>Abbreviations and full forms (${abbreviations.length})</summary>
      ${abbreviations.map(k=>`<button type="button" data-key="${esc(k)}"><b>${esc(k)}</b> · ${esc(G.lessons[k].full)}</button>`).join("")}</details>` : "") + `<label>Terms on this page (${keys.length})
      <select>${sorted.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join("")}</select></label>
      <div aria-live="polite"></div>`;
    const select = $("select", panel);
    select.value = keys[0];
    select.onchange = () => { $("div", panel).innerHTML = lessonText(select.value); };
    $$("[data-key]",panel).forEach(b=>b.onclick=()=>{
      select.value=b.dataset.key; select.onchange(); $(".expansions",panel).open=false;
      select.focus();
    });
    select.onchange();

    // Underline just the first occurrence. A native dialog returns focus to the
    // word on close, so readers don't lose their place in a long answer.
    const dialog = document.createElement("dialog");
    dialog.className = "term-dialog";
    dialog.innerHTML = '<form method="dialog"><button>Close</button></form><div></div>';
    const aliases = new Map();
    keys.forEach(k => {
      const names = G.lessons[k].aliases;
      names.forEach(a => aliases.set(a.toLowerCase(), k));
      if (k === "Computer System Validation") aliases.set("csv", k);
      if (k === "ARM processor") aliases.set("arm", k);
    });
    const pattern = [...aliases.keys()].sort((a,b) => b.length - a.length)
      .map(a => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const rx = new RegExp("(?<!\\w)(?:" + pattern + ")(?!\\w)", "gi");
    const seen = new Set();
    const walker = document.createTreeWalker(wrap, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!el.closest("a,pre,code,button,summary,.diagram,.c-links,h2,h3,h4")) nodes.push(walker.currentNode);
    }
    for (const node of nodes) {
      const value = node.data;
      const fragment = document.createDocumentFragment();
      let start = 0;
      for (const m of value.matchAll(rx)) {
        const k = aliases.get(m[0].toLowerCase());
        if (seen.has(k) || (k === k.toUpperCase() && m[0].length <= 5 && !G.lessons[k].aliases.includes(m[0]))) continue;
        seen.add(k);
        const button = document.createElement("button");
        button.className = "term";
        button.textContent = m[0];
        button.setAttribute("aria-haspopup", "dialog");
        button.onclick = () => {
          dialog.setAttribute("aria-label", k);
          $("div", dialog).innerHTML = lessonText(k);
          dialog.showModal();
        };
        fragment.append(value.slice(start, m.index), button);
        start = m.index + m[0].length;
        // Keep punctuation beside the inline definition button on narrow screens.
        if (/^[.,?!:]/.test(value.slice(start))) {
          const inline = document.createElement("span");
          inline.className = "term-pair";
          inline.append(button, value[start++]);
          fragment.append(inline);
        }
      }
      if (start) { fragment.append(value.slice(start)); node.replaceWith(fragment); }
    }
    const lead = $(".c-simple", wrap);
    const answer = $(".c-answer", wrap);
    if (answer && lead) answer.after(panel);
    else if (lead && lead === wrap.firstElementChild) lead.after(panel);
    else wrap.prepend(panel);
    wrap.append(dialog);
  }

  // ---------- mermaid ----------
  function initMermaid() {
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === "dark" ? "dark" : "default",
      securityLevel: "strict",
      flowchart: { htmlLabels: true, curve: "linear", useMaxWidth: true, nodeSpacing: 45, rankSpacing: 55 },
      sequence: { useMaxWidth: true },
      fontFamily: "-apple-system, Segoe UI, Roboto, Arial, sans-serif",
    });
  }
  // The inline picture is a readable, labelled sequence at any screen width.
  // Keep the detailed topology optional and render it only when requested.
  const drawings = [
    [/identity|auth|trust|policy|protect|permission|certif|sign|security|TLS|approv|check access/i,"M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6Z M8 12l3 3 5-6"],
    [/database|data|state|stor|volume|registry|index|package|etcd|record|artifact/i,"M3 6a9 4 0 1 0 18 0a9 4 0 1 0-18 0 M3 6v12a9 4 0 0 0 18 0V6 M3 12a9 4 0 0 0 18 0"],
    [/client|customer|person|employee|user|browser|you|caller/i,"M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0 M4 21v-2a8 6 0 0 1 16 0v2Z"],
    [/test|verify|observ|monitor|feedback|metric|log|result|check|alert|budget|probe|detect|traces|evaluat/i,"M2 13h5l3-9 4 16 3-10 2 3h3"],
    [/node|worker|agent|runtime|pod|compute|host|app|server|backend|cluster/i,"M3 3h18v7H3z M3 14h18v7H3z M6 6.5h2m-2 11h2"],
    [/git|source|build|template|config|manifest|code|develop|input|repo|yaml/i,"m7 6-5 6 5 6 M17 6l5 6-5 6 M14 3l-4 18"],
    [/ready|decision|finish|recover|reply|response|completion|outcome/i,"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l3 3 7-7"],
    [/.*/,"M9 2h6v6H9z M2 16h6v6H2z M16 16h6v6h-6z M12 8v4H5v4m7-4h7v4"]
  ];
  function illustrate(d, picture) {
    if (!picture) return;
    const [title, steps] = picture;
    const choices = /^(Two |Three |Which|Choose|Ways|Compare|When Terraform|Who |Inside a cluster|Separate )/.test(title);
    const frame = document.createElement("section");
    frame.className = "walk" + (choices ? " compare-paths" : "");
    frame.innerHTML = `<h3>${esc(title)}</h3><ol>${steps.map(([name,help],j)=>{
      const icon = drawings.find(([test])=>test.test(name))[1];
      return `<li><span class="walk-symbol"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${icon}"/></svg></span>
        <div><strong>${choices ? "" : (j+1)+". "}${esc(name)}</strong><div>${esc(help)}</div></div></li>`;
    }).join("")}</ol><details class="original-map"><summary>View detailed diagram</summary></details>`;
    d.before(frame);
    const details = $("details", frame);
    details.append(d);
    if (d.description) details.append(d.description);
    details.ontoggle = () => { if (details.open) drawMap(d); };
  }

  let diagramSeq = 0;
  async function drawMap(d) {
    if (d.dataset.done) return;
    d.dataset.done = "1";
    try {
      const {svg} = await mermaid.render("mmd" + (++diagramSeq), d.dataset.src);
      d.innerHTML = svg + '<span class="hint">Tap to enlarge</span>';
      d.tabIndex = 0;
      d.setAttribute("role", "button");
      d.setAttribute("aria-label","Enlarge diagram for "+d.dataset.title);
      d.onclick = () => openModal(d);
      d.onkeydown = e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(d); }
      };
    } catch (e) {
      d.classList.add("err");
      d.textContent = "Diagram failed to draw: " + e.message;
    }
  }
  async function renderDiagrams(root) {
    for (const d of $$(".diagram",root)) {
      if (d.picture) illustrate(d, d.picture);
      else await drawMap(d);
    }
  }

  // ---------- modal (diagram zoom) ----------
  let zoom = 1, diagramTrigger = null;
  function openModal(d) {
    const svg = $("svg", d);
    if (!svg) return;
    $("#modalTitle").textContent = d.dataset.title || "Diagram";
    const body = $("#modalBody");
    body.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "zoomwrap";
    const clone = svg.cloneNode(true);
    clone.removeAttribute("style");
    const vb = (clone.getAttribute("viewBox") || "").split(/\s+/).map(Number);
    if (vb.length === 4) { clone.setAttribute("width", vb[2]); clone.setAttribute("height", vb[3]); wrap.dataset.w = vb[2]; wrap.dataset.h = vb[3]; }
    wrap.appendChild(clone);
    body.appendChild(wrap);
    $("#modal").hidden = false;
    diagramTrigger = d;
    $("#modalClose").focus();
    fitZoom();
  }
  function applyZoom() {
    const w = $("#modalBody .zoomwrap");
    if (!w) return;
    const svg = $("svg", w);
    svg.setAttribute("width", w.dataset.w * zoom);
    svg.setAttribute("height", w.dataset.h * zoom);
  }
  function fitZoom() {
    const w = $("#modalBody .zoomwrap");
    if (!w || !w.dataset.w) return;
    const b = $("#modalBody");
    zoom = Math.min((b.clientWidth - 48) / w.dataset.w, (b.clientHeight - 48) / w.dataset.h, 3);
    applyZoom();
  }
  function closeModal() {
    $("#modal").hidden = true;
    $("#modalBody").innerHTML = "";
    diagramTrigger?.focus({ preventScroll: true });
    diagramTrigger = null;
  }
  $("#modalClose").onclick = closeModal;
  $("#zoomIn").onclick = () => { zoom *= 1.25; applyZoom(); };
  $("#zoomOut").onclick = () => { zoom /= 1.25; applyZoom(); };
  $("#zoomReset").onclick = fitZoom;

  // ---------- sidebar ----------
  function topicCounts(t) {
    const qs = t.sections.filter(s => !s.group);
    return { done: qs.filter(s => learned.has(key(t, s))).length, total: qs.length };
  }

  function renderSidebar(cur) {
    const curT = cur && cur.t;
    let h = '<div class="nav-top">' +
      `<a href="#/home" class="${cur && cur.view === "home" ? "active" : ""}">🏠 Study path</a>` +
      toolsNav.map(([id, label]) => `<a href="#/${id}" class="${cur?.view === id ? "active" : ""}">${label}</a>`).join("") +
      '<a href="practice.html">🎙️ Timed interview practice</a>' +
      `<a href="#/gallery" class="${cur && cur.view === "gallery" ? "active" : ""}">🖼️ All diagrams</a>` +
      `<a href="#/random">🎲 Random question</a>` +
      "</div>";
    let stage;
    topics.forEach(t => {
      if (stage !== t.stage) {
        stage = t.stage;
        h += `<div class="nav-sep"></div><div class="nav-label">Stage ${esc(stage)}</div>`;
      }
      const c = topicCounts(t);
      const open = curT && curT.id === t.id;
      h += `<div class="topic ${open ? "open" : ""}"><a href="#/t/${t.id}"><span class="num">${t.step}</span><span class="t">${esc(shortTitle(t))}</span>` +
        (c.total ? `<span class="count ${c.done === c.total ? "full" : ""}">${c.done}/${c.total}</span>` : "") + "</a>";
      if (!open) { h += "</div>"; return; }
      h += '<ul class="qlist">';
      if (t.intro) h += `<li><a href="#/t/${t.id}" class="${open && !cur.s ? "active" : ""}"><span class="tick">◆</span><span>Overview${t.num ? " · File " + t.num : ""}</span></a></li>`;
      t.sections.forEach(s => {
        if (s.group) { h += `<li class="group">${esc(s.title)}</li>`; return; }
        const k = key(t, s);
        const active = open && cur.s && cur.s.slug === s.slug;
        const lesson = cur?.guided && guided.find(p => p.s === s);
        h += `<li><a href="${lesson ? guidedRoute(lesson) : route({t,s})}" class="${active ? "active" : ""} ${learned.has(k) ? "done" : ""}"><span class="tick">${learned.has(k) ? "✔" : "○"}</span><span>${esc(s.title)} <small class="quiet">· ${s.difficulty}</small></span></a></li>`;
      });
      h += "</ul></div>";
    });
    sidebar.innerHTML = h;
    const act = $(".qlist a.active", sidebar) || $(".topic.open", sidebar);
    if (act && act.scrollIntoView) act.scrollIntoView({ block: "nearest" });
    if (cur?.view === "home") sidebar.scrollTop = 0;
  }

  function renderProgress() {
    const total = questionPages.length;
    const done = questionPages.filter(p => learned.has(key(p.t, p.s))).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    $("#progressPill").innerHTML = `<span>${done}/${total} learned</span><span class="bar"><i style="width:${pct}%"></i></span>`;
  }

  // ---------- daily practice ----------
  const toolsNav = [
    ["top150", "Top 150 must-prepare questions"], ["interview", "Interviewer cross-questioning"],
    ["frequency", "Interview frequency"], ["plan", "30-day plan"], ["definitions", "27 · Definitions"], ["project", "Checkout simulation"], ["readiness", "Interview readiness"]
  ];
  const oralUrl = t => "practice.html?day=" + encodeURIComponent(t.id);
  const levelBadge = s => `<span class="badge level-${s.difficulty}">${s.difficulty}</span>`;
  const oralId = p => p.t.id + "/" + p.s.slug + "#oral";
  const dailyItems = t => guided.filter(p => p.t === t);
  const ratings = ["Missed", "Partial", "Confident"];
  const practiceScores = () => {
    try { return JSON.parse(localStorage.getItem("dgp_scores")) || {}; } catch { return {}; }
  };
  function toolsPage(view, title, html) {
    renderSidebar({ view });
    main.innerHTML = `<div class="content study-tools"><div class="crumb"><a href="#/home">Study path</a>
      ${toolsNav.filter(([id]) => id !== view).map(([id, label]) => ` · <a href="#/${id}">${label}</a>`).join("")}</div>
      <h1 class="page-title">${title}</h1>${html}</div>`;
  }
  // A lesson can cover two question groups with independent source counts.
  function records(s) {
    return (s.variants || [["",s.interviews,s.asks]]).map(([label,interviews,asks]) =>
      ({label, interviews, asks, repeats: interviews == null ? null : asks - interviews}));
  }

  function countLine(s) {
    if (!s.asks) return "Counts unavailable";
    return records(s).map(({label, interviews, asks, repeats}) =>
      (label ? label + " · " : "") + (interviews == null ? "" : interviews + (interviews === 1 ? " interview · " : " interviews · ")) +
      asks + (asks === 1 ? " ask" : " asks") + (repeats == null ? "" : " · " + repeats + (repeats === 1 ? " repeat" : " repeats"))
    ).join(" / ");
  }

  function companyLinks(s) {
    return s.companies.map(c => `<a href="#/frequency/${encodeURIComponent(c)}">${esc(c)}</a>`).join(", ");
  }

  function questionStats(t,s) {
    if (!s.asks && !s.companies.length) {
      const extra = [1,12,20,21,23,25,26,27,29,30].includes(t.step) || (t.step===24 && /^Q1[1-9]\.|^Q20\./.test(s.title));
      return `<p class="quiet">${extra ? "Study material · No recorded frequency" : "Interview counts and company names unavailable"} · <a href="#/frequency">Browse recorded questions</a></p>`;
    }
    return `<section class="question-stats">
      <a href="#/frequency"><strong>Interview frequency →</strong></a>
      ${records(s).map(r => `${r.label ? "<h3>" + esc(r.label) + "</h3>" : ""}
        <div class="count-grid"><div><b>${r.interviews ?? "—"}</b>Interviews</div>
        <div><b>${r.asks ?? "—"}</b>Total asks</div><div><b>${r.repeats ?? "—"}</b>Repeats</div></div>`).join("")}
      <span class="quiet">${s.interviews ? "Repeats are extra asks within the same interviews." : "A dash means the count was not recorded."}</span>
      <p><strong>Companies recorded for this lesson</strong><br>${companyLinks(s) || "Names unavailable"}</p>
      ${s.companies.length ? '<span class="quiet">Company examples may be incomplete. Counts cover the whole question group.</span>' : ""}
    </section>`;
  }

  function viewFrequency(company) {
    const pool = questionPages.filter(p => p.s.asks || p.s.companies.length);
    const companies = [...new Set(pool.flatMap(p => p.s.companies))].sort();
    const count = pool.filter(p => p.s.interviews).length;
    const options = items => items.map(([value,label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("");
    toolsPage("frequency","Interview frequency",`
      <p>${count} lessons have full counts. You can filter by ${companies.length} companies identified in the interview notes and questions. Some company names are missing.</p>
      <details class="work-panel"><summary>How to read the numbers</summary>
        <p>If interviewers asked a question 52 times in 32 different interviews, 20 asks were repeats within those interviews. Similar wordings are grouped together.</p>
        <p>The company filter shows lessons linked to that company. Counts still cover all companies. A dash means a count is unavailable. Related lessons can overlap, so adding their totals can double-count questions.</p>
      </details>
      <div class="lookup">
        <label>Company<select id="byCompany"><option value="">All companies</option>${options(companies.map(c=>[c,c]))}</select></label>
        <label>Topic<select id="byTopic"><option value="">All topics</option>${options(topics.filter(t=>pool.some(p=>p.t===t)).map(t=>[t.id,t.name]))}</select></label>
        <label>Sort by<select id="byCount"><option value="interviews">Most interviews</option><option value="asks">Most asks</option><option value="repeats">Most repeats</option></select></label>
        <label>Find a question<input type="search" id="byWords" placeholder="Try Kubernetes or Git"></label>
      </div>
      <p id="frequencyTotal" class="quiet" role="status"></p><div id="frequencyList"></div>`);
    const org=$("#byCompany"), topic=$("#byTopic"), order=$("#byCount"), words=$("#byWords");
    if (companies.includes(company)) org.value=company;
    function draw() {
      const q=words.value.trim().toLowerCase();
      const rows=pool.filter(({t,s})=>(!org.value || s.companies.includes(org.value)) && (!topic.value || t.id===topic.value)
        && (s.title+" "+t.name).toLowerCase().includes(q));
      const score=p=>Math.max(...records(p.s).map(r=>r[order.value] ?? -1));
      rows.sort((a,b)=>score(b)-score(a) || (b.s.asks||0)-(a.s.asks||0));
      $("#frequencyTotal").textContent=rows.length ? rows.length+(rows.length===1 ? " lesson" : " lessons")+" · Counts across all companies" : "No matching lessons. Try another topic or company.";
      const box=$("#frequencyList");
      box.innerHTML="";
      let start=0;
      function more(){
        const batch=rows.slice(start,start+30);
        box.insertAdjacentHTML("beforeend",batch.map(({t,s})=>`<article class="term-card">
          <small>${esc(t.name)}</small><h3><a href="${route({t,s})}">${esc(s.title)}</a></h3>
          <strong>${esc(countLine(s))}</strong><p>${companyLinks(s)||"Company names unavailable"}</p></article>`).join(""));
        start+=batch.length;
        if(start<rows.length){
          const btn=document.createElement("button"); btn.className="study-btn";btn.textContent="Show more questions";
          btn.onclick=()=>{btn.remove();more();};box.append(btn);
        }
      }
      more();
    }
    org.onchange=()=>{
      history.replaceState(null,"","#/frequency"+(org.value ? "/"+encodeURIComponent(org.value) : ""));
      draw();
    };
    for (const input of [topic,order,words]) input.oninput=draw;
    draw();
  }

  // Three spoken answers per lesson. Ratings here cover the entire conversation.
  const drills = questionPages.filter(p => p.s.drill).sort((a,b) => a.s.drill.number - b.s.drill.number);
  const setIndex = s => Math.floor((s.drill.number - 1) / 10);
  const drillKey = p => key(p.t, p.s);
  const selfCheck = store.get("topRatings", {});
  const rating = p => selfCheck[drillKey(p)] || "New";
  const drillUrl = p => "#/interview/" + p.s.drill.number;
  const pending = () => drills.find(p => rating(p) === "New") || drills.find(p => rating(p) === "Review");
  const drillStatus = () => {
    const ready = drills.filter(p => rating(p) === "Confident").length;
    const review = drills.filter(p => rating(p) === "Review").length;
    return `${ready} confident · ${review} to review · ${drills.length - ready - review} new`;
  };
  const drillFilters = {set:"", status:"", order:"study", query:""};

  function viewTop150() {
    const next = pending();
    const resume = drills.find(p => drillKey(p) === store.get("lastDrill",""));
    const total = drills.filter(p => p.s.interviews).length;
    const sets = G.drillSets || [];
    toolsPage("top150","Top 150 must-prepare questions",`
      <p>Work through 15 sets of 10 in study order. Each opening question leads to two interviewer follow-ups. Answer aloud, then compare all three answers.</p>
      <section class="work-panel">
        <div class="path-kicker">${drillStatus()}</div>
        <progress aria-label="Questions rated confident" max="150" value="${drills.filter(p=>rating(p)==="Confident").length}"></progress>
        <div class="path-actions">
          ${next ? `<a class="path-start-btn" href="${drillUrl(next)}">${next===drills[0] ? "Start" : "Continue"} with #${next.s.drill.number} →</a>` : "<strong>You’ve completed all 15 sets.</strong>"}
          ${resume && resume !== next ? `<a href="${drillUrl(resume)}">Revisit #${resume.s.drill.number}</a>` : ""}
        </div>
      </section>
      <details class="work-panel"><summary>How were these chosen?</summary>
        <p>We combined frequently asked topics with core skills and production scenarios, using one example for similar questions. Numbers show study order. Sort by interviews to prioritise frequent topics.</p>
        <p>${total} lessons have counts. Counts refer to the original question group across all companies. The new wording and follow-ups are practice examples. <a href="#/frequency">See the records</a>.</p>
        <p>Your Top 150 ratings stay in this browser, separate from timed practice scores.</p>
      </details>
      <div class="lookup">
        <label>Study set<select id="set"><option value="">All 15 sets</option>${sets.map((label,i)=>`<option value="${i}">${i+1}. ${esc(label)}</option>`).join("")}</select></label>
        <label>Progress<select id="status"><option value="">All questions</option><option>New</option><option>Review</option><option>Confident</option></select></label>
        <label>Sort by<select id="order"><option value="study">Study order</option><option value="frequency">Most interviews</option></select></label>
        <label>Search questions and follow-ups<input id="query" type="search" placeholder="Try Terraform or GPU"></label>
      </div>
      <div class="path-actions"><span role="status" id="matchTotal"></span><button class="drill-reset" id="clearDrills">Clear filters</button></div>
      <div id="drillList"></div>`);
    const fields = Object.keys(drillFilters);
    function draw() {
      const {set, status, order, query} = drillFilters;
      const words = query.trim().toLowerCase().split(/\s+/);
      const found = drills.filter(p => {
        const {s,t} = p;
        const text = [s.drill.question, ...s.drill.turns.flat(), t.name, s.title, sets[setIndex(s)]].join(" ").toLowerCase();
        return (!set || setIndex(s) === Number(set)) && (!status || status === rating(p)) && words.every(w => text.includes(w));
      });
      if (order === "frequency") {
        const score = p => Math.max(...records(p.s).map(r=>r.interviews || 0));
        found.sort((a,b) => score(b)-score(a) || (b.s.asks||0)-(a.s.asks||0));
      }
      $("#matchTotal").textContent = found.length ? found.length+" of 150" : "No matching questions";
      let prior = -1;
      $("#drillList").innerHTML = found.map(p => {
        const {s} = p, group = setIndex(s);
        const heading = order === "study" && prior !== group;
        prior = group;
        return `${heading ? `<h2>Set ${group+1} · ${esc(sets[group])}</h2>` : ""}
          <a class="drill-link" href="${drillUrl(p)}"><span class="drill-num">${s.drill.number}</span>
          <span>${esc(s.drill.question)}<small>${rating(p)} · ${s.interviews ? esc(countLine(s)) : "Practice topic · Counts unavailable"}</small></span><span aria-hidden="true">→</span></a>`;
      }).join("");
    }
    for (const field of fields) {
      const input = $("#"+field);
      input.value = drillFilters[field];
      input.oninput = () => { drillFilters[field] = input.value; draw(); };
    }
    $("#clearDrills").onclick = () => {
      for (const field of fields) $("#"+field).value = drillFilters[field] = field === "order" ? "study" : "";
      draw();
    };
    draw();
  }

  function viewInterview(number) {
    const p = number ? drills[Number(number)-1] :
      drills.find(x => drillKey(x) === store.get("lastDrill","") && rating(x) === "New") || pending() || drills[0];
    if (!p) { viewTop150(); return; }
    const {s} = p, d = s.drill, i = d.number-1;
    store.set("lastDrill",drillKey(p));
    const mainAnswer = s.body.split("\n\n")[2].split("\n").slice(1).map(line=>line.replace(/^> ?/,"")).join("\n");
    const answer = d.answer ? [d.answer, ...mainAnswer.split("\n\n").slice(1)].join("\n\n") : mainAnswer;
    const simple = s.body.match(/^\*\*In simple words:\*\* (.+)/m)?.[1];
    const example = s.body.match(/^\*\*Real-world example\*\* (.+)/m)?.[1];
    const turns = [[d.question,answer], ...d.turns];
    renderSidebar({view:"interview"});
    main.innerHTML = `<div class="content study-tools">
      <div class="crumb"><a href="#/top150">← Top 150</a> · Set ${setIndex(s)+1} · ${esc(G.drillSets[setIndex(s)])}</div>
      <h1 class="page-title">Interviewer cross-questioning</h1>
      <p class="quiet">Question ${d.number} of 150 · Practice conversation</p>
      <div id="spoken"></div>
      <section class="work-panel">
        <a href="${route(p)}">Read the full lesson and example →</a>
        <p class="quiet">${s.asks ? "Original lesson · "+esc(countLine(s)) : "No recorded counts for this lesson"}</p>
        ${s.companies.length ? `<div>Recorded examples · ${companyLinks(s)}</div>` : ""}
      </section>
      <nav class="path-actions">${i ? `<a href="${drillUrl(drills[i-1])}">← Previous question</a>` : ""}
        <a href="#/top150">All 150 questions</a>
        ${drills[i+1] ? `<a href="${drillUrl(drills[i+1])}">Next in study order →</a>` : ""}
      </nav></div>`;
    let step = 0;
    const box = $("#spoken");
    function show() {
      const [question, model] = turns[step];
      box.innerHTML = `<section class="work-panel spoken-card">
        <div class="path-kicker">Round ${step+1} of 3 · ${["Opening question","Follow-up","Final challenge"][step]}</div>
        <h2 id="spokenPrompt" tabindex="-1">${esc(question)}</h2>
        <p class="quiet">Answer aloud first. Use your own experience.</p>
        <button class="study-btn" id="reveal">Show sample answer</button>
        <div id="sample" hidden><strong>How to answer</strong><p>${esc(model)}</p>
        ${wordGuide(s,question+" "+model)}
        ${model.includes("[") ? "<small>Replace the brackets with real details from your work or a lab.</small>" : ""}
        ${!step && simple && example ? `<details><summary>In simple words and a real-world example</summary>
          <p>${esc(simple)}</p><p><strong>Example</strong> · ${esc(example.replaceAll("\x60",""))}</p></details>` : ""}</div>
        <div class="path-actions"><button class="study-btn" id="advance">${["Ask the follow-up","Ask the final challenge","Review all three answers"][step]} →</button>
        ${step ? '<button class="drill-reset" id="previousTurn">Previous round</button>' : ""}</div>
        </section>`;
      $("#reveal").onclick = () => {
        $("#sample").hidden = false;
        $("#reveal").hidden = true;
        $("#sample").setAttribute("tabindex","-1");
        $("#sample").focus();
      };
      $("#advance").onclick = () => { if (++step < 3) show(); else finish(); };
      if (step) $("#previousTurn").onclick = () => { step--; show(); };
      $("#spokenPrompt").focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    function finish() {
      box.innerHTML = `<section class="work-panel"><h2 tabindex="-1" id="debrief">Compare your answers</h2>
        ${turns.map(([q,a],j)=>`<div class="spoken-review"><strong>${j+1}. ${esc(q)}</strong><p>${esc(a)}</p></div>`).join("")}
        <h2>Could you explain all three?</h2>
        <p>Choose Review if you needed a hint. Choose Confident if you could explain each decision in your own words.</p>
        <div class="path-actions">${["Review","Confident"].map(v=>`<button class="study-btn" data-rate="${v}" aria-pressed="${rating(p)===v}">${v}</button>`).join("")}
        <button class="drill-reset" id="again">Try again</button></div>
        <p role="status" id="rated"></p><div id="continueDrill"></div></section>`;
      $("#again").onclick = () => { step=0; show(); };
      $$("[data-rate]",box).forEach(button => button.onclick = () => {
        selfCheck[drillKey(p)] = button.dataset.rate;
        store.set("topRatings",selfCheck);
        $$("[data-rate]",box).forEach(b=>b.setAttribute("aria-pressed",b===button));
        $("#rated").textContent = rating(p)+" · "+drillStatus();
        const next = drills.slice(i+1).find(x=>rating(x)==="New") || pending();
        $("#continueDrill").innerHTML = next && next!==p ? `<a href="${drillUrl(next)}">Continue with #${next.s.drill.number} →</a>` : '<a href="#/top150">Check your progress →</a>';
      });
      $("#debrief").focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    show();
  }

  function viewPlan(day) {
    const completed = new Set(store.get("days", []));
    const t = topics[Number(day)-1] || topics.find(t => !completed.has(t.id)) || topics[0];
    const scores = practiceScores();
    const review = [topics[t.step-2], topics[t.step-8]].filter(Boolean);
    const links = dailyItems(t).map(p => `<div class="daily-lesson"><a href="${guidedRoute(p)}">${esc(p.label)}</a>
      ${levelBadge(p.s)} ${isLearned(p) ? "✓ Learned" : ""}</div>`).join("");
    const later = topics[t.step];
    const slot = (time, name, body) => `<div class="slot"><span>${time}</span><div><strong>${name}</strong>${body}</div></div>`;
    toolsPage("plan", "30-day study plan", `
      <p>Allow 45 minutes per day. Pick up where you left off if you miss a day. Tick a day after you finish its exercise and spoken practice.</p>
      <div class="path-kicker">${completed.size} of ${topics.length} days complete</div>
      <nav class="days" aria-label="Choose a study day">${topics.map(d =>
        `<a href="#/plan/${d.step}" title="${esc(d.name)}" aria-label="Day ${d.step} · ${esc(d.name)}${completed.has(d.id) ? ", complete" : ""}"
        ${d === t ? 'aria-current="step"' : ""}>${completed.has(d.id) ? "✓ " : ""}${d.step}</a>`).join("")}</nav>
      <section class="work-panel"><h2>Day ${t.step} · ${esc(t.name)}</h2><p>${esc(t.why)}</p>
      ${slot("5 min", "Recall", review.length ? `<p>Close your notes and explain one idea from ${review.map(r =>
        `<a href="${guidedRoute(dailyItems(r)[0])}">day ${r.step} · ${esc(r.name)}</a>`).join(" and ")}. Check what you missed.</p>` :
        "<p>Imagine tapping Place order. Draw what you think happens before the shop displays an order number.</p>")}
      ${slot("20 min", "Study the two lessons", links)}
      ${slot("15 min", "Try it yourself", `<p>${esc(t.task)}</p>` +
        (t.step === 15 ? '<a href="#/project">Put it together in the checkout simulation →</a>' : ""))}
      ${slot("5 min", "Answer without notes", `<p>Give each answer in one minute. Compare your reasoning with the example, then rate yourself.</p>
        <a href="${oralUrl(t)}">Try both follow-ups →</a><p class="quiet">${dailyItems(t).map(p =>
          esc(p.label) + " · " + (ratings[scores[oralId(p)]?.s] || "Untried")).join(" / ")}</p>`)}
      <div class="path-actions"><button class="study-btn" id="finishDay" aria-pressed="${completed.has(t.id)}">${completed.has(t.id) ? "✓ Day complete · Undo" : "Mark day complete"}</button>
      ${t.step > 1 ? `<a href="#/plan/${t.step-1}">← Previous day</a>` : ""}
      ${later ? `<a href="#/plan/${later.step}">Day ${later.step} · ${esc(later.name)} →</a>` : '<a href="#/readiness">Review your progress →</a>'}</div></section>
      <details class="work-panel"><summary>All 30 days and exercises</summary><ol>${topics.map(d =>
        `<li><a href="#/plan/${d.step}">${esc(d.name)}</a> ${esc(d.task)}</li>`).join("")}</ol></details>`);
    $("#finishDay").onclick = () => {
      completed.has(t.id) ? completed.delete(t.id) : completed.add(t.id);
      store.set("days", [...completed]);
      viewPlan(t.step);
      $("#finishDay").focus({preventScroll:true});
    };
  }

  function viewReadiness() {
    const scores = practiceScores();
    const results = Object.entries(scores).filter(([id, x]) => topicById[id.split("/")[0]] && ratings[x?.s]);
    const oral = guided.filter(p => ratings[scores[oralId(p)]?.s]);
    const confident = oral.filter(p => scores[oralId(p)].s === 2).length;
    const due = results.filter(([,x]) => x.due <= Date.now()).length;
    const rows = topics.map(t => {
      const attempts = results.filter(([id]) => id.startsWith(t.id + "/")).map(([,x]) => x);
      const weak = attempts.filter(x => x.s < 2);
      const pct = attempts.length ? Math.round(100 * attempts.filter(x => x.s === 2).length / attempts.length) : null;
      return { t, attempts, weak, pct };
    }).sort((a,b) => (a.pct ?? 101) - (b.pct ?? 101) || b.weak.length - a.weak.length);
    const next = rows.find(r => r.weak.length)?.t || guided.find(p => !scores[oralId(p)])?.t;
    const stat = (value, label) => `<div><strong>${value}</strong>${label}</div>`;
    const project = store.get("simulation", {step:0});
    toolsPage("readiness", "Interview readiness", `
      <p>Use your latest self-ratings to choose what to repeat. Reading a lesson and explaining it without notes are tracked separately. These results cannot predict an interview outcome.</p>
      <div class="metrics">
        ${stat(store.get("days", []).length + "/30", "Days completed")}
        ${stat(guided.filter(isLearned).length + "/60", "Lessons learned")}
        ${stat(oral.length ? confident + "/" + oral.length : "Untried", "Confident without notes")}
        ${stat(due, "Reviews due")}
      </div>
      <section class="path-start"><h2>${due ? "Review due questions first" : next ? "Practise " + esc(next.name) : "Try a full mock interview"}</h2>
        <p>You tried ${oral.length} of 60 no-notes questions. ${oral.length-confident} need another attempt. ${results.filter(([,x]) => x.n > 1).length} questions across all practice modes have been repeated.</p>
        <div class="path-actions">${due ? '<a class="path-start-btn" href="practice.html?due">Repeat today →</a>' : ""}
        ${rows[0].weak.length ? `<a href="practice.html?retry=${encodeURIComponent(next.id)}">Retry missed and partial answers →</a>`
          : next ? `<a href="${oralUrl(next)}">Try day ${next.step} without notes</a>` : ""}
        <a href="practice.html">Mock interviews</a>
        <a href="#/project">Checkout simulation · ${project.step}/${checkoutProject.length}</a></div>
      </section>
      <h2>Topics to revisit</h2>
      <p class="quiet">Weakest first, using all practice modes. The percentage is the share of attempted questions last rated confident. Reviews return after 1 day for missed, 3 for partial and 14 for confident.</p>
      <div class="work-panel">${rows.map(({t,attempts,weak,pct}) =>
        `<details class="score-line"><summary>${esc(t.name)} · ${pct === null ? "Untried" : pct + "% confident · " + weak.length + " of " + attempts.length + " need work"}</summary>
          <p>${attempts.filter(x => !x.s).length} missed · ${attempts.filter(x => x.s === 1).length} partial · ${attempts.filter(x => x.due <= Date.now()).length} due</p>
          ${dailyItems(t).map(p => {
            const x = scores[oralId(p)];
            return `<p><a href="${guidedRoute(p)}">${esc(p.label)}</a> · ${x ? ratings[x.s] + " · " + x.n + " attempt(s) · review " + new Date(x.due).toLocaleDateString() : "No spoken attempt yet"}</p>`;
          }).join("")}
          ${weak.length ? `<a href="practice.html?retry=${encodeURIComponent(t.id)}">Retry weak answers</a> · ` : ""}
          <a href="${oralUrl(t)}">Answer without notes →</a> · <a href="#/plan/${t.step}">Day ${t.step} exercise</a>
        </details>`).join("")}</div>
      <p class="quiet">Progress stays in this browser. Keep opening the guide the same way. You can save and load practice scores from the practice page.</p>`);
  }

  function viewProject() {
    const state = store.get("simulation", {step:0, misses:[]});
    const i = state.step, item = checkoutProject[i];
    const missed = state.misses;
    const intro = `<p>A shop charges ₹40 for delivery once per order. A bug charges it once per item. Take the release from review to recovery in this fictional exercise. No cloud account or commands are needed.</p>
      <div class="path-kicker">${i} of ${checkoutProject.length} decisions complete</div>`;
    if (!item) {
      toolsPage("project", "Checkout release debrief", intro + `
        <section class="work-panel"><h2>${i-missed.length} of ${i} correct on the first try</h2>
        <p>Tell the story in 90 seconds. Why did testing pass, what made you stop the rollout and how did you prove that customers paid the right amount?</p>
        <details><summary>Compare with a sample answer</summary><p>Our test caught the original fee defect. We tracked the corrected commit to its tested image, blocked an unexpected database replacement and fixed access and routing in staging. In the production trial, 20 of 500 orders failed. That exceeded our 1% limit. We restored the previous version, contained its known fee problem and reconciled payments. We checked totals and errors in a new trial before expanding. The trial showed a failure. We still needed logs to prove its cause.</p></details>
        <p>Use this as a practice example. Describe your own responsibilities accurately when discussing work experience.</p>
        <h3>Review your decisions</h3><ol>${checkoutProject.map((d,n) =>
          `<li>${missed.includes(n) ? "Retry" : "✓"} · <a href="#/plan/${d.day}">${esc(d.title)}</a></li>`).join("")}</ol>
        <button class="study-btn" id="replay">Run simulation again</button></section>`);
      $("#replay").onclick = () => {
        store.set("simulation", {step:0, misses:[]});
        viewProject();
        window.scrollTo(0,0);
      };
      return;
    }
    toolsPage("project", "Checkout release simulation", intro + `
      <section class="work-panel"><h2>${i+1}. ${esc(item.title)}</h2><pre class="evidence">${esc(item.evidence)}</pre>
        <p><strong>${esc(item.ask)}</strong></p>
        ${item.choices.map(([option], n) => `<button class="decision" data-pick="${n}">${esc(option)}</button>`).join("")}
        <div id="feedback" role="status" tabindex="-1"></div>
        <div class="path-actions"><button id="advance" class="study-btn" hidden>${i+1 === checkoutProject.length ? "See debrief" : "Next decision →"}</button>
        <a href="#/plan/${item.day}">Review day ${item.day} · ${esc(topics[item.day-1].name)}</a></div></section>`);
    $$(".decision",main).forEach((button,n) => button.onclick = () => {
      const correct = n === item.correct;
      if (!correct && !missed.includes(i)) missed.push(i);
      if (correct) {
        state.step++;
        $$(".decision",main).forEach(b => b.disabled = true);
        $("#advance").hidden = false;
      }
      store.set("simulation", state);
      button.classList.add(correct ? "right" : "wrong");
      const feedback = $("#feedback");
      feedback.textContent = (correct ? "Correct. " : "Try again. ") + item.choices[n][1];
      feedback.focus();
    });
    $("#advance").onclick = () => {
      viewProject();
      main.focus();
      window.scrollTo(0,0);
    };
  }

  function comparison(t) {
    const [check, yes, no] = t.test;
    return `<table class="compare"><thead><tr><th>Compare</th><th>When it matters</th></tr></thead>
      <tbody>${t.compare.map(([name,use]) => `<tr><th>${esc(name)}</th><td>${esc(use)}</td></tr>`).join("")}</tbody></table>
      <p><strong>Picture it</strong> ${esc(t.analogy)}</p>
      <div class="choice-tree"><strong>First check</strong> ${esc(check)}
        <p><b>✓ Expected</b> ${esc(yes)}</p><p><b>↳ Otherwise</b> ${esc(no)}</p>
      </div>`;
  }

  function viewDefinitions(step, initial) {
    const current = topics[Number(step)-1];
    const all = Object.keys(G.lessons).sort((a,b) => a.localeCompare(b));
    toolsPage("definitions", "27 · Definitions by topic", `
      <p>Look up a term, learn why it matters and open an example. Choose a topic for its key terms and a worked comparison.</p>
      <div class="lookup">
        <label>Find a definition<input type="search" id="lookupTerm" placeholder="Try VMSS, DaemonSet or node affinity"></label>
        <label>Topic<select id="lookupTopic"><option value="">All ${all.length} terms</option>
          ${topics.map(t => `<option value="${t.step}" ${t===current ? "selected" : ""}>${t.step}. ${esc(t.name)}</option>`).join("")}
        </select></label>
      </div>
      <div class="quick-terms">${["VMSS","DaemonSet","StatefulSet","node affinity"].map(k =>
        `<a href="#/definitions/all/${encodeURIComponent(k)}">${k}</a>`).join("")}</div>
      <div id="termCount" role="status"></div><div id="glossary"></div>`);
    const input = $("#lookupTerm"), select = $("#lookupTopic");
    const norm = x => x.toLowerCase().replace(/[\s_-]+/g,"");
    input.value = initial || "";
    function filter() {
      const t = topics[Number(select.value)-1], q = norm(input.value);
      const terms = t ? [...new Set([...t.focus,...t.sections.flatMap(s => s.terms || [])])] : all;
      const score = k => Math.min(...G.lessons[k].aliases.map(a => {
        const name = norm(a);
        return name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3;
      }));
      const found = q ? terms.filter(k => score(k) < 3).sort((a,b)=>score(a)-score(b)) : terms;
      const box = $("#glossary");
      $("#termCount").textContent = found.length ? found.length + (found.length === 1 ? " definition" : " definitions") :
        "No matches. Try a shorter name or select all topics.";
      box.innerHTML = t && !q ? `<details class="work-panel"><summary>Compare and troubleshoot · ${esc(t.name)}</summary>${comparison(t)}</details>` : "";
      let n = 0;
      function more() {
        const batch = found.slice(n,n+24);
        for (const k of batch) {
          const hits = questionPages.filter(p => (!t || p.t === t) && p.s.terms.includes(k));
          const primary = k === "VMSS" && hits.find(p => p.t.num === "05" && p.s.title.includes("scale sets"));
          const match = primary || hits.find(p => G.lessons[k].aliases.some(a => a.length > 3 && norm(p.s.title).includes(norm(a)))) || hits[0];
          box.insertAdjacentHTML("beforeend", `<article class="term-card">${lessonText(k)}
            ${match ? `<a href="${route(match)}">Example · ${esc(match.s.title)} →</a>` : ""}</article>`);
        }
        n += batch.length;
        if (n < found.length) {
          const b = document.createElement("button");
          b.className = "study-btn";
          b.textContent = "Show more definitions";
          b.onclick = () => { b.remove(); more(); };
          box.append(b);
        }
      }
      more();
    }
    select.onchange = filter;
    input.oninput = filter;
    filter();
  }

  function prerequisites(t) {
    const before = t.before.map(i => topics[i-1]);
    return `<div class="before"><strong>Start with</strong> ${before.map(p =>
      `<a href="${guidedRoute(dailyItems(p)[0])}">${esc(p.name)}</a>`).join(" · ") || "one customer placing an order. No prior topic needed."}
      <a href="#/definitions/${t.step}">§27 · Definitions for this topic →</a></div>`;
  }

  function coachPage(wrap, t, s) {
    const simple = $(".c-simple", wrap), answer = $(".c-answer", wrap);
    const c = s.coach, drill = c || s.review;
    const why = $(".c-why", wrap);
    if (why) simple.after(why);
    else if (c) simple.insertAdjacentHTML("beforeend", `<p><strong>Why it matters</strong> ${esc(c.why)}</p>`);
    $("strong", simple).textContent = "In simple words";
    $("strong", answer).textContent = "How to answer";
    const further = $$("blockquote > p",answer);
    if (further.length > 1) further.at(-1).insertAdjacentHTML("afterbegin","<strong>Explain it further</strong><br>");
    const follow = $$(".practice",wrap);
    const section = document.createElement("section");
    section.className = "recap";
    section.innerHTML = `<h2>Follow-up questions</h2>`;
    if (c) section.insertAdjacentHTML("beforeend",`<details class="coach-card" data-guided>
      <summary>${esc(c.prompt)}</summary>
      <p>${esc(c.better)}</p><p><strong>How to apply it</strong> ${esc(c.how)}</p>
      <a href="${oralUrl(t)}">Practise without notes →</a></details>`);
    for (const item of follow) section.append(item);
    section.insertAdjacentHTML("beforeend",`<details class="memory"><summary>Common mistake and correction</summary>
      <p>“${esc(drill.weak)}”</p><p>${esc(drill.better)}</p>
      ${c ? "" : `<a href="practice.html?lesson=${encodeURIComponent(t.id+"/"+s.slug)}">Practise this correction →</a>`}</details>`);
    // Link once to the related topics instead of recycling their answers here.
    if (s.drill) section.insertAdjacentHTML("beforeend",`<p><a href="#/interview/${s.drill.number}">Try both interview challenges →</a></p>`);
    answer.after(section);
    // Keep directions such as “look at the left branch” with the large map.
    for (const diagram of $$(".diagram",wrap)) {
      const paragraph = diagram.nextElementSibling;
      if (paragraph?.matches("p") && /^(How to read|Read the diagram)/i.test(paragraph.textContent)) {
        diagram.description = paragraph;
      }
    }
  }

  // ---------- views ----------
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function viewHome() {
    const resume = resumeLesson();
    const done = guided.filter(isLearned).length;
    const started = done || store.get("lastLesson", "");
    const focus = resume || guided[0];
    const revision = topics.find(t => t.num === "26");
    let h = `<div class="content">
      <div class="hero"><h1>DevOps interview study path</h1>
      <p>Follow one online order from code to checkout. Each step has two guided lessons. Select <strong>Mark as learned</strong> once you can explain the lesson aloud, then use <strong>Next</strong>. Open a topic title for all its questions.</p></div>
      <section class="path-start">
        <div class="path-kicker">${done} of ${guided.length} guided lessons learned</div>
        <progress value="${done}" max="${guided.length}" aria-label="Guided lessons learned"></progress>
        <h2>${resume ? "Step " + focus.t.step + " · " + esc(focus.label) : "You’ve finished the guided lessons"}</h2>
        <p>${resume ? esc(focus.t.why) : "Try an adaptive mock interview and return to the topics that need more practice."}</p>
        <div class="path-actions">
          <a class="path-start-btn" href="${resume ? guidedRoute(resume) : "practice.html"}">${resume ? (started ? "Continue studying" : "Start here") : "Practise aloud"} →</a>
          ${started ? `<a href="${guidedRoute(guided[0])}">Review from step 1</a>` : ""}
          <a href="${route({t:revision})}">Interview tomorrow? Revise in one day</a>
        </div>
      </section>
      <nav class="study-shortcuts" aria-label="Practice tools">
        ${toolsNav.map(([id,label]) => `<a href="#/${id}">${label} →</a>`).join("")}
      </nav>
      <nav class="stage-links" aria-label="Jump to a stage">${stages.map((stage, i) =>
        `<a href="#/home/stage-${i+1}" title="Stage ${esc(stage)}">Stage ${i+1}</a>`).join("")}</nav>`;
    for (const [i, stage] of stages.entries()) {
      const group = topics.filter(t => t.stage === stage);
      h += `<section class="path-stage" id="stage-${i+1}" tabindex="-1">
        <h2>Stage ${esc(stage)}</h2><ol start="${group[0].step}">`;
      for (const t of group) {
        const c = topicCounts(t);
        h += `<li${resume?.t === t ? ' class="current-step"' : ""}>
          <div class="path-row">
            <h3><a href="${route({t})}">${esc(t.name)}</a></h3>
            <span>${c.done}/${c.total} pages learned</span>
          </div>
          <p>${esc(t.why)}</p><div class="lesson-links">${lessonLinks(t)}</div>
        </li>`;
      }
      h += "</ol></section>";
    }
    main.innerHTML = h + "</div>";
    $(".content", main).appendChild(renderMarkdown(G.home, { title: "How the topics connect", pictures:G.pictures }));
    renderSidebar({ view: "home" });
    return renderDiagrams(main);
  }

  function lessonBanner(t, s, onPath) {
    if (!s) return `<section class="path-note"><strong>Start with these two lessons</strong>
      <p>${esc(t.why)}</p><div class="lesson-links">${lessonLinks(t)}</div>
      <small>For the full topic, use the question list below.</small></section>`;
    if (!onPath) {
      const back = resumeLesson();
      return back ? `<div class="path-return"><a href="${guidedRoute(back)}">Return to guided step ${back.t.step} · ${esc(back.label)} →</a></div>` : "";
    }
    const pos = guided.findIndex(p => p.s === s);
    const next = guided[pos + 1];
    const extra = pos === 0 ? "<p><strong>First session</strong> Spend 10 minutes here and 10 tracing the next diagram. Follow the <a href='#/plan/1'>45-minute plan</a> to draw the customer, app and database from memory and practise the follow-ups.</p>" : "";
    return `<section class="path-note">
      <div class="path-kicker">Guided lesson ${pos+1} of ${guided.length} · ${esc(guided[pos].label)}</div>
      <p>${esc(t.why)}</p>${extra}
      <div class="path-actions"><a href="#/home/stage-${stages.indexOf(t.stage)+1}">Study path</a>
      <a href="${route({t})}">All questions in this step</a>
      ${next ? `<a href="${guidedRoute(next)}">Next · ${esc(next.label)} →</a>` : '<a href="practice.html">Try a mock interview →</a>'}</div>
    </section>`;
  }

  function viewTopic(t, s, onPath = false) {
    const sequence = onPath ? guided : pages;
    const idx = sequence.findIndex(p => p.t === t && p.s === s);
    const prev = sequence[idx - 1], next = sequence[idx + 1];
    const href = onPath ? guidedRoute : route;
    const describe = p => onPath ? "Step " + p.t.step + " · " + p.label : (p.s ? p.s.title : "Overview · " + shortTitle(p.t));
    if (onPath) store.set("lastLesson", key(t, s));
    const title = s ? s.title : t.fullTitle;
    let h = `<div class="content ${quiz ? "quiz" : ""}">
      <div class="crumb"><a href="#/home">Home</a> › <a href="#/t/${t.id}">Step ${t.step} · ${esc(shortTitle(t))}</a>${t.num ? " · File " + t.num : ""}</div>
      ${lessonBanner(t,s,onPath)}
      ${prerequisites(t)}
      <h1 class="page-title">${esc(title)}</h1><div class="meta">`;
    if (s) h += levelBadge(s) + `<a href="#/plan/${t.step}">Day ${t.step} exercise</a>`;
    if (s?.drill) h += `<a href="#/interview/${s.drill.number}">Top 150 · Practise #${s.drill.number} with follow-ups →</a>`;
    if (s) {
      const k = key(t, s);
      h += `<button class="learn-btn ${learned.has(k) ? "done" : ""}" id="learnBtn" title="Shortcut: L">${learned.has(k) ? "✔ Learned" : "Mark as learned"}</button>`;
    }
    h += "</div>" + (s ? questionStats(t,s) : "") + "<div id='body'></div>";
    h += '<div class="pager">';
    if (prev) h += `<a class="prev" href="${href(prev)}"><small>← Previous</small>${esc(describe(prev))}</a>`;
    if (next) h += `<a class="next" href="${href(next)}"><small>Next →</small>${esc(describe(next))}</a>`;
    if (onPath && !next) h += '<a class="next" href="practice.html"><small>Finish the path →</small>Adaptive mock interview</a>';
    h += '</div><div class="kbd-hint"><kbd>←</kbd> <kbd>→</kbd> previous / next · <kbd>L</kbd> learned · <kbd>Q</kbd> quiz mode · <kbd>/</kbd> search</div></div>';
    main.innerHTML = h;

    let md = s ? s.body : t.intro;
    if (!s) {
      // overview: intro + list of questions in this topic
      md = (md ? md + "\n\n" : "") + "## Questions in this topic";
    }
    const wrap = renderMarkdown(md, { topic: t, title, pictures:(s || t).pictures });
    if (s) coachPage(wrap, t, s);
    addLessons(wrap, (s || t).terms);
    if (!s) {
      const levels = [...new Set(t.sections.filter(x => !x.group).map(x => x.difficulty))];
      wrap.insertAdjacentHTML("beforeend", `<label>Difficulty <select id="levelFilter">
        <option value="">All levels</option>${["Beginner","Intermediate","Advanced"].filter(d => levels.includes(d)).map(d => `<option>${d}</option>`).join("")}
      </select></label><div id="levelList"></div>`);
      const filter = $("#levelFilter", wrap);
      filter.onchange = () => {
        let list = "", group = "";
        for (const x of t.sections) {
          if (x.group) { group = `<h3>${esc(x.title)}</h3>`; continue; }
          if (filter.value && x.difficulty !== filter.value) continue;
          list += group + `<p>${levelBadge(x)} <a href="${route({t,s:x})}">${esc(x.title)}</a>
            ${x.asks || x.companies.length ? `<br><small>${esc(countLine(x))} · ${companyLinks(x) || "Company names unavailable"}</small>` : ""}</p>`;
          group = "";
        }
        $("#levelList", wrap).innerHTML = list;
      };
      filter.onchange();
    }
    $("#body", main).appendChild(wrap);
    const lb = $("#learnBtn");
    if (lb) lb.onclick = () => toggleLearned(t, s);
    renderSidebar({ t, s, guided: onPath });
    return renderDiagrams(main);
  }

  function route(p) { return p.s ? `#/t/${p.t.id}/${p.s.slug}` : `#/t/${p.t.id}`; }

  function toggleLearned(t, s) {
    const k = key(t, s);
    learned.has(k) ? learned.delete(k) : learned.add(k);
    store.set("learned", Array.from(learned));
    const lb = $("#learnBtn");
    if (lb) { lb.classList.toggle("done", learned.has(k)); lb.textContent = learned.has(k) ? "✔ Learned" : "Mark as learned"; }
    renderSidebar({ t, s, guided: location.hash.startsWith("#/learn/") });
    renderProgress();
  }

  function viewGallery() {
    let h = `<div class="content" style="max-width:1300px"><div class="hero"><h1>All diagrams</h1><p>Every picture in the guide. Look at a diagram, explain it out loud, then click its title to check the answer.</p></div><div class="gallery">`;
    const items = [];
    pages.forEach(p => {
      const md = p.s ? p.s.body : p.t.intro;
      const re = /```mermaid\n([\s\S]*?)```/g; let m;
      let number = 0;
      while ((m = re.exec(md))) items.push({ p, src: m[1], number: ++number });
    });
    const homeRe = /```mermaid\n([\s\S]*?)```/g; let hm;
    while ((hm = homeRe.exec(G.home))) items.unshift({ p: null, src: hm[1], number: 1 });
    items.forEach(it => {
      const title = it.p ? (it.p.s ? it.p.s.title : "Overview") : "How the topics connect";
      const sub = it.p ? shortTitle(it.p.t) : "Home";
      const href = (it.p ? route(it.p) : "#/home") + "?diagram=" + it.number;
      h += `<figure><figcaption><a href="${href}">${esc(title)}</a><small>${esc(sub)}</small></figcaption><div class="diagram" data-title="${esc(title)}"></div><a href="${href}">Read walkthrough${it.number ? " " + it.number : ""} →</a></figure>`;
    });
    h += "</div></div>";
    main.innerHTML = h;
    $$(".diagram", main).forEach((d, i) => {
      const {p,number,src}=items[i];
      d.dataset.src = src;
      d.picture = (p?.s || p?.t || G).pictures?.[number-1];
    });
    renderSidebar({ view: "gallery" });
    renderDiagrams(main);
  }

  function viewSearch(q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = [];
    pages.forEach(p => {
      const title = p.s ? p.s.title : "Overview: " + p.t.title;
      const body = p.s ? p.s.body : p.t.intro;
      const names = ((p.s || p.t).terms || []).map(k => G.lessons[k].full).join(" ");
      const hay = (title + "\n" + body + "\n" + names + "\n" + (p.s?.companies || []).join(" ")).toLowerCase();
      if (!terms.every(t => hay.includes(t))) return;
      let score = terms.reduce((a, t) => a + (title.toLowerCase().includes(t) ? 10 : 0), 0) + (p.s && p.s.interviews ? p.s.interviews / 10 : 0);
      const i = body.toLowerCase().indexOf(terms[0]);
      const snip = i >= 0 ? body.slice(Math.max(0, i - 80), i + 160).replace(/[`*#>|]/g, "") : "";
      hits.push({ p, title, snip, score });
    });
    hits.sort((a, b) => b.score - a.score);
    const words = Array.from(new Set(terms)).sort((a, b) => b.length - a.length);
    const match = new RegExp("(" + words.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
    const mark = s => s.split(match).map((part, i) => i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part)).join("");
    let h = `<div class="content"><div class="hero"><h1>Search: “${esc(q)}”</h1><p>${hits.length} result${hits.length === 1 ? "" : "s"}</p><a href="#/definitions/all/${encodeURIComponent(q)}">Search Section 27 for “${esc(q)}” →</a></div><ul class="results">`;
    hits.slice(0, 150).forEach(x => {
      h += `<li><a href="${route(x.p)}">${mark(x.title)}</a><small>${esc(shortTitle(x.p.t))}${x.p.s ? " · " + x.p.s.difficulty : ""}${x.p.s && (x.p.s.asks || x.p.s.companies.length) ? " · " + esc(countLine(x.p.s)) + " · " + (companyLinks(x.p.s) || "Company names unavailable") : ""}</small>${x.snip ? `<p>…${mark(x.snip)}…</p>` : ""}</li>`;
    });
    h += "</ul></div>";
    main.innerHTML = h;
    renderSidebar({ view: "search" });
  }

  // ---------- router ----------
  function router() {
    closeModal();
    menu(false);
    const h = decodeURIComponent(location.hash || "#/home");
    const parts = h.replace(/^#\/?/, "").replace(/\?diagram=\d+$/, "").split("/");
    let ready;
    if (["t", "learn"].includes(parts[0]) && topicById[parts[1]]) {
      const t = topicById[parts[1]];
      const s = parts[2] ? t.sections.find(x => x.slug === parts.slice(2).join("/")) : null;
      if (parts[2] && !s) { location.hash = "#/t/" + t.id; return; }
      const onPath = parts[0] === "learn" && guided.some(p => p.s === s);
      ready = viewTopic(t, s || null, onPath);
    } else if (parts[0] === "definitions") {
      viewDefinitions(parts[1],parts[2]);
    } else if (parts[0] === "top150" || parts[0] === "interview") {
      if (drills.length !== 150) {
        toolsPage("top150","Top 150","<p>Please refresh this page to load the updated question bank.</p>");
      } else if (parts[0] === "interview") viewInterview(parts[1]);
      else viewTop150();
    } else if (parts[0] === "frequency") {
      viewFrequency(parts[1]);
    } else if (parts[0] === "plan") {
      viewPlan(parts[1]);
    } else if (parts[0] === "readiness") {
      viewReadiness();
    } else if (parts[0] === "project") {
      viewProject();
    } else if (parts[0] === "gallery") {
      viewGallery();
    } else if (parts[0] === "random") {
      const pool = questionPages.filter(p => !learned.has(key(p.t, p.s)));
      const p = (pool.length ? pool : questionPages)[Math.floor(Math.random() * (pool.length || questionPages.length))];
      location.replace(route(p));
      return;
    } else if (parts[0] === "search") {
      viewSearch(parts.slice(1).join("/"));
    } else {
      ready = viewHome();
    }
    const diagram = /\?diagram=(\d+)$/.exec(h);
    if (ready && diagram) ready.then(() => {
      const target = $$(".diagram", main)[Number(diagram[1]) - 1];
      if (target && decodeURIComponent(location.hash) === h) (target.closest(".walk") || target).scrollIntoView();
    });
    window.scrollTo(0, 0);
    const stage = parts[0] === "home" && document.getElementById(parts[1]);
    if (stage && stage.classList.contains("path-stage")) {
      stage.scrollIntoView();
      stage.focus({ preventScroll: true });
      return;
    }
    if (parts[0] !== "search" || document.activeElement !== search) main.focus({ preventScroll: true });
  }

  function currentPageIndex(sequence) {
    const parts = decodeURIComponent(location.hash).replace(/^#\/?/, "").replace(/\?diagram=\d+$/, "").split("/");
    if (!["t", "learn"].includes(parts[0])) return -1;
    return sequence.findIndex(p => p.t.id === parts[1] && (parts[2] ? p.s && p.s.slug === parts.slice(2).join("/") : !p.s));
  }

  // ---------- controls ----------
  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    $("#hl-dark").disabled = theme !== "dark";
    $("#hl-light").disabled = theme === "dark";
    initMermaid();
  }
  $("#themeBtn").onclick = () => { theme = theme === "dark" ? "light" : "dark"; store.set("theme", theme); applyTheme(); router(); };

  function applyQuiz() {
    $$(".practice, .coach-card[data-guided]", main).forEach(card => { card.open = false; });
    $("#quizBtn").setAttribute("aria-pressed", quiz ? "true" : "false");
    const c = $(".content", main);
    if (c) c.classList.toggle("quiz", quiz);
    $$(".c-answer.revealed", main).forEach(x => $(".reveal-answer", x).click());
    if (quiz) $$("details:not(.practice)", main).forEach(x => { x.open = false; });
  }
  $("#quizBtn").onclick = () => { quiz = !quiz; store.set("quiz", quiz); applyQuiz(); };

  function menu(open) {
    sidebar.classList.toggle("open", open);
    $("#menuBtn").setAttribute("aria-expanded", String(open));
    $("#shade").hidden = !open;
  }
  $("#menuBtn").onclick = () => menu(!sidebar.classList.contains("open"));
  $("#shade").onclick = () => menu(false);
  sidebar.addEventListener("click", e => { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });
  window.matchMedia("(max-width: 900px)").addEventListener("change", () => menu(false));

  const search = $("#search");
  let searchTimer;
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = search.value.trim();
      if (q.length >= 2) location.hash = "#/search/" + encodeURIComponent(q);
      else if (!q && location.hash.startsWith("#/search/")) location.hash = "#/home";
    }, 250);
  });
  search.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    clearTimeout(searchTimer);
    search.value = "";
    search.blur();
    if (location.hash.startsWith("#/search/")) location.hash = "#/home";
  });

  document.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea, select") || $("dialog[open]", main) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$("#modal").hidden) { if (e.key === "Escape") closeModal(); return; }
    const onPath = location.hash.startsWith("#/learn/");
    const sequence = onPath ? guided : pages;
    const href = onPath ? guidedRoute : route;
    const i = currentPageIndex(sequence);
    if (e.key === "ArrowRight" && i >= 0 && sequence[i + 1]) { location.hash = href(sequence[i + 1]); e.preventDefault(); }
    else if (e.key === "ArrowLeft" && i > 0) { location.hash = href(sequence[i - 1]); e.preventDefault(); }
    else if ((e.key === "l" || e.key === "L") && i >= 0 && sequence[i].s) toggleLearned(sequence[i].t, sequence[i].s);
    else if (e.key === "q" || e.key === "Q") $("#quizBtn").click();
    else if (e.key === "/") { search.focus(); e.preventDefault(); }
  });
  window.addEventListener("resize", () => { if (!$("#modal").hidden) fitZoom(); });

  // ---------- start ----------
  applyTheme();
  applyQuiz();
  renderProgress();
  window.addEventListener("hashchange", () => { router(); applyQuiz(); });
  window.addEventListener("pageshow", e => {
    if (e.persisted && /^(#\/plan|#\/readiness)/.test(location.hash)) router();
  });
  router();
  applyQuiz();
})();
