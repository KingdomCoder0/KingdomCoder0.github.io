(() => {
    "use strict";

    const data = window.GLOBAL_REACH_DATA;
    const isoNumeric = window.ISO3166_ALPHA3_TO_NUMERIC;

    if (!window.d3 || !window.topojson || !data || !isoNumeric) {
        console.error("Global Reach dependencies or data are missing.");
        const loading = document.getElementById("loading");
        if (loading) loading.textContent = "The globe could not be initialised.";
        return;
    }

    const storeDownloads = data.storeDownloads;
    const countryNames = data.countryNames || {};
    const downloadCountries = new Set(Object.values(storeDownloads).flat());

    const storeColors = {
        "Microsoft Store": "#00A4EF",
        "Huawei AppGallery": "#CF0A2C",
        "Amazon Appstore": "#FF9900",
        "Snap Store": "#E95420"
    };

    const multipleStoresColor = "#A78BFA";
    const noDownloadsColor = "#343B46";

    const numericToAlpha3 = new Map(
        Object.entries(isoNumeric).map(([alpha3, numeric]) => [numeric, alpha3])
    );

    const storesByCountry = new Map();
    for (const [store, codes] of Object.entries(storeDownloads)) {
        for (const code of codes) {
            if (!storesByCountry.has(code)) storesByCountry.set(code, []);
            storesByCountry.get(code).push(store);
        }
    }

    // Validate all tracked codes against the complete ISO table.
    for (const code of downloadCountries) {
        if (!isoNumeric[code]) {
            console.warn(`Unknown ISO 3166-1 alpha-3 code in store data: ${code}`);
        }
    }

    const downloadCountryIds = new Set(
        [...downloadCountries]
            .map(code => isoNumeric[code])
            .filter(Boolean)
    );

    const width = 900;
    const height = 620;
    const rotationSpeed = 0.0025; // degrees per millisecond

    const svg = d3.select("#globe");
    const tooltip = document.getElementById("tooltip");
    const countryInfo = document.getElementById("country-info");
    const countryList = document.getElementById("country-list");
    const rotationButton = document.getElementById("rotation-toggle");
    const loading = document.getElementById("loading");
    const globeContainer = document.querySelector(".globe-container");

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const projection = d3.geoOrthographic()
        .scale(255)
        .translate([width / 2, height / 2])
        .clipAngle(90);

    const path = d3.geoPath().projection(projection);
    const graticule = d3.geoGraticule();

    let countryFeatures = [];
    let featureByCode = new Map();
    let isDragging = false;
    let rotationEnabled = !reducedMotionQuery.matches;
    let rotationTimer = null;
    let previousElapsed = 0;

    const globeGroup = svg.append("g");

    const sphere = globeGroup.append("path")
        .datum({ type: "Sphere" })
        .attr("class", "sphere");

    const grid = globeGroup.append("path")
        .datum(graticule())
        .attr("class", "graticule");

    const countriesGroup = globeGroup.append("g");

    function numericCountryId(feature) {
        return String(feature.id).padStart(3, "0");
    }

    function alpha3ForFeature(feature) {
        return numericToAlpha3.get(numericCountryId(feature)) || null;
    }

    function nameForFeature(feature) {
        const code = alpha3ForFeature(feature);
        return feature.properties?.name || countryNames[code] || code || "Unknown";
    }

    function storesForCode(code) {
        return storesByCountry.get(code) || [];
    }

    function fillForFeature(feature) {
        const code = alpha3ForFeature(feature);
        if (!code) return noDownloadsColor;

        const stores = storesForCode(code);
        if (stores.length === 0) return noDownloadsColor;
        if (stores.length > 1) return multipleStoresColor;

        return storeColors[stores[0]] || noDownloadsColor;
    }

    function drawGlobe() {
        sphere.attr("d", path);
        grid.attr("d", path);
        countriesGroup.selectAll("path.country").attr("d", path);
    }

    function addLegend() {
        const legend = document.getElementById("globe-legend");
        legend.replaceChildren();

        const items = [
            ...Object.entries(storeColors).map(([name, color]) => ({ name, color })),
            { name: "Multiple stores", color: multipleStoresColor },
            { name: "No recorded downloads", color: noDownloadsColor }
        ];

        for (const item of items) {
            const wrapper = document.createElement("div");
            wrapper.className = "legend-item";

            const swatch = document.createElement("span");
            swatch.className = "legend-color";
            swatch.style.backgroundColor = item.color;

            const label = document.createElement("span");
            label.textContent = item.name;

            wrapper.append(swatch, label);
            legend.append(wrapper);
        }
    }

    function addPlatformRows(parent, stores) {
        if (!stores.length) return;

        const list = document.createElement("div");
        list.className = "platform-list";

        for (const store of stores) {
            const row = document.createElement("div");
            row.className = "platform-item";

            const dot = document.createElement("span");
            dot.className = "platform-dot";
            dot.style.backgroundColor = storeColors[store] || noDownloadsColor;

            const label = document.createElement("span");
            label.textContent = store;

            row.append(dot, label);
            list.append(row);
        }

        parent.append(list);
    }

    function showCountryInfo(feature) {
        const code = alpha3ForFeature(feature);
        const name = nameForFeature(feature);
        const stores = code ? storesForCode(code) : [];

        countryInfo.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = name;

        const description = document.createElement("p");
        description.textContent = stores.length
            ? "Downloads have been reported in this country or territory."
            : "No downloads have been recorded in the currently tracked store data.";

        countryInfo.append(heading, description);

        if (stores.length) {
            addPlatformRows(countryInfo, stores);
        }
    }

    function selectCountry(feature) {
        countriesGroup.selectAll("path.country")
            .classed("selected", item => item === feature);

        showCountryInfo(feature);
    }

    function positionTooltip(event) {
        const bounds = globeContainer.getBoundingClientRect();
        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;

        let left = event.clientX - bounds.left + 12;
        let top = event.clientY - bounds.top + 12;

        left = Math.max(8, Math.min(left, bounds.width - tooltipWidth - 8));
        top = Math.max(8, Math.min(top, bounds.height - tooltipHeight - 8));

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
    }

    function showTooltip(event, feature) {
        const code = alpha3ForFeature(feature);
        const stores = code ? storesForCode(code) : [];
        const name = nameForFeature(feature);

        tooltip.replaceChildren();

        const heading = document.createElement("strong");
        heading.textContent = name;
        tooltip.append(heading);

        const detail = document.createElement("div");
        detail.className = "tooltip-stores";
        detail.textContent = stores.length
            ? `Reported by: ${stores.join(", ")}`
            : "No recorded downloads";
        tooltip.append(detail);

        tooltip.style.display = "block";
        positionTooltip(event);
    }

    function hideTooltip() {
        tooltip.style.display = "none";
    }

    function buildCountryList() {
        countryList.replaceChildren();

        const entries = [...downloadCountries]
            .map(code => ({
                code,
                name: countryNames[code] || featureByCode.get(code)?.properties?.name || code
            }))
            .sort((a, b) => a.name.localeCompare(b.name));

        for (const entry of entries) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "country-tag";
            button.textContent = entry.name;
            button.setAttribute("aria-label", `${entry.name}, view reporting platforms`);

            button.addEventListener("click", () => {
                const feature = featureByCode.get(entry.code);
                if (feature) {
                    selectCountry(feature);
                    const center = d3.geoCentroid(feature);
                    projection.rotate([-center[0], -center[1], 0]);
                    drawGlobe();
                    countryInfo.scrollIntoView({ behavior: reducedMotionQuery.matches ? "auto" : "smooth", block: "nearest" });
                } else {
                    countryInfo.replaceChildren();
                    const heading = document.createElement("h3");
                    heading.textContent = entry.name;
                    const message = document.createElement("p");
                    message.textContent = `Downloads have been reported by: ${storesForCode(entry.code).join(", ")}. The current map boundary dataset does not provide a separate visible feature for this territory.`;
                    countryInfo.append(heading, message);
                }
            });

            countryList.append(button);
        }
    }

    function updateRotationButton() {
        rotationButton.textContent = `Auto-rotation: ${rotationEnabled ? "On" : "Off"}`;
        rotationButton.setAttribute("aria-pressed", String(rotationEnabled));
    }

    function startRotation() {
        if (rotationTimer || !rotationEnabled) return;

        previousElapsed = 0;
        rotationTimer = d3.timer(elapsed => {
            if (previousElapsed === 0) {
                previousElapsed = elapsed;
                return;
            }

            const delta = elapsed - previousElapsed;
            previousElapsed = elapsed;

            if (!rotationEnabled || isDragging || document.hidden) return;

            const current = projection.rotate();
            projection.rotate([
                current[0] + rotationSpeed * delta,
                current[1],
                current[2]
            ]);

            drawGlobe();
        });
    }

    function stopRotation() {
        if (rotationTimer) {
            rotationTimer.stop();
            rotationTimer = null;
        }
        previousElapsed = 0;
    }

    function setRotationEnabled(enabled) {
        rotationEnabled = Boolean(enabled);
        updateRotationButton();

        if (rotationEnabled) {
            startRotation();
        } else {
            stopRotation();
        }
    }

    rotationButton.addEventListener("click", () => {
        // A click is an explicit user choice, including on reduced-motion devices.
        setRotationEnabled(!rotationEnabled);
    });

    function onReducedMotionChange(event) {
        // If the operating-system preference changes to reduced motion,
        // stop automatic movement. The visitor can still explicitly turn it on.
        if (event.matches) {
            setRotationEnabled(false);
        }
    }

    if (typeof reducedMotionQuery.addEventListener === "function") {
        reducedMotionQuery.addEventListener("change", onReducedMotionChange);
    } else if (typeof reducedMotionQuery.addListener === "function") {
        reducedMotionQuery.addListener(onReducedMotionChange);
    }

    document.getElementById("reset-globe").addEventListener("click", () => {
        projection.rotate([0, 0, 0]);
        countriesGroup.selectAll("path.country").classed("selected", false);

        countryInfo.replaceChildren();
        const heading = document.createElement("h3");
        heading.textContent = "Explore the globe";
        const message = document.createElement("p");
        message.textContent = "Hover over a country or territory to see its name and reporting platforms. Select it for more information.";
        countryInfo.append(heading, message);

        hideTooltip();
        drawGlobe();
    });

    const drag = d3.drag()
        .on("start", () => {
            isDragging = true;
        })
        .on("drag", event => {
            const rotation = projection.rotate();

            projection.rotate([
                rotation[0] + event.dx * 0.5,
                Math.max(-85, Math.min(85, rotation[1] - event.dy * 0.5)),
                rotation[2]
            ]);

            drawGlobe();
        })
        .on("end", () => {
            isDragging = false;
        });

    svg.call(drag);

    async function initialiseGlobe() {
        try {
            const world = await d3.json(
                "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json"
            );

            countryFeatures = topojson.feature(
                world,
                world.objects.countries
            ).features;

            featureByCode = new Map();

            for (const feature of countryFeatures) {
                const code = alpha3ForFeature(feature);
                if (code) featureByCode.set(code, feature);
            }

            countriesGroup.selectAll("path.country")
                .data(countryFeatures)
                .join("path")
                .attr("class", "country")
                .attr("fill", fillForFeature)
                .attr("d", path)
                .attr("tabindex", 0)
                .attr("role", "button")
                .attr("aria-label", feature => {
                    const code = alpha3ForFeature(feature);
                    const stores = code ? storesForCode(code) : [];
                    return stores.length
                        ? `${nameForFeature(feature)}. Downloads reported by ${stores.join(", ")}.`
                        : `${nameForFeature(feature)}. No recorded downloads.`;
                })
                .on("pointermove", (event, feature) => showTooltip(event, feature))
                .on("pointerleave", hideTooltip)
                .on("click", (event, feature) => {
                    event.stopPropagation();
                    selectCountry(feature);
                })
                .on("keydown", (event, feature) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectCountry(feature);
                    }
                });

            drawGlobe();
            addLegend();
            buildCountryList();

            document.getElementById("country-count").textContent =
                downloadCountries.size;

            loading.hidden = true;

            updateRotationButton();
            if (rotationEnabled) startRotation();

        } catch (error) {
            console.error("Failed to load globe:", error);
            loading.textContent =
                "Unable to load the globe. Please check your internet connection and try again.";
        }
    }

    addLegend();
    updateRotationButton();
    initialiseGlobe();
})();
