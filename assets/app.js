(() => {
  "use strict";

  const { categories, featured, priority } = appBoxCatalog;
  const images = typeof appBoxIcons === "undefined" ? {} : (appBoxIcons ?? {});
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const entries = categories.flatMap(category =>
    category.apps.map(app => ({
      ...app,
      category,
      destination: appDestination(app, category),
      searchable: normalize(app.name + " " + (app.aliases || ""))
    }))
  );
  const entryById = new Map(entries.map(app => [app.id, app]));
  const ranking = new Map(priority.map((id, index) => [id, index]));
  const listedApps = [...entries].sort((a, b) =>
    (ranking.get(a.id) ?? priority.length) - (ranking.get(b.id) ?? priority.length)
  );
  const main = document.querySelector("main");
  const listStates = new Map();
  const scrollPositions = new Map();
  const pluralRules = new Intl.PluralRules("ru");
  const pageSize = 24;
  const catalogHash = "#/catalog";
  const categoriesHash = "#/categories";
  const certificatesHash = "#/certificates";
  const installHash = "#/install";
  let activeRoute;

  const iconPaths = {
    box: [
      "M12 2.7 21 7.6v8.8L12 21.3 3 16.4V7.6L12 2.7Z",
      "m3.3 7.8 8.7 4.8 8.7-4.8M12 12.6v8.5M7.6 5.2l8.8 4.9"
    ],
    share: ["M12 15V3m-4 4 4-4 4 4", "M6.5 9.5H5v11h14v-11h-1.5"],
    search: ["M10.8 18a7.2 7.2 0 1 1 0-14.4 7.2 7.2 0 0 1 0 14.4ZM16.2 16.2l4.2 4.2"],
    close: ["m6 6 12 12M18 6 6 18"],
    apps: ["M9 5h11v14H9z", "M16 3H5v13m8-6h3m-3 4h3"],
    tiles: ["M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7zM3.5 13.5h7v7h-7zM13.5 13.5h7v7h-7z"],
    download: ["M12 3.5v11m-4-4 4 4 4-4", "M4 16v4h16v-4"],
    bank: ["m3 9 9-5 9 5H3Zm0 10h18M6 12v4m4-4v4m4-4v4m4-4v4"],
    game: ["M8 7h8a4.5 4.5 0 0 1 4.3 3.3l1 3.9a2.5 2.5 0 0 1-4.3 2.2L15.5 15h-7L7 16.4a2.5 2.5 0 0 1-4.3-2.2l1-3.9A4.5 4.5 0 0 1 8 7Z", "M8 9.5v4m-2-2h4m5.5-.8h.1m2.5 2h.1"],
    chat: ["M4 4.8h16v11.4H10l-5.8 3.1v-3.1H4V4.8Z", "M8 9.7h8m-8 3h5"],
    edit: ["M13 5H4v15h15v-9", "m10 10 8.6-8.6 3.4 3.4-8.6 8.6-4.2.9.8-4.3Z"],
    music: ["M9 17V6l11-2v11M9 17a3 2 0 1 1-3-2 3 2 0 0 1 3 2Zm11-2a3 2 0 1 1-3-2 3 2 0 0 1 3 2Z"],
    shield: ["M12 3 4.5 6v5c0 4.5 2.5 8 7.5 10 5-2 7.5-5.5 7.5-10V6L12 3Z", "m9 12 2 2 4-4"],
    left: ["m15 5-7 7 7 7"],
    phone: ["M7 3h10v18H7zM10.5 17.5h3"],
    flask: ["M9 3h6m-5 0v7l-4.6 6.8A2 2 0 0 0 7 20h10a2 2 0 0 0 1.6-3.2L14 10V3m-6 12h8"]
  };

  function node(tag, className = "", text = "") {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function icon(name, className = "") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", ["icon", className].filter(Boolean).join(" "));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    for (const data of iconPaths[name]) {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", data);
      svg.append(path);
    }
    return svg;
  }

  function link(href, text = "", className = "") {
    const anchor = node("a", className, text);
    anchor.href = href;
    return anchor;
  }

  function normalize(value) {
    return value.normalize("NFKC").toLocaleLowerCase("ru")
      .replaceAll("ё", "е")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  function appCount(count) {
    const forms = { one: "приложение", few: "приложения", many: "приложений", other: "приложения" };
    return count + " " + forms[pluralRules.select(count)];
  }

  function categoryPath(category) {
    return "#/category/" + category.id;
  }

  function addImage(tile, path, loading) {
    if (typeof path !== "string" || !path.trim()) return;
    let url;
    try {
      url = new URL(path, document.baseURI);
    } catch {
      return;
    }
    const localFile = url.protocol === "file:" && location.protocol === "file:";
    if (!localFile && url.protocol !== "https:" && url.protocol !== "http:") return;

    const picture = node("img", "tile-image");
    picture.alt = "";
    picture.loading = loading;
    picture.decoding = "async";
    picture.addEventListener("load", () => tile.classList.add("has-image"), { once: true });
    picture.addEventListener("error", () => picture.remove(), { once: true });
    tile.append(picture);
    picture.src = url.href;
  }

  function appIcon(app) {
    const tile = node("span", "app-icon");
    tile.dataset.tone = app.tone || app.category.tone;
    tile.setAttribute("aria-hidden", "true");
    tile.append(icon(app.category.icon));
    addImage(tile, images.apps?.[app.id], "lazy");
    return tile;
  }

  function categoryIcon(name, tone) {
    const tile = node("span", "category-icon");
    tile.dataset.tone = tone;
    tile.append(icon(name));
    return tile;
  }

  function pageHeading(title, description = "") {
    const header = node("header", "page-heading");
    header.append(node("h1", "", title));
    if (description) header.append(node("p", "", description));
    return header;
  }

  function backLink(href, label) {
    const back = link(href, "", "back-link");
    back.append(icon("left"), document.createTextNode(label));
    return back;
  }

  function hero() {
    const section = node("section", "masthead");
    const layout = node("div", "shell masthead-inner");
    const content = node("div", "masthead-copy");
    const title = node("h1");
    title.append(document.createTextNode("Приложения "), node("span", "", "для iPhone"));
    content.append(title, node("p", "", "Банки, игры, редакторы и мессенджеры в каталоге App Box."));
    const art = node("div", "masthead-art");
    art.setAttribute("aria-hidden", "true");
    const logo = node("div", "masthead-logo");
    logo.append(icon("box"));
    addImage(logo, images.logo, "eager");
    art.append(logo);
    layout.append(content, art);
    section.append(layout);
    return section;
  }

  function sectionHeader(title) {
    const header = node("header", "section-heading");
    header.append(node("h2", "", title));
    return header;
  }

  function collections() {
    const section = node("section", "section collections");
    const rail = node("div", "horizontal-list collection-list");
    for (const id of ["banks", "games", "editors"]) {
      const category = categoryById.get(id);
      const card = link(categoryPath(category), "", "collection-card");
      card.dataset.collection = id;
      const cover = node("img", "collection-cover");
      cover.alt = "";
      cover.width = 640;
      cover.height = 400;
      cover.decoding = "async";
      cover.src = "./assets/cover-" + id + ".webp";
      const copy = node("span", "collection-copy");
      copy.append(node("span", "collection-title", category.name), node("span", "collection-subtitle", appCount(category.apps.length)));
      card.append(cover, copy);
      rail.append(card);
    }
    section.append(sectionHeader("Подборки"), rail);
    return section;
  }

  function appAction(app, className) {
    if (app.destination) {
      const anchor = link(app.destination.href, "", className);
      anchor.setAttribute("aria-label", app.name + " · " + app.destination.label);
      return anchor;
    }
    const item = node("span", className + " app-unavailable");
    item.setAttribute("aria-disabled", "true");
    return item;
  }

  function featuredApps() {
    const section = node("section", "section featured");
    const shortcuts = node("div", "horizontal-list quick-list");
    for (const id of featured) {
      const app = entryById.get(id);
      if (!app) continue;
      const shortcut = appAction(app, "quick-app");
      shortcut.append(appIcon(app), node("span", "", app.name));
      shortcuts.append(shortcut);
    }
    section.append(sectionHeader("Популярное"), shortcuts);
    return section;
  }

  function categoryFilters(selected) {
    const filter = node("nav", "horizontal-list chips");
    filter.setAttribute("aria-label", "Фильтр по категориям");
    const all = link(catalogHash, "Все", "chip");
    if (!selected) all.setAttribute("aria-current", "true");
    filter.append(all);
    for (const category of categories) {
      const chip = link(categoryPath(category), "", "chip");
      chip.append(icon(category.icon), document.createTextNode(category.name));
      if (category === selected) chip.setAttribute("aria-current", "true");
      filter.append(chip);
    }
    return filter;
  }

  function appRow(app) {
    const item = node("li");
    const row = appAction(app, "app-row");
    const text = node("span", "app-text");
    const subtitle = app.destination ? app.description || app.category.name : "Ссылка для iPhone пока не указана";
    text.append(node("span", "app-name", app.name), node("span", "app-category", subtitle));
    row.append(appIcon(app), text);
    if (app.destination) row.append(node("span", "source-label", app.destination.shortLabel));
    item.append(row);
    return item;
  }

  function appList(route) {
    const selected = route.category;
    const section = node("section", "section catalog-section");
    const heading = sectionHeader(selected ? "Приложения категории" : "Все приложения");
    const count = node("span", "result-count");
    count.setAttribute("aria-live", "polite");
    heading.append(count);

    const searchRail = node("div", "search-rail");
    const searchLayout = node("div", "shell");
    const form = node("form", "search-form");
    form.setAttribute("role", "search");
    const search = node("input", "search-input");
    search.type = "search";
    search.placeholder = "Поиск приложений";
    search.setAttribute("aria-label", "Поиск приложений");
    search.setAttribute("enterkeyhint", "search");
    search.autocomplete = "off";
    const clear = node("button", "icon-button search-clear");
    clear.type = "button";
    clear.setAttribute("aria-label", "Очистить поиск");
    clear.append(icon("close"));
    form.append(icon("search"), search, clear);
    searchLayout.append(form);
    searchRail.append(searchLayout);

    const filters = categoryFilters(selected);
    const list = node("ul", "app-grid");
    const empty = node("div", "empty-state");
    const emptyReset = node("button", "button button-secondary", "Очистить поиск");
    emptyReset.type = "button";
    empty.append(node("h2", "", "Приложения не найдены"),
      node("p", "", "Попробуйте другое название."), emptyReset);
    const more = node("button", "button button-secondary load-more", "Показать ещё");
    more.type = "button";
    section.append(heading, filters, list, empty, more);

    const content = node("div", "shell store-content");
    let highlights;
    if (!selected) {
      highlights = node("div", "store-highlights");
      highlights.append(collections(), featuredApps());
      content.append(highlights);
    }
    content.append(section);

    const state = listStates.get(route.hash) || { query: "", limit: pageSize };
    listStates.set(route.hash, state);
    search.value = state.query;
    const available = selected ? listedApps.filter(app => app.category === selected) : listedApps;
    let matches = available;

    function drawResults() {
      const words = normalize(state.query).split(" ").filter(Boolean);
      if (highlights) highlights.hidden = words.length > 0;
      matches = available.filter(app => words.every(word => app.searchable.includes(word)));
      count.textContent = appCount(matches.length);
      list.replaceChildren(...matches.slice(0, state.limit).map(appRow));
      list.hidden = matches.length === 0;
      empty.hidden = matches.length !== 0;
      clear.hidden = search.value.length === 0;
      more.hidden = matches.length <= state.limit;
    }

    function updateQuery() {
      const startsSearch = !normalize(state.query) && Boolean(normalize(search.value));
      state.query = search.value;
      state.limit = pageSize;
      drawResults();
      if (startsSearch) section.scrollIntoView({ block: "start" });
    }

    function clearQuery() {
      search.value = "";
      updateQuery();
      search.focus();
    }

    form.addEventListener("submit", event => event.preventDefault());
    search.addEventListener("input", updateQuery);
    clear.addEventListener("click", clearQuery);
    emptyReset.addEventListener("click", clearQuery);
    more.addEventListener("click", () => {
      const start = state.limit;
      state.limit += pageSize;
      const added = matches.slice(start, state.limit).map(appRow);
      list.append(...added);
      more.hidden = matches.length <= state.limit;
      added[0]?.querySelector("a")?.focus();
    });

    drawResults();
    requestAnimationFrame(() => {
      const active = filters.querySelector("[aria-current]");
      if (active && filters.scrollWidth > filters.clientWidth) {
        filters.scrollLeft = Math.max(0, active.offsetLeft - filters.offsetLeft - 16);
      }
    });
    return [searchRail, content];
  }

  function catalogPage(route) {
    if (route.category) {
      const intro = node("div", "shell inner-page category-intro");
      intro.append(backLink(categoriesHash, "Категории"), pageHeading(route.category.name, route.category.description));
      main.append(intro);
    } else {
      main.append(hero());
    }
    main.append(...appList(route));
  }

  function categoriesPage() {
    const page = node("div", "shell inner-page");
    page.append(pageHeading("Категории"));
    const grid = node("div", "category-grid");
    for (const category of categories) {
      const card = link(categoryPath(category), "", "category-card");
      card.dataset.tone = category.tone;
      card.append(
        categoryIcon(category.icon, category.tone),
        node("span", "category-name", category.name),
        node("span", "category-total", appCount(category.apps.length))
      );
      grid.append(card);
    }
    page.append(grid);
    main.append(page);
  }

  function appDestination(app, category) {
    if (app.url) {
      try {
        const url = new URL(app.url);
        if (url.protocol === "https:" && !url.username && !url.password) {
          return { href: url.href, label: "Открыть сайт", shortLabel: "Сайт" };
        }
        if (url.protocol === "tg:" && url.hostname) {
  return { href: url.href, label: "Открыть в Telegram", shortLabel: "Установить" };
}
      } catch {
        // Запись с некорректным адресом использует доступный источник Apple.
      }
    }
    if (app.storeId && /^\d+$/.test(app.storeId)) {
      return { href: "https://apps.apple.com/app/id" + app.storeId, label: "Открыть в App Store", shortLabel: "App Store" };
    }
    if (app.lookup !== false && category.id !== "banks") {
      return {
        href: "https://apps.apple.com/ru/iphone/search?term=" + encodeURIComponent(app.name),
        label: "Поиск в App Store",
        shortLabel: "Поиск"
      };
    }
    return undefined;
  }

  function legacyAppLink(app) {
    const page = node("div", "shell inner-page");
    page.append(backLink(categoryPath(app.category), "К списку"), pageHeading(app.name));
    if (app.destination) {
      page.append(link(app.destination.href, app.destination.label, "button button-primary"));
      main.append(page);
      if (app.destination.href.startsWith("https://")) location.replace(app.destination.href);
      return;
    }
    page.append(node("p", "notice", "Ссылка для iPhone пока не указана."));
    main.append(page);
  }

  function certificatesPage() {
    const page = node("div", "shell inner-page certificate-page");
    page.append(pageHeading("Личный сертификат", "Индивидуальный сертификат разработчика позволит устанавливать абсолютно любые игры и приложения на ваш iPhone, делать это за пару кликов, а работать данные приложения будут без вылетов и переустановок 1 год."));
    const list = node("div", "certificate-list");
    const resources = [
      {
        icon: "shield", tone: "violet", title: "Обычный сертификат",
        description: "Срок изготовления: 1-3 дня",
        url: "tg://resolve?domain=appboxsignbot&start=pay",
        action: "Перейти к оплате | 799₽"
      },
      {
        icon: "phone", tone: "rose", title: "Моментальный сертификат",
        description: "Срок изготовления: 10-30 минут",
        url: "tg://resolve?domain=appboxsignbot&start=pay",
        action: "Перейти к оплате | 1599₽"
      },
      {
        icon: "flask", tone: "sky", title: "Супермоментальный сертификат",
        description: "Срок изготовления: 5-10 минут",
        url: "tg://resolve?domain=appboxsignbot&start=pay",
        action: "Перейти к оплате | 1899₽"
      },
      {
        icon: "apps", tone: "mint", title: "Парный сертификат",
        description: "Для себя и друга",
        url: "tg://resolve?domain=appboxsignbot&start=pay",
        action: "Перейти к оплате | 1299₽"
      }
    ];
    for (const resource of resources) {
      const card = node("article", "certificate-card");
      const title = node("div", "certificate-title");
      title.append(categoryIcon(resource.icon, resource.tone), node("h2", "", resource.title));
      card.append(title, node("p", "", resource.description),
        link(resource.url, resource.action, "button button-primary certificate-action"));
      list.append(card);
    }
    page.append(list);
    main.append(page);
  }

  function installPage() {
    const page = node("div", "shell inner-page");
    page.append(pageHeading("Личный сертификат разработчика", "Устанавливайте любые приложения на ваш iPhone и iPad с индивидуальным сертификатом!"));
    const home = node("section", "guide-card guide-home");
    const steps = node("ol");
    for (const step of [
      "Выберите подходящий вам сертификат.",
      "Оформите заказ и получите его.",
      "Установите необходимые вам приложения напрямую на iPhone, без использования ПК и дополнительных сервисов."
    ]) {
      steps.append(node("li", "", step));
    }
    home.append(steps,
      link("tg://resolve?domain=appboxsignbot&start=pay", "Приобрести сертификат", "button button-secondary"));
    page.append(home);
    main.append(page);
  }

  function readRoute() {
    const hash = location.hash || catalogHash;
    if (hash === catalogHash || hash === "#/") return { kind: "catalog", hash: catalogHash, tab: "catalog" };
    if (hash === categoriesHash) return { kind: "categories", hash, tab: "categories", title: "Категории" };
    if (hash === certificatesHash) return { kind: "certificates", hash, tab: "certificates", title: "Сертификаты" };
    if (hash === installHash) return { kind: "install", hash, title: "App Box на экране «Домой»" };
    const [, kind, id] = hash.match(/^#\/(category|app)\/([a-z0-9-]+)$/) || [];
    if (kind === "category" && categoryById.has(id)) {
      const category = categoryById.get(id);
      return { kind: "catalog", hash, category, tab: "categories", title: category.name };
    }
    if (kind === "app" && entryById.has(id)) {
      const app = entryById.get(id);
      return { kind, hash, app, tab: activeRoute?.tab === "categories" ? "categories" : "catalog", title: app.name };
    }
    return { kind: "missing", hash, title: "Страница не найдена" };
  }

  function render() {
    const route = readRoute();
    const previous = activeRoute;
    if (previous?.hash === route.hash) return;
    if (previous) scrollPositions.set(previous.hash, window.scrollY);
    activeRoute = route;
    document.title = route.title ? route.title + " · App Box" : "App Box — приложения для iPhone";
    for (const tab of document.querySelectorAll("[data-tab]")) {
      if (tab.dataset.tab === route.tab) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }

    main.replaceChildren();
    switch (route.kind) {
      case "catalog": catalogPage(route); break;
      case "categories": categoriesPage(); break;
      case "certificates": certificatesPage(); break;
      case "app": legacyAppLink(route.app); break;
      case "install": installPage(); break;
      default: {
        const page = node("div", "shell inner-page");
        page.append(pageHeading("Страница не найдена"), link(catalogHash, "К каталогу", "button button-primary"));
        main.append(page);
      }
    }
    if (previous) main.focus({ preventScroll: true });
    requestAnimationFrame(() => window.scrollTo(0, scrollPositions.get(route.hash) || 0));
  }

  for (const element of document.querySelectorAll("[data-icon]")) {
    element.append(icon(element.dataset.icon));
  }
  addImage(document.querySelector(".brand-icon"), images.logo, "eager");
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    main.focus();
    main.scrollIntoView();
  });

  const dialog = document.querySelector("#share-dialog");
  const shareUrl = document.querySelector("#share-url");
  const shareStatus = document.querySelector("#share-status");

  document.querySelector("#share-button").addEventListener("click", async () => {
    const data = { title: document.title, url: location.href };
    if (navigator.share && window.isSecureContext && location.protocol === "https:") {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    shareUrl.value = data.url;
    shareStatus.textContent = "";
    dialog.showModal();
  });

  document.querySelector("#copy-button").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl.value);
      shareStatus.textContent = "Ссылка скопирована.";
    } catch {
      shareUrl.focus();
      shareUrl.select();
      shareStatus.textContent = "Скопируйте выделенную ссылку.";
    }
  });

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("hashchange", render);
  render();
})();
