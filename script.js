const REPORT_JSON_FILE = "./weekly_report_20260409_132553.json";

/*
Expected JSON structure:
{
  period: { current: { start, end }, previous: { start, end } },
  baseline_mode: boolean,
  summary: { olx: { total_listings, new_listings }, booking: ..., airbnb: ... },
  prices: { olx: { avg_price_uah, median_price_uah, min_price_uah, max_price_uah }, ... },
  popular_characteristics: { olx: { rooms, house_type, total_area_range }, booking: ..., airbnb: ... },
  popular_amenities: { top: [{ amenity, count }] },
  locations: { olx: [{ city, listings_count, avg_price_uah }], booking: ..., airbnb: ... },
  trends: { olx: { status, message, price_change_pct, count_change_pct }, ... },
  top_objects: { olx: [], booking: [], airbnb: [] }
}
*/

const SOURCE_LABELS = {
  olx: "OLX",
  booking: "Booking",
  airbnb: "Airbnb",
};

function qs(selector) {
  return document.querySelector(selector);
}

function formatDateTime(value) {
  if (!value) return "n/a";
  return new Intl.DateTimeFormat("uk-UA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatMoney(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "n/a";
  return `${Math.round(Number(value)).toLocaleString("uk-UA")} UAH`;
}

function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "n/a";
  return Number(value).toLocaleString("uk-UA");
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function createPlaceholder(text) {
  return `<div class="placeholder">${text}</div>`;
}

function renderBarChart(targetId, rows, options = {}) {
  const target = qs(`#${targetId}`);
  const safeRows = safeArray(rows).filter((row) => row.value !== null && row.value !== undefined);

  if (!safeRows.length) {
    target.innerHTML = createPlaceholder(options.emptyText || "Немає даних для графіка");
    return;
  }

  const max = Math.max(...safeRows.map((row) => Number(row.value) || 0), 1);
  target.innerHTML = safeRows
    .map((row) => {
      const width = Math.max(3, ((Number(row.value) || 0) / max) * 100);
      const valueText = options.money ? formatMoney(row.value) : formatNumber(row.value);
      return `
        <div class="bar-row">
          <div class="bar-label" title="${row.label}">${row.label}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div>
          <div class="bar-value">${valueText}</div>
        </div>
      `;
    })
    .join("");
}

function renderTable(targetId, columns, rows, emptyText = "Немає даних") {
  const target = qs(`#${targetId}`);
  if (!safeArray(rows).length) {
    target.innerHTML = createPlaceholder(emptyText);
    return;
  }

  target.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>${columns.map((column) => `<th>${column.label}</th>`).join("")}</tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (row) => `
                <tr>
                  ${columns
                    .map((column) => `<td>${column.render ? column.render(row) : row[column.key] ?? "n/a"}</td>`)
                    .join("")}
                </tr>
              `,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderSummary(report) {
  const summary = report.summary || {};
  const totalListings = Object.values(summary).reduce((sum, item) => sum + Number(item?.total_listings || 0), 0);
  const totalNew = Object.values(summary).reduce((sum, item) => sum + Number(item?.new_listings || 0), 0);
  const baselineText = report.baseline_mode ? "baseline / first report" : "comparison ready";

  const cards = [
    ["OLX", summary.olx?.total_listings || 0, "об'єктів"],
    ["Booking", summary.booking?.total_listings || 0, "об'єктів"],
    ["Airbnb", summary.airbnb?.total_listings || 0, "об'єктів"],
    ["Всього", totalListings, "об'єктів у звіті"],
    ["Нові записи", totalNew, "за поточний період"],
    ["Динаміка", baselineText, "статус порівняння"],
  ];

  qs("#summary-cards").innerHTML = cards
    .map(
      ([label, value, hint]) => `
        <article class="summary-card">
          <span>${label}</span>
          <strong>${typeof value === "number" ? formatNumber(value) : value}</strong>
          <small>${hint}</small>
        </article>
      `,
    )
    .join("");
}

function renderPeriods(report) {
  qs("#current-period").textContent = `${formatDateTime(report.period?.current?.start)} - ${formatDateTime(report.period?.current?.end)}`;
  qs("#previous-period").textContent = `${formatDateTime(report.period?.previous?.start)} - ${formatDateTime(report.period?.previous?.end)}`;
}

function renderGeneralStats(report) {
  const rows = Object.entries(report.summary || {}).map(([source, payload]) => ({
    source: SOURCE_LABELS[source] || source,
    total: payload.total_listings || 0,
    new: payload.new_listings || 0,
  }));

  renderBarChart(
    "source-count-chart",
    rows.map((row) => ({ label: row.source, value: row.total })),
  );
  renderTable("source-count-table", [
    { label: "Джерело", key: "source" },
    { label: "Всього об'єктів", render: (row) => formatNumber(row.total) },
    { label: "Нових об'єктів", render: (row) => formatNumber(row.new) },
  ], rows);
}

function renderPrices(report) {
  const prices = report.prices || {};
  const rows = Object.entries(prices).map(([source, payload]) => ({
    source: SOURCE_LABELS[source] || source,
    avg: payload.avg_price_uah,
    median: payload.median_price_uah,
    min: payload.min_price_uah,
    max: payload.max_price_uah,
    missing: payload.missing_price_count || 0,
    unsupported: payload.unsupported_currency_count || 0,
  }));

  renderBarChart("avg-price-chart", rows.map((row) => ({ label: row.source, value: row.avg })), { money: true });
  renderBarChart("median-price-chart", rows.map((row) => ({ label: row.source, value: row.median })), { money: true });
  renderTable("price-table", [
    { label: "Джерело", key: "source" },
    { label: "Середня", render: (row) => formatMoney(row.avg) },
    { label: "Медіанна", render: (row) => formatMoney(row.median) },
    { label: "Мін", render: (row) => formatMoney(row.min) },
    { label: "Макс", render: (row) => formatMoney(row.max) },
    { label: "Без ціни", render: (row) => formatNumber(row.missing) },
    { label: "Unsupported currency", render: (row) => formatNumber(row.unsupported) },
  ], rows);
}

function readableCharacteristicValue(metric, value) {
  const clean = String(value ?? "").replace(".00", "");
  const n = Number(clean);
  if (Number.isNaN(n)) return value ?? "n/a";

  if (metric === "rooms") return `${clean} кімн.`;
  if (metric === "bedrooms") return `${clean} спальн.`;
  if (metric === "bathrooms") return `${clean} ванн.`;
  if (metric === "max_guests" || metric === "guests") return `${clean} гост.`;
  return value;
}

function renderMiniList(items, metric) {
  if (!safeArray(items).length) return `<p class="muted">Немає даних</p>`;
  return `
    <p class="muted">
      ${items
        .map((item) => `${readableCharacteristicValue(metric, item.value)}: ${item.count} об'єктів`)
        .join("; ")}
    </p>
  `;
}

function characteristicPanel(title, subtitle, items, metric, emptyText) {
  const id = `chart-${Math.random().toString(36).slice(2)}`;
  const rows = safeArray(items).map((item) => ({
    label: readableCharacteristicValue(metric, item.value),
    value: item.count,
  }));

  setTimeout(() => renderBarChart(id, rows, { emptyText }), 0);
  return `
    <article class="panel">
      <div class="panel-header">
        <h3>${title}</h3>
        <p>${subtitle}</p>
      </div>
      <div id="${id}" class="chart"></div>
      ${renderMiniList(items, metric)}
    </article>
  `;
}

function renderCharacteristics(report) {
  const root = qs("#characteristics-grid");
  const data = report.popular_characteristics || {};
  const bookingHasData = ["bedrooms", "bathrooms", "guests"].some((key) => safeArray(data.booking?.[key]).length);

  root.innerHTML = [
    characteristicPanel("OLX: кількість кімнат", "Найчастіші значення rooms.", data.olx?.rooms, "rooms"),
    characteristicPanel("OLX: тип будинку", "Популярні house_type.", data.olx?.house_type, "house_type"),
    characteristicPanel("OLX: площа", "total_area_m2 розбито на діапазони.", data.olx?.total_area_range, "area"),
    bookingHasData
      ? characteristicPanel("Booking: характеристики", "Спальні, ванні кімнати та гості.", data.booking?.bedrooms, "bedrooms")
      : `
        <article class="panel">
          <div class="panel-header">
            <h3>Booking: характеристики</h3>
            <p>На поточному етапі дані по характеристиках Booking відсутні або ще не заповнені.</p>
          </div>
          ${createPlaceholder("Booking bedrooms, bathrooms та guests зараз порожні. Блок залишено в макеті для майбутніх даних.")}
        </article>
      `,
    characteristicPanel("Airbnb: спальні", "Найчастіші значення bedrooms.", data.airbnb?.bedrooms, "bedrooms"),
    characteristicPanel("Airbnb: ванні кімнати", "Найчастіші значення bathrooms.", data.airbnb?.bathrooms, "bathrooms"),
    characteristicPanel("Airbnb: гості", "Найчастіші значення max_guests.", data.airbnb?.max_guests, "max_guests"),
  ].join("");
}

function renderAmenities(report) {
  const rows = safeArray(report.popular_amenities?.top).map((item) => ({
    label: item.amenity,
    value: item.count,
  }));

  renderBarChart("amenities-chart", rows, { emptyText: "Немає даних по сервісах" });
  renderTable("amenities-table", [
    { label: "Сервіс", key: "label" },
    { label: "Кількість об'єктів", render: (row) => `${formatNumber(row.value)} об'єктів` },
  ], rows);
}

function renderLocations(report) {
  const locations = report.locations || {};
  qs("#locations-grid").innerHTML = Object.entries(locations)
    .map(([source, items]) => {
      const chartId = `location-${source}`;
      setTimeout(() => renderBarChart(chartId, safeArray(items).map((item) => ({ label: item.city, value: item.listings_count }))), 0);
      return `
        <article class="panel">
          <div class="panel-header">
            <h3>${SOURCE_LABELS[source] || source}</h3>
            <p>TOP 3 міста/локації за кількістю об'єктів.</p>
          </div>
          <div id="${chartId}" class="chart"></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Місто</th><th>Об'єктів</th><th>Середня ціна</th></tr></thead>
              <tbody>
                ${safeArray(items)
                  .map(
                    (item) => `
                      <tr>
                        <td>${item.city || "n/a"}</td>
                        <td>${formatNumber(item.listings_count)}</td>
                        <td>${formatMoney(item.avg_price_uah)}</td>
                      </tr>
                    `,
                  )
                  .join("") || `<tr><td colspan="3">Немає даних</td></tr>`}
              </tbody>
            </table>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderTrends(report) {
  const trends = report.trends || {};
  qs("#trends-block").innerHTML = Object.entries(trends)
    .map(([source, trend]) => {
      const isBaseline = trend.status === "baseline";
      return `
        <article class="trend-card">
          <span class="tag">${SOURCE_LABELS[source] || source}</span>
          ${
            isBaseline
              ? `<h3>Перший звіт</h3><p>${trend.message || "Даних для порівняння ще немає."}</p>`
              : `
                <h3>Динаміка доступна</h3>
                <p>Зміна середньої ціни: ${trend.price_change_pct ?? "n/a"}%</p>
                <p>Зміна кількості об'єктів: ${trend.count_change_pct ?? "n/a"}%</p>
              `
          }
        </article>
      `;
    })
    .join("");
}

function renderTopObjects(report) {
  const top = report.top_objects || {};
  const configs = {
    olx: [
      { label: "№", render: (_row, idx) => idx + 1 },
      { label: "Title", render: (row) => `<div class="title-cell">${row.title || "n/a"}</div>` },
      { label: "Location", render: (row) => row.city || "n/a" },
      { label: "Price", render: (row) => formatMoney(row.price_uah) },
      { label: "Promoted", render: (row) => (row.is_promoted ? "так" : "ні") },
      { label: "Score", render: (row) => (row.score === null || row.score === undefined ? "n/a" : Number(row.score).toFixed(4)) },
    ],
    booking: [
      { label: "№", render: (_row, idx) => idx + 1 },
      { label: "Title", render: (row) => `<div class="title-cell">${row.title || "n/a"}</div>` },
      { label: "City", render: (row) => row.city || "n/a" },
      { label: "Rating", render: (row) => row.rating ?? "n/a" },
      { label: "Reviews", render: (row) => row.reviews_count ?? "n/a" },
      { label: "Price", render: (row) => formatMoney(row.price) },
    ],
    airbnb: [
      { label: "№", render: (_row, idx) => idx + 1 },
      { label: "Title", render: (row) => `<div class="title-cell">${row.title || "n/a"}</div>` },
      { label: "City", render: (row) => row.city || "n/a" },
      { label: "Rating", render: (row) => row.rating ?? "n/a" },
      { label: "Reviews", render: (row) => row.reviews_count ?? "n/a" },
      { label: "Price", render: (row) => formatMoney(row.price_per_night) },
    ],
  };

  qs("#top-objects").innerHTML = Object.entries(configs)
    .map(([source, columns]) => {
      const items = safeArray(top[source]);
      return `
        <article class="panel">
          <div class="panel-header">
            <h3>${SOURCE_LABELS[source]}</h3>
            <p>${source === "olx" ? "Скор: promoted + новизна + близькість до медіанної ціни." : "Сортування: rating DESC, reviews_count DESC."}</p>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr>${columns.map((column) => `<th>${column.label}</th>`).join("")}</tr></thead>
              <tbody>
                ${items
                  .map(
                    (row, idx) => `
                      <tr>${columns.map((column) => `<td>${column.render(row, idx)}</td>`).join("")}</tr>
                    `,
                  )
                  .join("") || `<tr><td colspan="${columns.length}">Немає даних</td></tr>`}
              </tbody>
            </table>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderConclusions(report) {
  const notes = [];
  if (report.baseline_mode) {
    notes.push("Це baseline-звіт: порівняння з попереднім періодом ще не показує відсоткову динаміку.");
  }
  if (!safeArray(report.popular_characteristics?.booking?.bedrooms).length) {
    notes.push("У Booking зараз відсутні або не заповнені характеристики bedrooms, bathrooms та guests.");
  }

  const missingPriceSources = Object.entries(report.prices || {})
    .filter(([, payload]) => Number(payload.missing_price_count || 0) > 0)
    .map(([source, payload]) => `${SOURCE_LABELS[source] || source}: ${payload.missing_price_count}`);
  if (missingPriceSources.length) {
    notes.push(`Є записи без ціни: ${missingPriceSources.join(", ")}.`);
  }

  const airbnbMax = report.prices?.airbnb?.max_price_uah;
  const airbnbMedian = report.prices?.airbnb?.median_price_uah;
  if (airbnbMax && airbnbMedian && airbnbMax > airbnbMedian * 5) {
    notes.push("В Airbnb є потенційні цінові викиди: максимальна ціна суттєво вища за медіанну.");
  }

  qs("#conclusions").innerHTML = `<ul>${notes.map((note) => `<li>${note}</li>`).join("")}</ul>`;
}

function renderReport(report) {
  renderPeriods(report);
  renderSummary(report);
  renderGeneralStats(report);
  renderPrices(report);
  renderCharacteristics(report);
  renderAmenities(report);
  renderLocations(report);
  renderTrends(report);
  renderTopObjects(report);
  renderConclusions(report);
}

async function loadReport() {
  try {
    const response = await fetch(REPORT_JSON_FILE, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    renderReport(await response.json());
  } catch (error) {
    qs("#load-alert").classList.remove("hidden");
    console.warn("Automatic local JSON loading failed. Use file input fallback.", error);
  }
}

qs("#json-file-input").addEventListener("change", (event) => {
  const [file] = event.target.files || [];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const report = JSON.parse(reader.result);
    qs("#load-alert").classList.add("hidden");
    renderReport(report);
  };
  reader.readAsText(file, "utf-8");
});

loadReport();
