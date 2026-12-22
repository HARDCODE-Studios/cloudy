(function ($) {
    const state = {
        user: null,
        confirmHandler: null,
        toastTimer: null,
        authRefreshPromise: null,
        isAnalyzing: false,
        pendingPhoto: null,
        previewUrl: "",
        deferredInstallPrompt: null,
        appUrl: $("body").data("app-url") || "",
        csrfToken: $("body").data("csrf-token") || "",
        latestAnalysisCard: null,
        latestAnalysisSightingId: null,
        latestAnalysisImageUrl: "",
        bankItems: [],
        cloudBankFilter: "all",
        analytics: null,
        shapeStudio: {
            selectedId: null,
            pickerIndex: 0,
            pickerView: "stack",
            strokeColor: "#ffb34d",
            strokeWidth: 6,
            brushType: "marker",
            isDrawing: false,
            panMode: false,
            strokesById: {},
            redoById: {},
            view: {
                scale: 1,
                rotation: 0,
                offsetX: 0,
                offsetY: 0,
                activePointers: {},
                gesture: null,
            },
        },
        preferences: {
            heightUnit: "metric",
            temperatureUnit: "metric",
        },
    };

    const initialUser = $("body").data("user");
    state.user = initialUser && initialUser.id ? initialUser : null;

    const cloudBankIcon = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 7a2 2 0 0 1 2-2h14v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"></path>
            <path d="M16 5v14"></path>
            <path d="M7 9h5"></path>
        </svg>
    `;

    const homeIcon = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 11.5 12 4l9 7.5"></path>
            <path d="M5 10.5V20h14v-9.5"></path>
            <path d="M9 20v-6h6v6"></path>
        </svg>
    `;

    const cloudFieldGuide = {
        cirrus: {
            band: "high",
            cues: ["Thin streaks", "Fibrous ice-crystal texture", "Often ahead of a front"],
            lookalikes: ["Cirrostratus", "Cirrocumulus"],
            scenes: [
                { title: "Feathered strands", caption: "Long ice wisps stretched by strong upper winds.", scene: "wispy", imageUrl: "https://blog.nature.org/wp-content/uploads/2020/09/14840982379_1cbfe213b1_h-1260x708.jpg" },
                { title: "Mare's tails", caption: "Streamer-like edges that taper out dramatically.", scene: "wispy", imageUrl: "https://earthsky.org/upl/2021/07/KellyKizerWhitt_MaresTailsClouds_CirrusUncinus_July19_2021-scaled-e1626788345262.jpg" },
                { title: "Frontal preview", caption: "High cloud threads thickening before weather changes.", scene: "layered" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Cirrus_clouds",
        },
        cirrostratus: {
            band: "high",
            cues: ["Milky veil", "Sun or moon halo", "Whole-sky sheet"],
            lookalikes: ["Cirrus", "Altostratus"],
            scenes: [
                { title: "Halo veil", caption: "Thin ice sheet that can create a ring around the sun.", scene: "layered" },
                { title: "Bright wash", caption: "Sky looks glazed over instead of sharply blue.", scene: "wispy" },
                { title: "Incoming system", caption: "A smoother high layer before widespread rain.", scene: "layered" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Cirrostratus",
        },
        cirrocumulus: {
            band: "high",
            cues: ["Small ripples", "Tiny white grains", "No dark bases"],
            lookalikes: ["Altocumulus", "Cirrus"],
            scenes: [
                { title: "Mackerel sky", caption: "Tiny repeated puffs across a high cold level.", scene: "ripples" },
                { title: "Ice ripple bands", caption: "Wave-like pattern with lots of spacing.", scene: "ripples" },
                { title: "Upper-air texture", caption: "Looks delicate compared with chunkier mid-level clouds.", scene: "wispy" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Cirrocumulus",
        },
        altostratus: {
            band: "middle",
            cues: ["Grey-blue sheet", "Sun appears as a dim disc", "Uniform spread"],
            lookalikes: ["Cirrostratus", "Nimbostratus"],
            scenes: [
                { title: "Soft grey blanket", caption: "A broad mid-level layer with muted sunlight.", scene: "layered" },
                { title: "Dulled sun", caption: "You can sense the sun but not its sharp edges.", scene: "layered" },
                { title: "Rain precursor", caption: "Often thickens ahead of a longer wet spell.", scene: "layered" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Altostratus",
        },
        altocumulus: {
            band: "middle",
            cues: ["Rounded patches", "Mid-level shadows", "Rows or clusters"],
            lookalikes: ["Cirrocumulus", "Stratocumulus"],
            scenes: [
                { title: "Patchy field", caption: "White and grey clumps across the mid sky.", scene: "puffy" },
                { title: "Wave bands", caption: "Cloud rows shaped by atmospheric waves.", scene: "ripples" },
                { title: "Storm hint", caption: "Can point to instability on warm humid afternoons.", scene: "puffy" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Altocumulus",
        },
        stratus: {
            band: "low",
            cues: ["Flat grey base", "Fog-like layer", "Weak drizzle possible"],
            lookalikes: ["Nimbostratus", "Fog"],
            scenes: [
                { title: "Low ceiling", caption: "A dull low layer that covers the whole sky.", scene: "layered" },
                { title: "Drizzle deck", caption: "Grey cloud base close to the ground.", scene: "mist" },
                { title: "Morning sheet", caption: "Low stable moisture trapped under calmer air.", scene: "mist" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Stratus",
        },
        stratocumulus: {
            band: "low",
            cues: ["Low lumpy rolls", "Broken grey-white deck", "Sun breaks in spots"],
            lookalikes: ["Altocumulus", "Stratus"],
            scenes: [
                { title: "Low rolls", caption: "Chunky low clouds with repeated rounded tops.", scene: "puffy" },
                { title: "Patchy cover", caption: "A low deck broken into broad cloud masses.", scene: "layered" },
                { title: "Cool marine feel", caption: "Common in stable air over or near the ocean.", scene: "mist" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Stratocumulus",
        },
        nimbostratus: {
            band: "low-mid",
            cues: ["Dark featureless layer", "Steady rain", "Diffuse light"],
            lookalikes: ["Altostratus", "Stratus"],
            scenes: [
                { title: "Rain shield", caption: "Deep wet layer built for long-lasting precipitation.", scene: "storm" },
                { title: "Grey day", caption: "Sky becomes flat, dark, and persistent.", scene: "layered" },
                { title: "Soaked horizon", caption: "Lower atmosphere looks washed out by falling rain.", scene: "mist" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Nimbostratus",
        },
        cumulus: {
            band: "low",
            cues: ["Cotton-ball tops", "Flat base", "Sunlit edges"],
            lookalikes: ["Towering Cumulus", "Stratocumulus"],
            scenes: [
                { title: "Fair-weather puffs", caption: "Classic bright heaps with a flat condensation base.", scene: "puffy" },
                { title: "Growing thermals", caption: "Puffs bubble upward as the ground heats the air.", scene: "puffy" },
                { title: "Blue-sky spacing", caption: "Individual clouds separated by clear gaps.", scene: "puffy" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Cumulus_clouds",
        },
        "towering cumulus": {
            band: "vertical",
            cues: ["Tall cauliflower towers", "Strong vertical growth", "Darkening underside"],
            lookalikes: ["Cumulus", "Cumulonimbus"],
            scenes: [
                { title: "Explosive growth", caption: "Thermals are strong enough to build a serious tower.", scene: "puffy" },
                { title: "Storm building", caption: "A cumulus cloud rising toward thunderstorm status.", scene: "storm" },
                { title: "Crisp vertical edges", caption: "Sharp towering columns under a bright sky.", scene: "puffy" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Towering_cumulus",
        },
        cumulonimbus: {
            band: "vertical",
            cues: ["Tower with anvil", "Dark base", "Rain shafts or lightning"],
            lookalikes: ["Towering Cumulus", "Nimbostratus"],
            scenes: [
                { title: "Thunderstorm core", caption: "Deep vertical cloud reaching cold upper levels.", scene: "storm" },
                { title: "Anvil top", caption: "Upper winds flatten the summit into a spreading shield.", scene: "storm" },
                { title: "Heavy downpour", caption: "Rain, hail, lightning, and gust fronts can all appear.", scene: "storm" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Cumulonimbus_clouds",
        },
        fog: {
            band: "surface",
            cues: ["Ground-touching cloud", "Very low visibility", "Muted horizon"],
            lookalikes: ["Stratus", "Mist"],
            scenes: [
                { title: "Ground cloud", caption: "Cloud base settles right onto the surface.", scene: "mist" },
                { title: "Diffuse world", caption: "Contrast and distance disappear into moisture.", scene: "mist" },
                { title: "Dew-point match", caption: "Air temperature and dew point close the gap.", scene: "mist" },
            ],
            commons: "https://commons.wikimedia.org/wiki/Category:Fog",
        },
    };

    const cloudWeatherSequences = {
        cirrus: {
            before: "Often the first high cloud ahead of a warm front.",
            now: "Thin ice streaks, usually with little or no rain.",
            after: "Can thicken into cirrostratus, then lower wet cloud.",
        },
        cirrostratus: {
            before: "Often follows cirrus as a front approaches.",
            now: "A milky ice veil, sometimes with a halo.",
            after: "Often lowers into altostratus and steadier rain.",
        },
        cirrocumulus: {
            before: "May appear with other high ice cloud.",
            now: "Small high ripples, usually dry at the ground.",
            after: "Can fade, or thicken if a larger system is coming.",
        },
        altostratus: {
            before: "Often follows high cloud as a system thickens.",
            now: "A grey-blue sheet with a dim sun.",
            after: "Often thickens into nimbostratus and longer rain.",
        },
        altocumulus: {
            before: "Can follow fair cumulus or a changing mid-level sky.",
            now: "Mid-level patches, rolls, or waves.",
            after: "May stay fair, or grow if the air turns unstable.",
        },
        stratus: {
            before: "Often follows fog lifting, or moist stable air.",
            now: "A low grey layer, sometimes with drizzle.",
            after: "May lift into stratocumulus, or thicken into rain cloud.",
        },
        stratocumulus: {
            before: "Common after cumulus spreads out under stable air.",
            now: "A low lumpy deck with sun breaks.",
            after: "Often stays dry, or thickens into a greyer layer.",
        },
        nimbostratus: {
            before: "Often follows thickening altostratus.",
            now: "A deep rain layer with steady precipitation.",
            after: "Rain eases as the layer breaks or lifts.",
        },
        cumulus: {
            before: "Builds as the ground heats the air.",
            now: "Detached heaps with flat bases, usually fair.",
            after: "May fade by evening, or grow into towering cumulus.",
        },
        "towering cumulus": {
            before: "Grows from ordinary cumulus in unstable air.",
            now: "Tall cauliflower towers, showers possible.",
            after: "May fade, or become cumulonimbus with storms.",
        },
        cumulonimbus: {
            before: "Usually grows from towering cumulus.",
            now: "A deep storm cloud with rain, gusts, or lightning.",
            after: "Leaves anvil debris, then a cooler, clearer sky.",
        },
        fog: {
            before: "Forms as air cools to the dew point.",
            now: "Cloud at ground level with poor visibility.",
            after: "May lift into stratus as the air warms.",
        },
    };

    const wmoCloudGeneraUrl = "https://cloudatlas.wmo.int/en/clouds-genera.html";

    const cloudComparisons = {
        cirrus: [
            { name: "Cirrostratus", difference: "Cirrus is detached and fibrous; cirrostratus forms a much broader veil, often with a halo." },
            { name: "Cirrocumulus", difference: "Cirrus is mainly filament-like; cirrocumulus is divided into very small ripples or cloudlets." },
        ],
        cirrostratus: [
            { name: "Altostratus", difference: "Cirrostratus is a thin ice veil and may produce a halo; altostratus is a denser grey-blue sheet." },
            { name: "Cirrus", difference: "Cirrostratus covers a broad area; cirrus remains detached in fibres, hooks, or streaks." },
        ],
        cirrocumulus: [
            { name: "Altocumulus", difference: "Cirrocumulus elements are very small and usually unshaded; altocumulus elements look larger and often have shading." },
            { name: "Cirrus", difference: "Cirrocumulus is visibly rippled or subdivided; cirrus is predominantly fibrous or silky." },
        ],
        altostratus: [
            { name: "Cirrostratus", difference: "Altostratus is thicker and greyer; cirrostratus is a thinner whitish veil that may create a halo." },
            { name: "Nimbostratus", difference: "Altostratus may leave the sun faintly visible; nimbostratus is thicker and associated with widespread precipitation." },
        ],
        altocumulus: [
            { name: "Cirrocumulus", difference: "Altocumulus elements appear larger and commonly show shading; cirrocumulus elements are tiny and mostly white." },
            { name: "Stratocumulus", difference: "Altocumulus is higher with smaller apparent elements; stratocumulus is lower with broader rolls or patches." },
        ],
        stratus: [
            { name: "Fog", difference: "They have a similar uniform appearance, but fog touches the ground while stratus has a base above it." },
            { name: "Stratocumulus", difference: "Stratus is comparatively smooth and uniform; stratocumulus has visible rounded elements or rolls." },
        ],
        stratocumulus: [
            { name: "Altocumulus", difference: "Stratocumulus is lower and its elements look larger; altocumulus sits higher with smaller apparent elements." },
            { name: "Stratus", difference: "Stratocumulus contains rounded masses or rolls; stratus is a more uniform layer." },
        ],
        nimbostratus: [
            { name: "Altostratus", difference: "Nimbostratus is thicker, hides the sun, and produces widespread precipitation; altostratus is usually lighter." },
            { name: "Cumulonimbus", difference: "Nimbostratus is a broad layered rain cloud; cumulonimbus has strong vertical structure and more localized heavy weather." },
        ],
        cumulus: [
            { name: "Stratocumulus", difference: "Cumulus forms detached domes with clear gaps; stratocumulus forms a joined or broken layer." },
            { name: "Cumulus congestus", difference: "Ordinary cumulus is relatively shallow; congestus grows strongly upward and is often taller than it is wide." },
        ],
        "towering cumulus": [
            { name: "Cumulus humilis", difference: "Cumulus congestus has pronounced cauliflower towers; humilis remains shallow and fair-weather in character." },
            { name: "Cumulonimbus", difference: "Congestus keeps crisp upper outlines; cumulonimbus develops a fibrous or striated icy top, often an anvil." },
        ],
        cumulonimbus: [
            { name: "Cumulus congestus", difference: "Cumulonimbus shows ice in a fibrous, striated, or anvil-shaped top; congestus retains sharper liquid-cloud outlines." },
            { name: "Nimbostratus", difference: "Cumulonimbus is a deep convective tower; nimbostratus is a broad, largely featureless precipitation layer." },
        ],
        fog: [
            { name: "Low stratus", difference: "Fog is in contact with the ground; low stratus has a visible base above the surface." },
        ],
    };

    const imgwDatasetUrl = "https://danepubliczne.imgw.pl/en/repository/Artificial-neural-networks-in-automatic-image-classifications-of-cloud-from-ground-based-observations-using-deep-learning-models";
    const imgwLicenseUrl = "https://creativecommons.org/licenses/by/4.0/";
    const verifiedCloudExamples = {
        cirrus: ["cirrus-1.webp", "cirrus-2.webp"],
        cirrostratus: ["cirrostratus-1.webp", "cirrostratus-2.webp"],
        cirrocumulus: ["cirrocumulus-1.webp", "cirrocumulus-2.webp"],
        altocumulus: ["altocumulus-1.webp", "altocumulus-2.webp"],
        altostratus: ["altostratus-1.webp", "altostratus-2.webp"],
        stratus: ["stratus-1.webp", "stratus-2.webp"],
        stratocumulus: ["stratocumulus-1.webp", "stratocumulus-2.webp"],
        nimbostratus: ["nimbostratus-1.webp", "nimbostratus-2.webp"],
        cumulus: ["cumulus-1.webp", "cumulus-2.webp"],
        cumulonimbus: ["cumulonimbus-1.webp", "cumulonimbus-2.webp"],
    };

    const atmosphereBands = [
        { key: "high", label: "High clouds", range: "6-13 km", meta: "Cirrus, cirrostratus, cirrocumulus" },
        { key: "middle", label: "Middle clouds", range: "2-7 km", meta: "Altostratus, altocumulus" },
        { key: "low-mid", label: "Low to middle", range: "0.5-4 km", meta: "Nimbostratus spans layers" },
        { key: "low", label: "Low clouds", range: "0-2 km", meta: "Stratus, stratocumulus, cumulus base" },
        { key: "vertical", label: "Vertical towers", range: "0.5-12+ km", meta: "Towering cumulus, cumulonimbus" },
        { key: "surface", label: "Surface layer", range: "0 km", meta: "Fog and ground cloud" },
    ];

    function randomBetween(min, max) {
        return min + (Math.random() * (max - min));
    }

    function initializeUploadIllustration() {
        const illustration = document.querySelector(".upload-illustration");
        if (!illustration) {
            return;
        }

        const illustrationWidth = illustration.clientWidth || 320;
        const illustrationHeight = illustration.clientHeight || 175;
        const cloudOneWidth = randomBetween(46, 76);
        const cloudOneHeight = cloudOneWidth * (24 / 56);
        const cloudTwoWidth = randomBetween(36, 62);
        const cloudTwoHeight = cloudTwoWidth * (18 / 44);
        const sunSize = randomBetween(84, 118);
        const sunMaxX = Math.max(8, illustrationWidth - sunSize - 8);
        const sunMaxY = Math.max(8, illustrationHeight - sunSize - 8);
        const cloudOneMaxX = Math.max(4, illustrationWidth - (cloudOneWidth + 64));
        const cloudOneMaxY = Math.max(4, illustrationHeight - (cloudOneHeight + 18));
        const cloudTwoMaxX = Math.max(4, illustrationWidth - (cloudTwoWidth + 34));
        const cloudTwoMaxY = Math.max(4, illustrationHeight - (cloudTwoHeight + 16));

        illustration.style.setProperty("--upload-sun-x", `${randomBetween(8, sunMaxX).toFixed(1)}px`);
        illustration.style.setProperty("--upload-sun-y", `${randomBetween(6, sunMaxY).toFixed(1)}px`);
        illustration.style.setProperty("--upload-sun-size", `${sunSize.toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-one-width", `${cloudOneWidth.toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-one-height", `${cloudOneHeight.toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-one-x", `${randomBetween(4, cloudOneMaxX).toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-one-y", `${randomBetween(8, cloudOneMaxY).toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-two-width", `${cloudTwoWidth.toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-two-height", `${cloudTwoHeight.toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-two-x", `${randomBetween(4, cloudTwoMaxX).toFixed(1)}px`);
        illustration.style.setProperty("--upload-cloud-two-y", `${randomBetween(8, cloudTwoMaxY).toFixed(1)}px`);

        window.requestAnimationFrame(() => {
            illustration.classList.add("is-ready");
        });
    }

    function cloudDisplayNames(primaryType, cloudFamily, bandKey) {
        const band = atmosphereBands.find((b) => b.key === bandKey);
        const parts = [primaryType, cloudFamily];
        if (band && band.label) parts.push(band.label);
        return parts.filter(Boolean).join(" · ");
    }

    const cloudAtlasExamples = [
        {
            key: "cirro",
            label: "Cirro Family",
            note: "Highest icy cloud forms",
            items: [
                { name: "Cirrus", href: imgwDatasetUrl, thumb: "assets/img/reference/cirrus-1.webp", caption: "High wispy ice-crystal streaks." },
                { name: "Cirrocumulus", href: imgwDatasetUrl, thumb: "assets/img/reference/cirrocumulus-1.webp", caption: "Small ripples and grainy high-cloud patches." },
                { name: "Cirrostratus", href: imgwDatasetUrl, thumb: "assets/img/reference/cirrostratus-1.webp", caption: "Thin bright veil that can make halos." },
            ],
        },
        {
            key: "alto",
            label: "Alto Family",
            note: "Middle-level sheet and patch clouds",
            items: [
                { name: "Altocumulus", href: imgwDatasetUrl, thumb: "assets/img/reference/altocumulus-1.webp", caption: "Mid-level clumps, rolls, and textured patches." },
                { name: "Altostratus", href: imgwDatasetUrl, thumb: "assets/img/reference/altostratus-1.webp", caption: "Grey-blue sheet with a dim sun behind it." },
            ],
        },
        {
            key: "cumulo",
            label: "Cumulo Family",
            note: "Heap clouds from fair weather to storms",
            items: [
                { name: "Cumulus", href: imgwDatasetUrl, thumb: "assets/img/reference/cumulus-1.webp", caption: "Detached heaps with bright tops and flatter bases." },
                { name: "Cumulonimbus", href: imgwDatasetUrl, thumb: "assets/img/reference/cumulonimbus-1.webp", caption: "Deep storm cloud with strong vertical growth." },
            ],
        },
        {
            key: "strato",
            label: "Strato Family",
            note: "Layered clouds from low decks to rain shields",
            items: [
                { name: "Stratus", href: imgwDatasetUrl, thumb: "assets/img/reference/stratus-1.webp", caption: "Flat low layer that can blur into fog." },
                { name: "Stratocumulus", href: imgwDatasetUrl, thumb: "assets/img/reference/stratocumulus-1.webp", caption: "Low lumpy deck with broad rounded elements." },
                { name: "Nimbostratus", href: imgwDatasetUrl, thumb: "assets/img/reference/nimbostratus-1.webp", caption: "Deep rain layer for steady wet weather." },
            ],
        },
    ];

    function loadPreferences() {
        const stored = window.localStorage.getItem("cloudify-preferences")
            || window.localStorage.getItem("cloud-classifier-preferences");

        if (!stored) {
            return;
        }

        try {
            const parsed = JSON.parse(stored);
            state.preferences.heightUnit = parsed.heightUnit === "imperial" ? "imperial" : "metric";
            state.preferences.temperatureUnit = parsed.temperatureUnit === "imperial" ? "imperial" : "metric";
        } catch (_) {
            state.preferences.heightUnit = "metric";
            state.preferences.temperatureUnit = "metric";
        }
    }

    function savePreferences() {
        window.localStorage.setItem("cloudify-preferences", JSON.stringify(state.preferences));
        window.localStorage.removeItem("cloud-classifier-preferences");
    }

    function roundValue(value) {
        return Math.round(value * 10) / 10;
    }

    function formatNumber(value) {
        return Number.isInteger(value) ? `${value}` : `${roundValue(value).toFixed(1).replace(/\.0$/, "")}`;
    }

    function formatRangeWithTo(numbers, unit) {
        if (!numbers || !numbers.length) return "";
        const pairs = [];
        for (let i = 0; i < numbers.length; i += 2) {
            if (i + 1 < numbers.length) {
                pairs.push(`${formatNumber(numbers[i])} to ${formatNumber(numbers[i + 1])}`);
            } else {
                pairs.push(formatNumber(numbers[i]));
            }
        }
        return pairs.join(", ") + (unit ? ` ${unit}` : "");
    }

    function convertHeightRange(text) {
        const raw = `${text || ""}`.trim();

        if (!raw) {
            return "Varies";
        }

        const numbers = (raw.match(/-?\d+(?:,\d{3})*(?:\.\d+)?/g) || []).map((value) => Number(value.replace(/,/g, "")));
        const lower = raw.toLowerCase();
        const isFeet = lower.includes("feet") || lower.includes("foot") || lower.includes("ft");
        const isKm = /\bkm\b/.test(lower);

        if (!numbers.length) {
            return raw;
        }

        if (state.preferences.heightUnit === "imperial") {
            if (isFeet) {
                return formatRangeWithTo(numbers, "ft") || raw.replace(/feet|foot/gi, "ft");
            }

            if (isKm) {
                const converted = numbers.map((value) => Math.round(value * 3280.84));
                return formatRangeWithTo(converted, "ft");
            }

            return raw;
        }

        if (isFeet) {
            const converted = numbers.map((value) => value / 3280.84);
            return formatRangeWithTo(converted.map((v) => roundValue(v)), "km");
        }

        if (isKm) {
            return formatRangeWithTo(numbers, "km") || raw.replace(/\bkm\b/gi, "km");
        }

        return raw;
    }

    function convertHeightMentions(text) {
        const raw = `${text || ""}`;

        if (!raw.trim()) {
            return raw;
        }

        return raw.replace(
            /-?\d+(?:,\d{3})*(?:\.\d+)?(?:\+)?(?:\s*(?:-|to)\s*-?\d+(?:,\d{3})*(?:\.\d+)?(?:\+)?)?\s*(?:feet|foot|ft|km)\b/gi,
            (match) => convertHeightRange(match)
        );
    }

    function convertTemperature(text) {
        const raw = `${text || ""}`.trim();

        if (!raw) {
            return "Varies";
        }

        const numbers = (raw.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
        const lower = raw.toLowerCase();
        const isF = lower.includes("fahrenheit") || lower.includes("°f") || /(^|[^a-z])f([^a-z]|$)/.test(lower);
        const isC = lower.includes("celsius") || lower.includes("°c") || /(^|[^a-z])c([^a-z]|$)/.test(lower);

        if (!numbers.length) {
            return raw;
        }

        if (numbers.length > 2) {
            const collapsed = numbers.slice(-2).sort((a, b) => a - b);

            if (state.preferences.temperatureUnit === "imperial") {
                if (isF) {
                    return formatRangeWithTo(collapsed, "F");
                }

                if (isC) {
                    const converted = collapsed.map((value) => (value * 9 / 5) + 32);
                    return formatRangeWithTo(converted, "F");
                }
            }

            if (isF) {
                const converted = collapsed.map((value) => (value - 32) * 5 / 9);
                return formatRangeWithTo(converted, "C");
            }

            if (isC) {
                return formatRangeWithTo(collapsed, "C");
            }
        }

        if (state.preferences.temperatureUnit === "imperial") {
            if (isF) {
                return formatRangeWithTo(numbers, "F") || raw.replace(/fahrenheit/gi, "F").replace(/°f/gi, "F");
            }

            if (isC) {
                const converted = numbers.map((value) => (value * 9 / 5) + 32);
                return formatRangeWithTo(converted, "F");
            }

            return raw;
        }

        if (isF) {
            const converted = numbers.map((value) => (value - 32) * 5 / 9);
            return formatRangeWithTo(converted, "C");
        }

        if (isC) {
            return formatRangeWithTo(numbers, "C") || raw.replace(/celsius/gi, "C").replace(/°c/gi, "C");
        }

        return raw;
    }

    function formatCloudCard(item) {
        const customName = `${item?.custom_name || ""}`.trim();
        const entryKind = `${item?.entry_kind || "analysis"}`.trim() || "analysis";
        const editTag = `${item?.edit_tag || ""}`.trim();
        const isEdited = entryKind !== "analysis" || !!editTag || parseMarkupData(item?.markup_data).length > 0;

        return {
            ...item,
            custom_name: customName,
            entry_kind: entryKind,
            edit_tag: editTag,
            is_edited: isEdited,
            display_name: customName || item.primary_cloud_type,
            display_height_range: convertHeightRange(item.height_range),
            display_formation: convertHeightMentions(item.formation),
            display_temperature: convertTemperature(item.estimated_temperature),
        };
    }

    function cloudSliceFromFlatRow(item) {
        const row = item && typeof item === "object" ? item : {};
        const confidence = Number(row.confidence);
        return {
            primary_cloud_type: row.primary_cloud_type || "Unknown cloud",
            cloud_family: row.cloud_family || "",
            confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, Math.round(confidence))) : 0,
            description: row.description || "",
            formation: row.formation || "",
            weather_outlook: row.weather_outlook || "",
            height_range: row.height_range || "",
            estimated_temperature: row.estimated_temperature || "",
            precipitation_risk: row.precipitation_risk || "",
            interesting_fact: row.interesting_fact || "",
            label_color: safeLabelColor(row.label_color),
            bbox: row.bbox && typeof row.bbox === "object"
                ? row.bbox
                : { x: 0, y: 0, width: 1, height: 1 },
        };
    }

    function mergeDetectionsIntoAnalysis(item) {
        if (!item || typeof item !== "object") {
            return null;
        }

        if (Array.isArray(item.clouds) && item.clouds.length) {
            return {
                ...item,
                scene_summary: item.scene_summary || "",
                clouds: item.clouds.map(cloudSliceFromFlatRow),
            };
        }

        if (item.detections?.clouds?.length) {
            return {
                ...item,
                scene_summary: item.detections.scene_summary || "",
                clouds: item.detections.clouds.map(cloudSliceFromFlatRow),
            };
        }

        return {
            ...item,
            scene_summary: "",
            clouds: [cloudSliceFromFlatRow(item)],
        };
    }

    function escapeHtml(value) {
        return `${value ?? ""}`.replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        })[char] || char);
    }

    function safeLabelColor(value) {
        const color = `${value || ""}`.trim();
        return /^#[0-9a-f]{6}$/i.test(color) ? color : "#94d2bd";
    }

    function slugify(value) {
        return `${value || "cloud-sighting"}`
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            || "cloud-sighting";
    }

    function parseMarkupData(markupData) {
        if (!markupData) {
            return [];
        }

        if (Array.isArray(markupData)) {
            return markupData;
        }

        try {
            const parsed = JSON.parse(markupData);
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    }

    function loadImage(url) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = url;
        });
    }

    function getCloudLabelTextColor(background) {
        const raw = `${background || ""}`.trim();
        const hex = raw.startsWith("#") ? raw.slice(1) : raw;

        if (!/^[0-9a-f]{6}$/i.test(hex)) {
            return "#11334f";
        }

        const r = Number.parseInt(hex.slice(0, 2), 16);
        const g = Number.parseInt(hex.slice(2, 4), 16);
        const b = Number.parseInt(hex.slice(4, 6), 16);
        const luminance = ((r * 299) + (g * 587) + (b * 114)) / 1000;

        return luminance > 150 ? "#11334f" : "#ffffff";
    }

    function cloudNameBreakdown(primaryType) {
        const key = `${primaryType || ""}`.trim().toLowerCase();
        const breakdowns = {
            cirrus: [
                { term: "Cirrus", meaning: "wispy or curled" },
            ],
            cirrostratus: [
                { term: "Cirro", meaning: "wispy high ice cloud" },
                { term: "Stratus", meaning: "blanket-like layer" },
            ],
            cirrocumulus: [
                { term: "Cirro", meaning: "wispy high ice cloud" },
                { term: "Cumulus", meaning: "heap-like or piled" },
            ],
            altostratus: [
                { term: "Alto", meaning: "middle-level" },
                { term: "Stratus", meaning: "blanket-like layer" },
            ],
            altocumulus: [
                { term: "Alto", meaning: "middle-level" },
                { term: "Cumulus", meaning: "heap-like or piled" },
            ],
            stratus: [
                { term: "Stratus", meaning: "blanket-like layer" },
            ],
            stratocumulus: [
                { term: "Stratus", meaning: "blanket-like layer" },
                { term: "Cumulus", meaning: "heap-like or piled" },
            ],
            nimbostratus: [
                { term: "Stratus", meaning: "blanket-like layer" },
                { term: "Nimbus", meaning: "precipitating or rain-bearing" },
            ],
            cumulus: [
                { term: "Cumulus", meaning: "heap-like or piled" },
            ],
            "towering cumulus": [
                { term: "Towering", meaning: "strong vertical growth" },
                { term: "Cumulus", meaning: "heap-like or piled" },
            ],
            cumulonimbus: [
                { term: "Cumulus", meaning: "heap-like or piled" },
                { term: "Nimbus", meaning: "precipitating or rain-bearing" },
            ],
            fog: [
                { term: "Fog", meaning: "a cloud at ground level" },
            ],
        };

        return breakdowns[key] || [];
    }

    function buildNameBreakdownMarkup(primaryType) {
        const entries = cloudNameBreakdown(primaryType);

        if (!entries.length) {
            return "";
        }

        return `
                <p class="name-breakdown" aria-label="Name breakdown">
                    ${entries.map((entry) => `<span><strong>${escapeHtml(entry.term)}</strong> ${escapeHtml(entry.meaning)}</span>`).join("")}
                </p>
            `;
    }

    function apiUrl(path) {
        const normalizedPath = `${path || ""}`.replace(/^\/+/, "");

        try {
            if (state.appUrl) {
                const configured = new URL(state.appUrl, window.location.origin);
                const basePath = configured.pathname.endsWith("/") ? configured.pathname : `${configured.pathname}/`;
                return new URL(normalizedPath, `${window.location.origin}${basePath}`).toString();
            }
        } catch (_) {
            // Fall back to current location path below.
        }

        const currentPath = window.location.pathname.replace(/\/[^/]*$/, "/");
        return new URL(normalizedPath, `${window.location.origin}${currentPath}`).toString();
    }

    function requestOptions(options = {}) {
        const headers = options.headers || {};

        if (state.csrfToken) {
            headers["X-CSRF-Token"] = state.csrfToken;
        }

        return { cache: false, xhrFields: { withCredentials: true }, ...options, headers };
    }

    /**
     * Parse JSON even when PHP warnings, BOM, or stray text appear before the first "{".
     */
    function parseJsonLenient(raw) {
        if (raw == null) {
            throw new TypeError("empty");
        }

        let t = typeof raw === "string" ? raw.trim() : String(raw).trim();
        if (t.charCodeAt(0) === 0xfeff) {
            t = t.slice(1);
        }

        try {
            return JSON.parse(t);
        } catch (first) {
            const idx = t.indexOf("{");
            if (idx > 0) {
                return JSON.parse(t.slice(idx));
            }

            throw first;
        }
    }

    function openModal(id) {
        $("#modalBackdrop").removeClass("hidden");
        $("#modalBackdrop").toggleClass("shape-studio-active", id === "shapeStudioModal");
        $(".modal").addClass("hidden").attr("aria-hidden", "true");
        $(`#${id}`).removeClass("hidden").attr("aria-hidden", "false");
    }

    function closeModals() {
        $("#modalBackdrop").addClass("hidden");
        $("#modalBackdrop").removeClass("shape-studio-active");
        $(".modal").addClass("hidden").attr("aria-hidden", "true");
        state.confirmHandler = null;
    }

    function setCloudBankOpen(isOpen) {
        $("#cloudBankOverlay")
            .toggleClass("hidden", !isOpen)
            .attr("aria-hidden", isOpen ? "false" : "true");

        const $button = $("#mobileCloudBankButton");
        $button
            .attr("aria-label", isOpen ? "Close Cloud Bank" : "Open Cloud Bank")
            .toggleClass("is-home-action", isOpen);
        $button.find(".mobile-app-toolbar-icon").html(isOpen ? homeIcon : cloudBankIcon);
        $button.find(".mobile-app-toolbar-label").text(isOpen ? "Home" : "Cloud Bank");
    }

    function openCloudBank() {
        setCloudBankOpen(true);
    }

    function closeCloudBank() {
        setCloudBankOpen(false);
    }

    function showAlert(title, message) {
        $("#alertTitle").text(title);
        $("#alertMessage").text(message);
        openModal("alertModal");
    }

    function authFailureMessage(xhr, fallback) {
        return xhr.responseJSON?.message || fallback || "Please try again.";
    }

    function showToast(title, message) {
        const toastStack = $("#toastStack");

        if (!toastStack.length) {
            return;
        }

        if (state.toastTimer) {
            window.clearTimeout(state.toastTimer);
            state.toastTimer = null;
        }

        toastStack.empty();

        const toast = $(`
            <div class="toast" role="status">
                <strong class="toast-title"></strong>
                <p></p>
            </div>
        `);

        toast.find(".toast-title").text(title);
        toast.find("p").text(message);
        toastStack.append(toast);

        window.requestAnimationFrame(() => {
            toast.addClass("is-visible");
        });

        state.toastTimer = window.setTimeout(() => {
            toast.removeClass("is-visible");
            window.setTimeout(() => {
                toast.remove();
            }, 180);
            state.toastTimer = null;
        }, 3200);
    }

    function showConfirm(title, message, onConfirm) {
        $("#confirmTitle").text(title);
        $("#confirmMessage").text(message);
        state.confirmHandler = onConfirm;
        openModal("confirmModal");
    }

    function formatCount(value) {
        return Number(value || 0).toLocaleString();
    }

    function canViewAnalytics() {
        return !!(state.user && (state.user.can_view_analytics || state.user.is_dev || state.user.is_admin));
    }

    function formatRelativeTime(timestamp) {
        if (!timestamp) {
            return "just now";
        }

        const date = new Date(`${timestamp}`.replace(" ", "T"));
        if (Number.isNaN(date.getTime())) {
            return `${timestamp}`;
        }

        const diffMs = Date.now() - date.getTime();
        const diffMinutes = Math.max(0, Math.round(diffMs / 60000));

        if (diffMinutes < 1) return "just now";
        if (diffMinutes < 60) return `${diffMinutes}m ago`;

        const diffHours = Math.round(diffMinutes / 60);
        if (diffHours < 24) return `${diffHours}h ago`;

        const diffDays = Math.round(diffHours / 24);
        if (diffDays < 7) return `${diffDays}d ago`;

        return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }

    function analyticsEventLabel(eventType) {
        const labels = {
            page_view: "Page view",
            user_signup: "New signup",
            user_login: "User login",
            user_logout: "User logout",
            cloud_scan: "Cloud scan",
            sighting_saved: "Saved to Cloud Bank",
            sighting_deleted: "Deleted from Cloud Bank",
            sighting_updated: "Updated saved cloud",
            profile_update: "Profile updated",
            studio_save: "Studio save",
            ai_save: "AI save",
        };

        return labels[eventType] || eventType.replace(/_/g, " ");
    }

    function renderAnalyticsEventItem(event) {
        const actor = event?.user?.name || event?.user?.email || "Guest";
        const detail = event?.event_label || event?.context?.entry_kind || event?.context?.path || "";

        return `
            <article class="analytics-feed-item">
                <div class="analytics-feed-copy">
                    <strong>${escapeHtml(analyticsEventLabel(event?.event_type || "activity"))}</strong>
                    <p>${escapeHtml(actor)}${detail ? ` - ${escapeHtml(detail)}` : ""}</p>
                </div>
                <span class="analytics-feed-time">${escapeHtml(formatRelativeTime(event?.created_at))}</span>
            </article>
        `;
    }

    function renderAnalyticsUserItem(user) {
        const flags = [
            user?.is_admin ? "Admin" : "",
            user?.is_dev ? "Dev" : "",
        ].filter(Boolean).join(" / ");

        return `
            <article class="analytics-user-item">
                <div class="analytics-user-copy">
                    <strong>${escapeHtml(user?.name || "Unknown user")}</strong>
                    <p>${escapeHtml(user?.email || "")}</p>
                </div>
                <div class="analytics-user-meta">
                    <span>${escapeHtml(formatRelativeTime(user?.created_at))}</span>
                    ${flags ? `<span class="analytics-user-badge">${escapeHtml(flags)}</span>` : ""}
                </div>
            </article>
        `;
    }

    function renderHeroMenuPreviews() {
        const $cloudBankPreview = $("#cloudBankMenuPreview");
        const $analyticsPreview = $("#analyticsMenuPreview");

        if ($cloudBankPreview.length) {
            if (state.user && state.bankItems.length) {
                const thumbs = state.bankItems.slice(0, 4).map((item) => `
                    <button class="hero-menu-thumb-button" type="button" data-sighting-id="${item.id}" aria-label="Open saved result for ${item.primary_cloud_type}">
                        <img class="hero-menu-thumb" src="${item.image_url}" alt="${item.primary_cloud_type}" loading="lazy">
                    </button>
                `).join("");
                $cloudBankPreview.html(thumbs).attr("aria-hidden", "false");
            } else {
                $cloudBankPreview
                    .html('<div class="hero-menu-empty">Recent cloud captures show up here.</div>')
                    .attr("aria-hidden", state.user ? "false" : "true");
            }
        }

        if ($analyticsPreview.length) {
            if (canViewAnalytics()) {
                const stats = [
                    { value: formatCount(state.analytics?.totals?.registered_users || 0), label: "Users" },
                    { value: formatCount(state.analytics?.today?.logins || 0), label: "24h logins" },
                    { value: formatCount(state.analytics?.today?.events || 0), label: "24h events" },
                ];

                $analyticsPreview.html(stats.map((stat) => `
                    <div class="hero-menu-stat">
                        <strong>${stat.value}</strong>
                        <span>${stat.label}</span>
                    </div>
                `).join("")).attr("aria-hidden", "false");
            } else {
                $analyticsPreview
                    .html('<div class="hero-menu-empty">Developer analytics appear here for dev accounts.</div>')
                    .attr("aria-hidden", "true");
            }
        }
    }

    const bankActionIcons = {
        ai: `<span class="icon-action-label" aria-hidden="true">AI</span>`,
        download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12"></path><path d="M7 10l5 5 5-5"></path><path d="M5 21h14"></path></svg>`,
        sparkleDownload: `<span class="icon-stack" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12"></path><path d="M7 10l5 5 5-5"></path><path d="M5 21h14"></path></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 2l1.2 3.8L23 7l-3.8 1.2L18 12l-1.2-3.8L13 7l3.8-1.2L18 2z"></path></svg></span>`,
        pencil: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"></path></svg>`,
        delete: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`,
    };

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 500);
    }

    function fileToDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(`${reader.result || ""}`);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }

    async function downloadSightingImage(item) {
        const displayItem = formatCloudCard(item);
        const fileBase = slugify(displayItem.display_name);

        try {
            const response = await fetch(item.image_url, { credentials: "same-origin" });
            if (!response.ok) {
                throw new Error("Could not fetch the saved image.");
            }

            const blob = await response.blob();
            const extension = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
            downloadBlob(blob, `${fileBase}.${extension}`);
        } catch (_) {
            showAlert("Download failed", "The original cloud image could not be downloaded right now.");
        }
    }

    function drawSavedMarkup(context, strokes, scaleX = 1, scaleY = 1) {
        strokes.forEach((stroke) => {
            const points = Array.isArray(stroke?.points) ? stroke.points : [];

            if (!points.length) {
                return;
            }

            context.save();
            context.lineCap = "round";
            context.lineJoin = "round";
            context.strokeStyle = stroke.color || "#ffb34d";
            context.lineWidth = Math.max(2, (stroke.width || 4) * scaleX);
            context.beginPath();
            context.moveTo(points[0].x * scaleX, points[0].y * scaleY);

            if (points.length === 1) {
                context.lineTo((points[0].x + 0.01) * scaleX, points[0].y * scaleY);
            } else {
                for (let index = 1; index < points.length - 1; index += 1) {
                    const current = points[index];
                    const next = points[index + 1];
                    const midX = ((current.x + next.x) / 2) * scaleX;
                    const midY = ((current.y + next.y) / 2) * scaleY;
                    context.quadraticCurveTo(current.x * scaleX, current.y * scaleY, midX, midY);
                }

                const last = points[points.length - 1];
                context.lineTo(last.x * scaleX, last.y * scaleY);
            }

            context.stroke();
            context.restore();
        });
    }

    async function downloadComposedSighting(item) {
        const displayItem = formatCloudCard(item);
        const title = displayItem.display_name;
        const subtitle = displayItem.display_name === item.primary_cloud_type ? item.cloud_family : `${item.primary_cloud_type} · ${item.cloud_family}`;
        const strokes = parseMarkupData(item.markup_data);

        try {
            const image = await loadImage(item.image_url);
            const canvas = document.createElement("canvas");
            const width = 1440;
            const photoHeight = 920;
            const footerHeight = 420;
            canvas.width = width;
            canvas.height = photoHeight + footerHeight;

            const context = canvas.getContext("2d");
            if (!context) {
                throw new Error("Canvas unavailable");
            }

            context.fillStyle = "#e9f5ff";
            context.fillRect(0, 0, width, canvas.height);

            context.drawImage(image, 0, 0, width, photoHeight);
            const overlay = context.createLinearGradient(0, photoHeight - 260, 0, photoHeight + footerHeight);
            overlay.addColorStop(0, "rgba(10, 28, 46, 0)");
            overlay.addColorStop(0.4, "rgba(10, 28, 46, 0.7)");
            overlay.addColorStop(1, "rgba(243, 248, 255, 1)");
            context.fillStyle = overlay;
            context.fillRect(0, photoHeight - 260, width, canvas.height - (photoHeight - 260));

            drawSavedMarkup(context, strokes, width / image.naturalWidth, photoHeight / image.naturalHeight);

            context.fillStyle = "#ffffff";
            context.font = "700 68px Sora, sans-serif";
            context.fillText(title, 80, photoHeight - 96);
            context.font = "500 28px IBM Plex Sans, sans-serif";
            context.fillStyle = "rgba(255,255,255,0.88)";
            context.fillText(subtitle, 84, photoHeight - 48);

            context.fillStyle = "#f8fbff";
            context.fillRect(0, photoHeight, width, footerHeight);

            context.fillStyle = "#11334f";
            context.font = "700 34px Sora, sans-serif";
            context.fillText("Cloud record", 80, photoHeight + 90);

            const facts = [
                `Height: ${displayItem.display_height_range}`,
                `Temperature: ${displayItem.display_temperature}`,
                `Saved: ${item.captured_at}`,
            ];

            context.font = "500 24px IBM Plex Sans, sans-serif";
            facts.forEach((fact, index) => {
                context.fillStyle = "#30516f";
                context.fillText(fact, 80, photoHeight + 148 + (index * 42));
            });

            context.fillStyle = "#11334f";
            context.font = "600 26px IBM Plex Sans, sans-serif";
            context.fillText("Weather outlook", 760, photoHeight + 90);
            context.font = "500 24px IBM Plex Sans, sans-serif";

            const descriptionLines = [item.weather_outlook, item.description]
                .filter(Boolean)
                .join(" ")
                .match(/.{1,58}(\s|$)/g) || [];

            descriptionLines.slice(0, 5).forEach((line, index) => {
                context.fillStyle = "#30516f";
                context.fillText(line.trim(), 760, photoHeight + 136 + (index * 38));
            });

            context.fillStyle = "#7a96b1";
            context.font = "500 22px IBM Plex Sans, sans-serif";
            context.fillText("Saved from Cloud Bank for gallery reference or sharing", 80, canvas.height - 44);

            canvas.toBlob((blob) => {
                if (!blob) {
                    showAlert("Download failed", "The share-ready image could not be created.");
                    return;
                }

                downloadBlob(blob, `${slugify(title)}-cloud-card.jpg`);
            }, "image/jpeg", 0.94);
        } catch (_) {
            showAlert("Download failed", "The share-ready cloud image could not be generated right now.");
        }
    }

    function getShapeStudioItem(selectedId = state.shapeStudio.selectedId) {
        return state.bankItems.find((item) => Number(item.id) === Number(selectedId)) || null;
    }

    function getShapeStudioOrderedItems() {
        return [...state.bankItems];
    }

    function getShapeStudioPickerItem() {
        const items = getShapeStudioOrderedItems();
        if (!items.length) {
            return null;
        }

        const index = Math.max(0, Math.min(items.length - 1, state.shapeStudio.pickerIndex || 0));
        state.shapeStudio.pickerIndex = index;
        return items[index] || null;
    }

    function getShapeStudioActivePointers() {
        return Object.values(state.shapeStudio.view.activePointers);
    }

    function angleBetweenPoints(pointA, pointB) {
        return Math.atan2(pointB.y - pointA.y, pointB.x - pointA.x) * (180 / Math.PI);
    }

    function distanceBetweenPoints(pointA, pointB) {
        return Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y);
    }

    function normalizeAngleDelta(angle) {
        let normalized = angle;
        while (normalized > 180) normalized -= 360;
        while (normalized < -180) normalized += 360;
        return normalized;
    }

    function clampShapeStudioScale(scale) {
        return Math.max(0.6, Math.min(5, scale || 1));
    }

    function setShapeStudioPanMode(isPanMode) {
        state.shapeStudio.panMode = !!isPanMode;
        $("#shapeStudioCanvas").toggleClass("is-pan-mode", state.shapeStudio.panMode);
    }

    function applyShapeStudioView() {
        const media = document.getElementById("shapeStudioMedia");
        if (!media) {
            return;
        }

        const scale = clampShapeStudioScale(state.shapeStudio.view.scale || 1);
        const rotation = state.shapeStudio.view.rotation || 0;
        const offsetX = Number(state.shapeStudio.view.offsetX || 0);
        const offsetY = Number(state.shapeStudio.view.offsetY || 0);

        state.shapeStudio.view.scale = scale;
        state.shapeStudio.view.rotation = rotation;
        state.shapeStudio.view.offsetX = offsetX;
        state.shapeStudio.view.offsetY = offsetY;
        media.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale}) rotate(${rotation}deg)`;
        $("#resetShapeStudioViewButton").prop("disabled", scale === 1 && Math.abs(rotation) < 0.01 && Math.abs(offsetX) < 1 && Math.abs(offsetY) < 1);
    }

    function resetShapeStudioView() {
        state.shapeStudio.view.scale = 1;
        state.shapeStudio.view.rotation = 0;
        state.shapeStudio.view.offsetX = 0;
        state.shapeStudio.view.offsetY = 0;
        state.shapeStudio.view.gesture = null;
        state.shapeStudio.view.activePointers = {};
        state.shapeStudio.isDrawing = false;
        setShapeStudioPanMode(false);
        $("#panShapeStudioButton").removeClass("active").attr("aria-pressed", "false");
        applyShapeStudioView();
    }

    function showShapeStudioPicker() {
        $("#shapeStudioPickerView").removeClass("hidden");
        $("#shapeStudioEditorView").addClass("hidden");
    }

    function showShapeStudioEditor() {
        $("#shapeStudioPickerView").addClass("hidden");
        $("#shapeStudioEditorView").removeClass("hidden");
    }

    function updateShapeStudioControls() {
        const item = getShapeStudioItem();
        const strokes = item ? state.shapeStudio.strokesById[item.id] || [] : [];
        const redo = item ? state.shapeStudio.redoById[item.id] || [] : [];

        $("#undoShapeStudioButton").prop("disabled", !strokes.length);
        $("#redoShapeStudioButton").prop("disabled", !redo.length);
        $("#shapeStudioChooseButton").prop("disabled", !getShapeStudioPickerItem());
    }

    async function composeShapeStudioCanvas(item, options = {}) {
        const selectedItem = item || getShapeStudioItem();
        if (!selectedItem) {
            throw new Error("No shape studio item selected.");
        }

        const baseImage = await loadImage(selectedItem.image_url);
        const canvas = document.createElement("canvas");
        canvas.width = baseImage.naturalWidth || baseImage.width;
        canvas.height = baseImage.naturalHeight || baseImage.height;

        const context = canvas.getContext("2d");
        if (!context) {
            throw new Error("Canvas unavailable");
        }

        context.drawImage(baseImage, 0, 0, canvas.width, canvas.height);
        drawSavedMarkup(context, state.shapeStudio.strokesById[selectedItem.id] || [], canvas.width / 1000, canvas.height / 1000);

        if (options.overlayImage) {
            context.save();
            context.globalAlpha = options.overlayOpacity ?? 0.72;
            const targetWidth = Math.round(canvas.width * 0.42);
            const targetHeight = Math.round((options.overlayImage.naturalHeight || options.overlayImage.height) * (targetWidth / Math.max(1, options.overlayImage.naturalWidth || options.overlayImage.width)));
            const x = Math.round((canvas.width - targetWidth) / 2);
            const y = Math.round((canvas.height - targetHeight) / 2);
            context.drawImage(options.overlayImage, x, y, targetWidth, targetHeight);
            context.restore();
        }

        return canvas;
    }

    async function exportShapeStudioSaveBlob(sourceCanvas) {
        const maxDimension = 1600;
        let canvas = sourceCanvas;

        if (Math.max(sourceCanvas.width, sourceCanvas.height) > maxDimension) {
            const scale = maxDimension / Math.max(sourceCanvas.width, sourceCanvas.height);
            const resizedCanvas = document.createElement("canvas");
            resizedCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
            resizedCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));

            const resizedContext = resizedCanvas.getContext("2d");
            if (!resizedContext) {
                throw new Error("Canvas unavailable");
            }

            resizedContext.drawImage(sourceCanvas, 0, 0, resizedCanvas.width, resizedCanvas.height);
            canvas = resizedCanvas;
        }

        const qualities = [0.82, 0.72, 0.62];

        for (const quality of qualities) {
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
            if (blob && blob.size <= 1400000) {
                return blob;
            }
        }

        const fallbackBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.55));
        if (!fallbackBlob) {
            throw new Error("Could not create image blob.");
        }

        return fallbackBlob;
    }

    const CLOUD_SCAN_MAX_DIMENSION = 1568;
    const CLOUD_SCAN_TARGET_BYTES = 1400000;

    async function prepareCloudImageForAnalysis(file) {
        if (!file || !`${file.type || ""}`.startsWith("image/")) {
            return file;
        }

        const objectUrl = URL.createObjectURL(file);
        let image;

        try {
            image = await loadImage(objectUrl);
        } catch (_) {
            URL.revokeObjectURL(objectUrl);
            return file;
        }

        URL.revokeObjectURL(objectUrl);

        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        const largestSide = Math.max(width, height, 1);
        const needsResize = largestSide > CLOUD_SCAN_MAX_DIMENSION || file.size > CLOUD_SCAN_TARGET_BYTES;

        if (!needsResize && file.type === "image/jpeg") {
            return file;
        }

        const scale = Math.min(1, CLOUD_SCAN_MAX_DIMENSION / largestSide);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d");

        if (!context) {
            return file;
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const qualities = [0.82, 0.72, 0.62, 0.52];
        const baseName = `${file.name || "cloud-photo"}`.replace(/\.[^.]+$/, "") || "cloud-photo";

        for (const quality of qualities) {
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
            if (blob && blob.size <= CLOUD_SCAN_TARGET_BYTES) {
                return new File([blob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
            }
        }

        const fallbackBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.48));
        if (!fallbackBlob) {
            return file;
        }

        return new File([fallbackBlob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
    }

    async function downloadShapeStudioImage(item) {
        const selectedItem = item || getShapeStudioItem();
        if (!selectedItem) {
            return;
        }

        try {
            const canvas = await composeShapeStudioCanvas(selectedItem);
            canvas.toBlob((blob) => {
                if (!blob) {
                    showToast("Download failed", "The edited cloud image could not be generated.");
                    return;
                }

                const label = formatCloudCard(selectedItem).display_name || "cloud-sketch";
                downloadBlob(blob, `${slugify(label)}-shape-studio.png`);
                showToast("Downloaded", "Your edited cloud image was downloaded.");
            }, "image/png");
        } catch (_) {
            showToast("Download failed", "The edited cloud image could not be generated right now.");
        }
    }

    function updateShapeStudioPickerMeta() {
        const item = getShapeStudioPickerItem();
        const meta = $("#shapeStudioPickerMeta");

        if (!item) {
            meta.html('<div class="hero-menu-empty">Save a cloud to your bank first, then come sketch over it here.</div>');
            return;
        }

        const displayItem = formatCloudCard(item);
        const total = getShapeStudioOrderedItems().length;
        meta.html(`
            <strong>${escapeHtml(displayItem.display_name)}</strong>
            <span>${escapeHtml(item.cloud_family)} - ${state.shapeStudio.pickerIndex + 1} of ${total}</span>
        `);
    }

    function renderShapeStudioList() {
        const list = $("#shapeStudioList");
        const items = getShapeStudioOrderedItems();
        const isGrid = state.shapeStudio.pickerView === "grid";
        const layout = isGrid ? "grid" : "stack";
        const signature = items.map((item) => item.id).join(",");
        const shouldRebuild = list.attr("data-shape-layout") !== layout
            || list.attr("data-shape-signature") !== signature;

        $("#shapeStudioCarouselShell").toggleClass("is-grid-mode", isGrid);
        list.attr("data-shape-layout", layout).attr("data-shape-signature", signature);

        if (!items.length) {
            list.html('<div class="hero-menu-empty">Save a cloud to your bank first, then come sketch over it here.</div>');
            updateShapeStudioPickerMeta();
            updateShapeStudioControls();
            return;
        }

        const activeIndex = Math.max(0, Math.min(items.length - 1, state.shapeStudio.pickerIndex || 0));
        state.shapeStudio.pickerIndex = activeIndex;

        if (isGrid) {
            if (shouldRebuild) {
                list.html(items.map((item, index) => {
                    const displayItem = formatCloudCard(item);
                    const shortDate = `${item.captured_at || ""}`.split(" ")[0] || item.captured_at || "";
                    return `
                        <button class="shape-studio-grid-card" type="button" data-shape-item-id="${item.id}" data-shape-picker-index="${index}" data-shape-open="true">
                            <img src="${item.image_url}" alt="${escapeHtml(displayItem.display_name)}" loading="lazy">
                            <strong>${escapeHtml(displayItem.display_name)}</strong>
                            <span>${escapeHtml(shortDate)}</span>
                        </button>
                    `;
                }).join(""));
            }

            list.find(".shape-studio-grid-card").each(function () {
                const isActive = Number($(this).data("shape-picker-index")) === activeIndex;
                $(this).toggleClass("is-active", isActive).attr("aria-current", isActive ? "true" : null);
            });

            updateShapeStudioPickerMeta();
            updateShapeStudioControls();
            return;
        }

        if (shouldRebuild) {
            list.html(items.map((item, index) => {
                const displayItem = formatCloudCard(item);
                return `
                    <button class="shape-studio-carousel-card" type="button" data-shape-item-id="${item.id}" data-shape-picker-index="${index}">
                        <img src="${item.image_url}" alt="${escapeHtml(displayItem.display_name)}">
                        <div class="shape-studio-carousel-copy">
                            <strong>${escapeHtml(displayItem.display_name)}</strong>
                            <span>${escapeHtml(item.cloud_family)}</span>
                        </div>
                    </button>
                `;
            }).join(""));
        }

        const positionClasses = "is-center is-left is-right is-far-left is-far-right is-hidden";
        list.find(".shape-studio-carousel-card").each(function () {
            const card = $(this);
            const index = Number(card.data("shape-picker-index"));
            let delta = index - activeIndex;
            if (delta > items.length / 2) delta -= items.length;
            if (delta < -items.length / 2) delta += items.length;

            let positionClass = "is-hidden";
            if (delta === 0) positionClass = "is-center";
            else if (delta === -1) positionClass = "is-left";
            else if (delta === 1) positionClass = "is-right";
            else if (delta < -1) positionClass = "is-far-left";
            else if (delta > 1) positionClass = "is-far-right";

            const isCurrent = delta === 0;
            card.removeClass(positionClasses)
                .addClass(positionClass)
                .toggleClass("is-selected", Number(card.data("shape-item-id")) === Number(state.shapeStudio.selectedId))
                .attr("data-shape-open", isCurrent ? "true" : "false")
                .attr("aria-current", isCurrent ? "true" : null);
        });

        updateShapeStudioPickerMeta();
        updateShapeStudioControls();
    }

    function stepShapeStudioPicker(direction) {
        const items = getShapeStudioOrderedItems();
        if (!items.length) {
            return;
        }

        const total = items.length;
        state.shapeStudio.pickerIndex = (state.shapeStudio.pickerIndex + direction + total) % total;
        renderShapeStudioList();
    }

    function renderAnalytics(dashboard) {
        const safeDashboard = dashboard && typeof dashboard === "object" ? dashboard : {
            totals: {},
            today: {},
            last_7_days: {},
            recent_events: [],
            recent_users: [],
            generated_at: null,
        };
        const totals = safeDashboard.totals || {};
        const today = safeDashboard.today || {};
        const last7 = safeDashboard.last_7_days || {};
        const recentEvents = Array.isArray(safeDashboard.recent_events) ? safeDashboard.recent_events : [];
        const recentUsers = Array.isArray(safeDashboard.recent_users) ? safeDashboard.recent_users : [];
        const savedInteractions = Number(totals.sightings_saved || 0) + Number(totals.studio_saves || 0) + Number(totals.ai_saves || 0);

        state.analytics = safeDashboard;
        $("#analyticsRegisteredUsers").text(formatCount(totals.registered_users || 0));
        $("#analyticsUserLogins").text(formatCount(totals.user_logins || 0));
        $("#analyticsCloudScans").text(formatCount(totals.cloud_scans || 0));
        $("#analyticsPageViews").text(formatCount(totals.page_views || 0));
        $("#analyticsUsersMeta").text(`${formatCount(last7.signups || 0)} signups in the last 7 days`);
        $("#analyticsLoginsMeta").text(`${formatCount(today.logins || 0)} in the last 24 hours`);
        $("#analyticsScansMeta").text(`${formatCount(today.scans || 0)} in the last 24 hours`);
        $("#analyticsViewsMeta").text(`${formatCount(today.views || 0)} in the last 24 hours`);
        $("#analyticsEventsToday").text(formatCount(today.events || 0));
        $("#analyticsActiveUsersToday").text(`${formatCount(today.active_users || 0)} active users`);
        $("#analyticsSignups7d").text(formatCount(last7.signups || 0));
        $("#analyticsRecentSignins7d").text(`${formatCount(last7.logins || 0)} logins in 7 days`);
        $("#analyticsSavedInteractions").text(formatCount(savedInteractions));
        $("#analyticsSavedInteractionsMeta").text(`${formatCount(totals.sightings_saved || 0)} bank saves, ${formatCount(totals.studio_saves || 0)} studio, ${formatCount(totals.ai_saves || 0)} AI`);
        $("#analyticsGeneratedAt").text(safeDashboard.generated_at ? `Updated ${formatRelativeTime(safeDashboard.generated_at)}` : "Waiting for data");
        $("#analyticsRecentEvents").html(
            recentEvents.length
                ? recentEvents.map(renderAnalyticsEventItem).join("")
                : '<div class="analytics-empty">Recent app activity will appear here.</div>'
        );
        $("#analyticsRecentUsers").html(
            recentUsers.length
                ? recentUsers.map(renderAnalyticsUserItem).join("")
                : '<div class="analytics-empty">New signups will appear here.</div>'
        );
        renderHeroMenuPreviews();
    }

    function loadAnalytics(options = {}) {
        if (!canViewAnalytics()) {
            state.analytics = null;
            renderAnalytics(null);
            return $.Deferred().resolve().promise();
        }

        return $.ajax(requestOptions({
            url: apiUrl("api/analytics.php"),
            method: "GET",
        }))
            .done((response) => renderAnalytics(response.dashboard || null))
            .fail((xhr) => {
                if (xhr.status === 401 || xhr.status === 403) {
                    if (xhr.status === 401) {
                        state.user = null;
                    }
                    state.analytics = null;
                    renderAnalytics(null);
                    setAuthUi();
                    return;
                }

                if (!options.silent) {
                    showAlert("Could not load analytics", xhr.responseJSON?.message || "Please try again.");
                }
            });
    }

    function setAuthUi() {
        $("#profilePill").text(state.user ? state.user.name : "Guest mode");
        $("#guestPrompt").toggleClass("hidden", !!state.user);
        if (!state.latestAnalysisCard) {
            $("#analysisPlaceholder").addClass("hidden");
        }
        $('[data-open-modal="authModal"] .button-label').text(state.user ? "Switch Account" : "Sign In / Join");
        $("#logoutMenuItem").toggleClass("hidden", !state.user);
        $("#profileMenuItem").toggleClass("hidden", !state.user);
        $("#cloudBankMenuItem").toggleClass("hidden", !state.user);
        $("#analyticsMenuItem").toggleClass("hidden", !canViewAnalytics());
        $("#shapeStudioMenuItem").toggleClass("hidden", !state.user);
        $("#mobileCloudBankButton").toggleClass("hidden", !state.user);
        $("#mobileShapeStudioButton").toggleClass("hidden", !state.user);
        if (!canViewAnalytics()) {
            renderAnalytics(null);
        }
        $("#profileName").val(state.user?.name || "");
        $("#profileRegion").val(state.user?.home_region || "");
        $("#profileBio").val(state.user?.bio || "");
        $("#profileHeightUnit").val(state.user?.height_unit || state.preferences.heightUnit);
        $("#profileTemperatureUnit").val(state.user?.temperature_unit || state.preferences.temperatureUnit);
        renderHeroMenuPreviews();
    }

    function resizeShapeStudioCanvas() {
        const canvas = document.getElementById("shapeStudioCanvas");
        const image = document.getElementById("shapeStudioImage");
        const stage = document.getElementById("shapeStudioStage");
        const media = document.getElementById("shapeStudioMedia");

        if (!canvas || !image || !stage || !media || !image.naturalWidth) {
            return;
        }

        const rect = stage.getBoundingClientRect();
        const stageStyles = window.getComputedStyle(stage);
        const paddingX = (parseFloat(stageStyles.paddingLeft) || 0) + (parseFloat(stageStyles.paddingRight) || 0);
        const paddingY = (parseFloat(stageStyles.paddingTop) || 0) + (parseFloat(stageStyles.paddingBottom) || 0);
        const availableWidth = Math.max(160, (rect.width || stage.clientWidth || 640) - paddingX);
        const availableHeight = Math.max(160, (rect.height || stage.clientHeight || window.innerHeight * 0.72) - paddingY);
        const ratio = image.naturalHeight / image.naturalWidth || 0.625;
        let fittedWidth = Math.round(availableWidth);
        let height = Math.round(fittedWidth * ratio);
        if (height > availableHeight) {
            height = Math.round(availableHeight);
            fittedWidth = Math.round(height / Math.max(ratio, 0.1));
        }
        const pixelRatio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));

        canvas.width = Math.round(fittedWidth * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        canvas.style.width = `${fittedWidth}px`;
        canvas.style.height = `${height}px`;
        media.style.width = `${fittedWidth}px`;
        media.style.height = `${height}px`;
        image.style.width = `${fittedWidth}px`;
        image.style.height = `${height}px`;
    }

    function redrawShapeStudioCanvas() {
        const canvas = document.getElementById("shapeStudioCanvas");
        if (!canvas) {
            return;
        }

        const context = canvas.getContext("2d");
        if (!context) {
            return;
        }

        const item = getShapeStudioItem();
        context.clearRect(0, 0, canvas.width, canvas.height);

        if (!item) {
            return;
        }

        const strokes = state.shapeStudio.strokesById[item.id] || [];
        drawSavedMarkup(context, strokes, canvas.width / 1000, canvas.height / 1000);
        updateShapeStudioControls();
    }

    function setShapeStudioSelection(item) {
        if (!item) {
            state.shapeStudio.selectedId = null;
            $("#shapeStudioImage").attr("src", "").attr("alt", "Saved cloud for drawing");
            renderShapeStudioList();
            resetShapeStudioView();
            showShapeStudioPicker();
            updateShapeStudioControls();
            redrawShapeStudioCanvas();
            return;
        }

        const displayItem = formatCloudCard(item);
        state.shapeStudio.selectedId = item.id;
        state.shapeStudio.pickerIndex = Math.max(0, getShapeStudioOrderedItems().findIndex((entry) => Number(entry.id) === Number(item.id)));
        state.shapeStudio.strokesById[item.id] = parseMarkupData(item.markup_data);
        state.shapeStudio.redoById[item.id] = state.shapeStudio.redoById[item.id] || [];
        $("#shapeStudioImage").attr("src", item.image_url).attr("alt", displayItem.display_name);
        renderShapeStudioList();
        resetShapeStudioView();
        showShapeStudioEditor();
        updateShapeStudioControls();

        $("#shapeStudioImage").off("load.shapeStudio").on("load.shapeStudio", function () {
            resizeShapeStudioCanvas();
            redrawShapeStudioCanvas();
        });

        if (document.getElementById("shapeStudioImage")?.complete) {
            resizeShapeStudioCanvas();
            redrawShapeStudioCanvas();
        }
    }

    function openShapeStudio(item = null) {
        if (!state.user) {
            showAlert("Sign in required", "Save a cloud sighting first, then you can sketch on it.");
            return;
        }

        if (item) {
            const pickerIndex = getShapeStudioOrderedItems().findIndex((entry) => Number(entry.id) === Number(item.id));
            if (pickerIndex >= 0) {
                state.shapeStudio.pickerIndex = pickerIndex;
            }
        }
        renderShapeStudioList();
        if (item) {
            setShapeStudioSelection(item);
        } else {
            setShapeStudioSelection(null);
        }
        openModal("shapeStudioModal");
    }

    async function saveDerivedSighting(item, options = {}) {
        const canvas = await composeShapeStudioCanvas(item, options.composeOptions || {});
        const blob = await exportShapeStudioSaveBlob(canvas);
        if (!blob) {
            throw new Error("Could not create image blob.");
        }

        const payload = new FormData();
        payload.append("source_id", `${item.id}`);
        payload.append("markup_data", JSON.stringify(state.shapeStudio.strokesById[item.id] || []));
        payload.append("original_name", `${slugify(formatCloudCard(item).display_name)}-${options.entry_kind || "edit"}.jpg`);
        payload.append("custom_name", options.custom_name || "");
        payload.append("entry_kind", options.entry_kind || "studio_edit");
        payload.append("edit_tag", options.edit_tag || "My Studio");
        payload.append("ai_prompt", options.ai_prompt || "");
        payload.append("edited_image", blob, `${slugify(formatCloudCard(item).display_name)}-${options.entry_kind || "edit"}.jpg`);

        return $.ajax(requestOptions({
            url: apiUrl("api/sightings.php"),
            method: "POST",
            data: payload,
            processData: false,
            contentType: false,
        }));
    }

    function saveShapeStudio() {
        const item = getShapeStudioItem();

        if (!item) {
            showToast("No cloud selected", "Choose a saved cloud before saving your sketch.");
            return;
        }

        saveDerivedSighting(item, {
            entry_kind: "studio_edit",
            edit_tag: "My Studio",
            custom_name: `${formatCloudCard(item).display_name} sketch`,
        }).then((response) => {
            if (response.item) {
                upsertSighting(response.item);
                state.shapeStudio.selectedId = response.item.id;
                loadSightings();
                showToast("Saved to My Studio", response.message || "Your studio cloud was saved.");
            }
        }).catch((xhr) => {
            showToast("Save failed", xhr?.responseJSON?.message || "The studio edit could not be saved.");
        });
    }

    function undoShapeStudio() {
        const item = getShapeStudioItem();
        if (!item) {
            return;
        }

        const strokes = state.shapeStudio.strokesById[item.id] || [];
        if (!strokes.length) {
            return;
        }

        const removed = strokes.pop();
        state.shapeStudio.redoById[item.id] = [...(state.shapeStudio.redoById[item.id] || []), removed];
        redrawShapeStudioCanvas();
    }

    function redoShapeStudio() {
        const item = getShapeStudioItem();
        if (!item) {
            return;
        }

        const redo = state.shapeStudio.redoById[item.id] || [];
        const restored = redo.pop();
        if (!restored) {
            return;
        }

        state.shapeStudio.strokesById[item.id] = [...(state.shapeStudio.strokesById[item.id] || []), restored];
        redrawShapeStudioCanvas();
    }

    function setHeroMenuOpen(isOpen) {
        const $heroNav = $(".hero-nav");
        const $heroMenuToggle = $("#heroMenuToggle");
        if (!$heroNav.length || !$heroMenuToggle.length) {
            return;
        }

        $heroNav.toggleClass("is-open", isOpen);
        $heroMenuToggle.attr("aria-expanded", isOpen ? "true" : "false");
        $heroMenuToggle.attr("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    }

    function closeHeroMenu() {
        setHeroMenuOpen(false);
    }

    function toggleHeroMenu() {
        const isOpen = $(".hero-nav").hasClass("is-open");
        setHeroMenuOpen(!isOpen);
    }

    const resultLabelIcons = {
        confidence: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8.5 12 2.2 2.2 4.8-5\"/></svg></span>",
        height: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M12 3v18M5 12l7-9 7 9M5 12h14\"/></svg></span>",
        temperature: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z\"/></svg></span>",
        formation: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M18 10h-5V5a1 1 0 0 0-2 0v5H6a2 2 0 0 0 0 4h5v5a1 1 0 0 0 2 0v-5h5a2 2 0 1 0 0-4z\"/></svg></span>",
        weather: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"5\"/><path d=\"M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42\"/></svg></span>",
        precipitation: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z\"/></svg></span>",
        fact: "<span class=\"result-icon\" aria-hidden=\"true\"><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14\"/></svg></span>",
    };

    function cloudFamilyLabel(cloudType, fallback = "") {
        const key = canonicalCloudKey(cloudType);
        if (["cirrus", "cirrostratus", "cirrocumulus"].includes(key)) return "Cirro";
        if (["altostratus", "altocumulus"].includes(key)) return "Alto";
        if (["stratus", "stratocumulus", "nimbostratus"].includes(key)) return "Strato";
        if (["cumulus", "towering cumulus", "cumulonimbus"].includes(key)) return "Cumulo";
        if (key === "fog") return "Surface";
        return fallback;
    }

    function cloudWeatherSequence(cloudType) {
        const key = canonicalCloudKey(cloudType);
        return cloudWeatherSequences[key] || {
            before: "Watch how the sky was changing before this cloud.",
            now: "Use shape, height, and texture to confirm the type.",
            after: "See whether the cloud thickens, grows, or clears.",
        };
    }

    function buildAnalysisResultGridHtml(cloud) {
        const displayCard = formatCloudCard(cloud);
        const confidence = Math.max(0, Math.min(100, Math.round(Number(cloud.confidence) || 0)));
        const rainText = `${cloud.precipitation_risk || ""}`.trim();
        const rainShort = rainText.split(" - ")[0] || rainText;
        const rainDetail = rainText.includes(" - ")
            ? `<div><dt>Rain detail</dt><dd>${escapeHtml(rainText)}</dd></div>`
            : "";

        return `
                <div class="analysis-stats">
                    <div><strong>Confidence</strong><span>${confidence}%</span></div>
                    <div><strong>Height</strong><span>${escapeHtml(displayCard.display_height_range)}</span></div>
                    <div><strong>Temp</strong><span>${escapeHtml(displayCard.display_temperature)}</span></div>
                    <div><strong>Rain</strong><span>${escapeHtml(rainShort)}</span></div>
                </div>
                <dl class="analysis-facts">
                    <div><dt>How it forms</dt><dd>${escapeHtml(displayCard.display_formation)}</dd></div>
                    <div><dt>Weather outlook</dt><dd>${escapeHtml(cloud.weather_outlook)}</dd></div>
                    ${rainDetail}
                    <div><dt>Interesting fact</dt><dd>${escapeHtml(cloud.interesting_fact)}</dd></div>
                </dl>
            `;
    }

    function buildAnalysisMarkup(card, options = {}) {
        const merged = mergeDetectionsIntoAnalysis(card);
        if (!merged) {
            return `<p class="analysis-copy">Could not load analysis details.</p>`;
        }
        const clouds = merged.clouds && merged.clouds.length ? merged.clouds : [cloudSliceFromFlatRow(merged)];
        const displayCard = formatCloudCard(merged);
        const guide = findGuideEntry(merged.primary_cloud_type);
        const band = atmosphereBands.find((entry) => entry.key === guide.band);
        const headerMeta = options.headerMeta ? `<p class="analysis-meta-note">${options.headerMeta}</p>` : "";
        const multiNote = clouds.length > 1 ? `<p class="analysis-meta-note">${clouds.length} cloud regions detected</p>` : "";
        const nameBreakdown = buildNameBreakdownMarkup(merged.primary_cloud_type);
        const sceneText = `${merged.scene_summary || ""}`.trim();
        const descText = `${merged.description || ""}`.trim();
        const reasonText = descText || sceneText;
        const sceneNote = "";
        const heroMarkup = options.imageUrl ? `
                <div class="analysis-hero-image-wrap">
                    <canvas class="analysis-hero-canvas" width="800" height="450" aria-label="Your photo with outlined cloud regions"></canvas>
                </div>
            ` : "";
        const extraClouds = clouds.length > 1
            ? clouds.map((cloud, index) => {
                const g = findGuideEntry(cloud.primary_cloud_type);
                const names = cloudDisplayNames(cloud.primary_cloud_type, cloud.cloud_family, g.band);
                const lc = safeLabelColor(cloud.label_color);
                const ltc = getCloudLabelTextColor(lc);
                return `
                    <section class="analysis-cloud-panel" data-cloud-index="${index}">
                        <div class="analysis-cloud-panel-head">
                            <canvas class="analysis-crop-canvas" width="72" height="72" data-index="${index}" role="img" aria-label="Crop for ${escapeHtml(cloud.primary_cloud_type)}"></canvas>
                            <div class="analysis-cloud-panel-titles">
                                <span class="cloud-label" style="background:${lc};color:${ltc}">${escapeHtml(names)}</span>
                                <p class="analysis-copy">${escapeHtml(cloud.description)}</p>
                            </div>
                        </div>
                        ${buildAnalysisResultGridHtml(cloud)}
                    </section>
                `;
            }).join("")
            : "";

        return `
                <div class="analysis-result">
                    ${heroMarkup}
                    <div class="analysis-identity">
                        <h2 class="analysis-head-heading">${escapeHtml(displayCard.display_name || merged.primary_cloud_type)}</h2>
                        <p class="analysis-family">${escapeHtml([cloudFamilyLabel(merged.primary_cloud_type, merged.cloud_family), band?.label].filter(Boolean).join(" · "))}</p>
                        ${headerMeta}
                        ${multiNote}
                        ${reasonText ? `<p class="analysis-reason">${escapeHtml(reasonText)}</p>` : ""}
                        ${sceneNote}
                        ${nameBreakdown}
                    </div>
                    ${clouds.length > 1 ? `<div class="analysis-cloud-panels">${extraClouds}</div>` : buildAnalysisResultGridHtml(merged)}
                    ${options.includeGuide === false ? "" : buildVisualGuideMarkup(displayCard)}
                    ${options.actionsMarkup || ""}
                </div>
            `;
    }

    function drawAnalysisCanvases(imageUrl, card, rootSelector = "#analysisCard") {
        const merged = mergeDetectionsIntoAnalysis(card);
        const clouds = merged?.clouds?.length ? merged.clouds : merged ? [cloudSliceFromFlatRow(merged)] : [];

        if (!merged || !imageUrl || !clouds.length) {
            return Promise.resolve();
        }

        const root = document.querySelector(rootSelector);

        if (!root) {
            return Promise.resolve();
        }

        return loadImage(imageUrl).then((img) => {
            const hero = root.querySelector(".analysis-hero-canvas");

            if (hero) {
                const wrap = hero.closest(".analysis-hero-image-wrap");
                const maxW = Math.max(160, wrap?.clientWidth || 800);
                const maxH = 280;
                let w = img.naturalWidth;
                let h = img.naturalHeight;
                const scale = Math.min(maxW / w, maxH / h, 1);
                w = Math.round(w * scale);
                h = Math.round(h * scale);
                hero.width = w;
                hero.height = h;
                hero.style.width = `${w}px`;
                hero.style.height = `${h}px`;
                const ctx = hero.getContext("2d");
                ctx.drawImage(img, 0, 0, w, h);
                const lineW = Math.max(2, Math.round(w / 220));
                clouds.forEach((c) => {
                    const b = c.bbox || { x: 0, y: 0, width: 1, height: 1 };
                    ctx.strokeStyle = safeLabelColor(c.label_color);
                    ctx.lineWidth = lineW;
                    ctx.strokeRect(b.x * w, b.y * h, b.width * w, b.height * h);
                });
            }

            clouds.forEach((c, i) => {
                const cv = root.querySelector(`.analysis-crop-canvas[data-index="${i}"]`);
                if (!cv) {
                    return;
                }
                const b = c.bbox || { x: 0, y: 0, width: 1, height: 1 };
                const size = 120;
                cv.width = size;
                cv.height = size;
                const ctx = cv.getContext("2d");
                const sx = b.x * img.naturalWidth;
                const sy = b.y * img.naturalHeight;
                const sw = b.width * img.naturalWidth;
                const sh = b.height * img.naturalHeight;
                ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
            });
        }).catch(() => {});
    }

    function buildAnalysisActionsMarkup() {
        const helperText = state.user
            ? "Sketch the outline you see."
            : "Sign in to save this cloud and sketch it.";

        return `
            <section class="analysis-actions-panel">
                <p>${helperText}</p>
                <button class="button button-secondary open-latest-shape-studio" type="button">Shape Studio</button>
            </section>
        `;
    }

    function renderAnalysis(card) {
        if (!card) {
            state.latestAnalysisCard = null;
            state.latestAnalysisSightingId = null;
            state.latestAnalysisImageUrl = "";
            $("#analysisCard").attr("hidden", true).empty();
            $("#analysisPlaceholder").addClass("hidden");
            $("#visualGuide").attr("hidden", true).empty();
            setUploadZoneAnalyzed(false);
            return;
        }

        state.latestAnalysisCard = card;

        if (state.latestAnalysisSightingId && !state.latestAnalysisImageUrl) {
            const bankItem = state.bankItems.find((entry) => Number(entry.id) === Number(state.latestAnalysisSightingId));
            if (bankItem?.image_url) {
                state.latestAnalysisImageUrl = bankItem.image_url;
            }
        }

        let source = card;
        if (state.latestAnalysisSightingId) {
            const bankItem = state.bankItems.find((entry) => Number(entry.id) === Number(state.latestAnalysisSightingId));
            if (bankItem?.detections?.clouds?.length && (!Array.isArray(card.clouds) || !card.clouds.length)) {
                source = { ...card, detections: bankItem.detections };
            }
        }

        const merged = mergeDetectionsIntoAnalysis(source);
        if (!merged) {
            setAnalyzeLoading(false);
            $("#scannerStatus").text("Tap to try again").removeClass("status-busy");
            showAlert("Analysis failed", "The server returned data we could not display. Please try again.");
            return;
        }

        const displayCard = formatCloudCard(merged);
        const previewUrl = $("#imagePreview").attr("src") || "";
        const heroUrl = previewUrl || state.latestAnalysisImageUrl || "";

        $("#analysisPlaceholder").addClass("hidden");
        try {
            $("#analysisCard")
                .removeAttr("hidden")
                .html(buildAnalysisMarkup(merged, {
                    actionsMarkup: buildAnalysisActionsMarkup(),
                    imageUrl: heroUrl || undefined,
                }));
        } catch (err) {
            setAnalyzeLoading(false);
            $("#scannerStatus").text("Tap to try again").removeClass("status-busy");
            showAlert("Analysis failed", "Could not render the analysis. Try refreshing the page.");
            return;
        }

        $("#visualGuide").attr("hidden", true).empty();
        setUploadZoneAnalyzed(true);
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                drawAnalysisCanvases(heroUrl, merged, "#analysisCard");
            });
        });
    }

    function openSightingDetail(item) {
        if (!item) {
            return;
        }

        $("#sightingDetailContent").html(`
            <p class="eyebrow">Saved Result</p>
            <div class="analysis-card bank-detail-card">
                ${buildAnalysisMarkup(mergeDetectionsIntoAnalysis(item), {
                    imageUrl: item.image_url,
                    headerMeta: `Saved ${item.captured_at}`,
                })}
            </div>
        `);

        openModal("sightingDetailModal");
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                drawAnalysisCanvases(item.image_url, mergeDetectionsIntoAnalysis(item), "#sightingDetailContent");
            });
        });
    }

    function canonicalCloudKey(cloudType) {
        const normalized = `${cloudType || ""}`.toLowerCase().trim();
        if (!normalized) {
            return "";
        }
        if (normalized.includes("cumulonimbus")) {
            return "cumulonimbus";
        }
        if (normalized.includes("congestus") || normalized.includes("towering cumulus")) {
            return "towering cumulus";
        }
        if (normalized === "mist" || normalized.includes("fog")) {
            return "fog";
        }
        if (cloudFieldGuide[normalized]) {
            return normalized;
        }

        return Object.keys(cloudFieldGuide)
            .sort((a, b) => b.length - a.length)
            .find((key) => normalized.includes(key)) || "";
    }

    function getVerifiedCloudExamples(cloudType) {
        const key = canonicalCloudKey(cloudType);
        const exampleKey = key === "towering cumulus" ? "cumulus" : key;
        const files = verifiedCloudExamples[exampleKey] || [];
        const label = exampleKey === "cumulus"
            ? "Cumulus"
            : (cloudFieldGuide[exampleKey] ? `${exampleKey.charAt(0).toUpperCase()}${exampleKey.slice(1)}` : `${cloudType || "Cloud"}`);

        return files.map((file) => ({
            imageUrl: `assets/img/reference/${file}`,
            label,
            sourceUrl: imgwDatasetUrl,
        }));
    }

    function findGuideEntry(cloudType) {
        const key = canonicalCloudKey(cloudType);
        return key ? cloudFieldGuide[key] : {
            band: "middle",
            cues: ["Shape and texture matter most", "Horizon context helps", "Lighting changes the look"],
            lookalikes: [],
            scenes: [],
            commons: `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(cloudType + " cloud")}&title=Special:MediaSearch&go=Go&type=image`,
        };
    }

    function renderAltitudeChart(activeBandKey) {
        return atmosphereBands.map((band) => `
            <article class="altitude-band ${band.key === activeBandKey ? "active" : ""}">
                <div class="band-label">${band.label}</div>
                <div>
                    <div class="band-range">${band.range}</div>
                    <div class="band-meta">${band.meta}</div>
                </div>
            </article>
        `).join("");
    }

    function buildVisualGuideMarkup(card) {
        const guide = findGuideEntry(card.primary_cloud_type);
        const key = canonicalCloudKey(card.primary_cloud_type);
        const comparisons = cloudComparisons[key] || [];
        const examples = getVerifiedCloudExamples(card.primary_cloud_type);
        const comparisonMarkup = comparisons.length
            ? `<div class="cloud-comparison-list">
                    ${comparisons.map((item) => {
                        const comparisonExample = getVerifiedCloudExamples(item.name)[0];
                        return `
                            <article class="cloud-comparison-item ${comparisonExample ? "has-reference-image" : ""}">
                                ${comparisonExample ? `
                                    <img src="${escapeHtml(comparisonExample.imageUrl)}" alt="Verified IMGW example of ${escapeHtml(comparisonExample.label)}" loading="lazy">
                                ` : ""}
                                <div>
                                    <strong>${escapeHtml(item.name)}</strong>
                                    <p>${escapeHtml(item.difference)}</p>
                                </div>
                            </article>
                        `;
                    }).join("")}
               </div>`
            : `<p class="analysis-copy">No comparison is shown because this result does not map cleanly to one of the ten standard cloud genera.</p>`;
        const exampleMarkup = examples.length
            ? `<section class="guide-card verified-example-card">
                    <div>
                        <p class="eyebrow">Verified examples</p>
                        <h3>Two labelled photographs</h3>
                        <p class="analysis-copy">These ground-level examples carry the same genus label in the professional IMGW dataset. Cloud appearance still varies with angle, light, and weather.</p>
                        <div class="reference-actions">
                            <a class="button button-secondary" href="${imgwDatasetUrl}" target="_blank" rel="noopener noreferrer">View IMGW dataset</a>
                            <a class="reference-license-link" href="${imgwLicenseUrl}" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
                        </div>
                    </div>
                    <div class="verified-example-gallery">
                        ${examples.map((example) => `
                            <a class="verified-example-image" href="${escapeHtml(example.sourceUrl)}" target="_blank" rel="noopener noreferrer">
                                <img src="${escapeHtml(example.imageUrl)}" alt="Verified IMGW photographic example of ${escapeHtml(example.label)}" loading="lazy">
                            </a>
                        `).join("")}
                    </div>
               </section>`
            : "";

        const sequence = cloudWeatherSequence(card.primary_cloud_type);
        const activeBand = atmosphereBands.find((band) => band.key === guide.band);

        return `
            <section class="analysis-learn">
                <div>
                    <h3>How to spot it</h3>
                    <ul class="lookalike-list">
                        ${guide.cues.map((cue) => `<li>${escapeHtml(cue)}</li>`).join("")}
                    </ul>
                </div>
                <div>
                    <h3>Often confused with</h3>
                    ${comparisonMarkup}
                </div>
                <div class="weather-sequence">
                    <h3>Before, now, after</h3>
                    <div><strong>Before</strong><p>${escapeHtml(sequence.before)}</p></div>
                    <div><strong>Now</strong><p>${escapeHtml(sequence.now)}</p></div>
                    <div><strong>After</strong><p>${escapeHtml(sequence.after)}</p></div>
                </div>
                <div class="analysis-layer">
                    <h3>Sky layer</h3>
                    <p>${escapeHtml(activeBand ? `${activeBand.label}, ${activeBand.range}` : card.display_height_range)}</p>
                    <div class="layer-pills">
                        ${atmosphereBands.map((band) => `<span class="${band.key === guide.band ? "active" : ""}">${escapeHtml(band.label)}</span>`).join("")}
                    </div>
                </div>
                ${exampleMarkup}
                <a class="analysis-wmo-link" href="${wmoCloudGeneraUrl}" target="_blank" rel="noopener noreferrer">WMO cloud genera</a>
            </section>
        `;
    }

    function renderVisualGuide(card) {
        $("#visualGuide")
            .removeAttr("hidden")
            .html(buildVisualGuideMarkup(card));
    }

    function buildStarterExamplesMarkup() {
        return cloudAtlasExamples.map((group) => `
            <section class="example-group" data-group="${escapeHtml(group.key)}">
                <div class="example-group-head">
                    <div>
                        <p class="eyebrow">${escapeHtml(group.label)}</p>
                        <h3>${escapeHtml(group.note)}</h3>
                    </div>
                </div>
                <div class="example-group-grid">
                    ${group.items.map((item) => `
                        <a class="example-card" href="${escapeHtml(item.href)}" target="_blank" rel="noopener noreferrer">
                            <img src="${escapeHtml(item.thumb)}" alt="${escapeHtml(item.name)} cloud thumbnail" loading="lazy">
                            <span class="example-label">${escapeHtml(item.name)}</span>
                            <strong>${escapeHtml(item.caption)}</strong>
                        </a>
                    `).join("")}
                </div>
            </section>
        `).join("");
    }

    function renderStarterExamples() {
        $("#starterExamples").html(buildStarterExamplesMarkup());
    }

    function syncCloudBank(items) {
        state.bankItems = Array.isArray(items) ? items : [];
        renderCloudBank(state.bankItems);
        renderHeroMenuPreviews();
        renderShapeStudioList();
        if (state.latestAnalysisCard) {
            renderAnalysis(state.latestAnalysisCard);
        }

        if (state.shapeStudio.selectedId) {
            setShapeStudioSelection(getShapeStudioItem() || state.bankItems[0] || null);
        }
    }

    function upsertSighting(item) {
        if (!item || !item.id) {
            return;
        }

        state.bankItems = [item, ...state.bankItems.filter((existing) => existing.id !== item.id)];
        renderCloudBank(state.bankItems);
        renderHeroMenuPreviews();
        renderShapeStudioList();
        if (state.latestAnalysisCard) {
            renderAnalysis(state.latestAnalysisCard);
        }
    }

    function revealAnalysis() {
        const target = document.getElementById("analysisCard");

        if (!target || target.hasAttribute("hidden")) {
            return;
        }

        target.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderCloudBank(items) {
        const bank = $("#cloudBank");

        if (!state.user) {
            state.bankItems = [];
            bank.empty();
            return;
        }

        const filteredItems = (items || []).filter((item) => {
            const entryKind = `${item.entry_kind || "analysis"}`;
            if (state.cloudBankFilter === "edits") {
                return entryKind !== "analysis" || !!item.edit_tag;
            }
            if (state.cloudBankFilter === "studio") {
                return entryKind === "studio_edit";
            }
            if (state.cloudBankFilter === "ai") {
                return entryKind === "ai_edit";
            }
            return true;
        });

        if (!filteredItems.length) {
            bank.html(
                `<div class="empty-state">${state.cloudBankFilter === "all" ? "No saved sightings yet. Analyze a cloud photo while signed in and it will appear here." : "No clouds match this filter yet. Save a studio edit or AI cloud and it will appear here."}</div>`
            );
            return;
        }

        bank.html(filteredItems.map((item) => {
            const displayItem = formatCloudCard(item);
            const labelColor = safeLabelColor(item.label_color);
            const labelTextColor = getCloudLabelTextColor(labelColor);
            const summary = item.description || item.weather_outlook || item.cloud_family;
            const savedMarkup = parseMarkupData(item.markup_data);
            const entryTag = displayItem.edit_tag || (displayItem.entry_kind === "ai_edit" ? "My AI Clouds" : displayItem.entry_kind === "studio_edit" ? "My Studio" : "");

            return `
            <article class="bank-card bank-grid-card" data-id="${item.id}">
                <button class="bank-card-surface" type="button" aria-label="Open saved result for ${escapeHtml(displayItem.display_name)}">
                    <img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.primary_cloud_type)}">
                    <span class="example-label bank-example-label" style="background:${labelColor};color:${labelTextColor}">${escapeHtml(displayItem.display_name)}</span>
                    <div class="bank-card-overlay">
                        <div class="bank-card-topline">
                            <strong>${escapeHtml(displayItem.display_name)}</strong>
                        </div>
                        <p class="bank-description">${escapeHtml(summary)}</p>
                        <div class="bank-card-footer">
                            <span>${escapeHtml(displayItem.display_height_range)}</span>
                            <span>${escapeHtml(item.captured_at)}</span>
                        </div>
                    </div>
                </button>
                <button class="bank-card-menu-button" type="button" aria-label="Open cloud actions" aria-expanded="false">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="5" cy="12" r="1.8"></circle>
                        <circle cx="12" cy="12" r="1.8"></circle>
                        <circle cx="19" cy="12" r="1.8"></circle>
                    </svg>
                </button>
                <div class="bank-card-tools">
                    <button class="button button-secondary icon-action-button download-sighting" type="button" title="Download original image" aria-label="Download original image">
                        ${bankActionIcons.download}
                    </button>
                    <button class="button button-secondary icon-action-button download-composite-sighting" type="button" title="Download share-ready cloud card" aria-label="Download share-ready cloud card">
                        ${bankActionIcons.sparkleDownload}
                    </button>
                    <button class="button button-secondary icon-action-button open-shape-studio" type="button" title="Name and draw on this cloud" aria-label="Name and draw on this cloud">
                        ${bankActionIcons.pencil}
                    </button>
                    <button class="button button-secondary icon-action-button icon-action-delete delete-sighting" type="button" title="Delete sighting" aria-label="Delete sighting">
                        ${bankActionIcons.delete}
                    </button>
                </div>
                ${savedMarkup.length ? '<span class="bank-sketch-badge">Sketched</span>' : ""}
                ${entryTag ? `<span class="bank-edit-badge">${escapeHtml(entryTag)}</span>` : ""}
            </article>
        `;
        }).join(""));
    }

    function loadSightings() {
        if (!state.user) {
            syncCloudBank([]);
            return;
        }

        $.ajax(requestOptions({
            url: apiUrl(`api/sightings.php?_=${Date.now()}`),
            method: "GET",
        }))
            .done((response) => {
                const items = response.items || [];
                syncCloudBank(items);
            })
            .fail((xhr) => {
                if (xhr.status === 401) {
                    state.user = null;
                    setAuthUi();
                    syncCloudBank([]);
                    return;
                }

                showAlert("Could not load Cloud Bank", xhr.responseJSON?.message || "Please try again.");
            });
    }

    function refreshSession(options = {}) {
        state.authRefreshPromise = $.ajax(requestOptions({
            url: apiUrl("api/session.php"),
            method: "GET",
        })).done((response) => {
            if (response.user || !options.preserveUserOnMissing) {
                state.user = response.user || null;
            }
            state.csrfToken = response.csrf_token || state.csrfToken;
            setAuthUi();
            loadSightings();
            loadAnalytics({ silent: true });
        }).fail(() => {
            setAuthUi();
        }).always(() => {
            state.authRefreshPromise = null;
        });

        return state.authRefreshPromise;
    }

    async function rememberPendingPhoto(file) {
        if (!file) {
            state.pendingPhoto = null;
            return null;
        }

        try {
            const buffer = await file.arrayBuffer();
            const type = `${file.type || ""}`.startsWith("image/") ? file.type : "image/jpeg";
            const name = file.name || "cloud-photo.jpg";
            state.pendingPhoto = new File([buffer], name, {
                type,
                lastModified: file.lastModified || Date.now(),
            });
        } catch (_) {
            state.pendingPhoto = file;
        }

        return state.pendingPhoto;
    }

    function getAnalyzePhoto() {
        if (state.pendingPhoto) {
            return state.pendingPhoto;
        }

        const fileInput = document.getElementById("cloudImage");
        if (fileInput && fileInput.files && fileInput.files[0]) {
            return fileInput.files[0];
        }

        return null;
    }

    function setPreview(file) {
        if (state.previewUrl) {
            URL.revokeObjectURL(state.previewUrl);
            state.previewUrl = "";
        }

        if (!file) {
            $("#imagePreview").attr("hidden", true).attr("src", "");
            $("#uploadPrompt").removeClass("hidden");
            $("#analyzeButton").attr("hidden", true).prop("disabled", false).text("Try analysis again");
            $("#scannerStatus").text("Ready").removeClass("status-busy");
            setUploadZoneAnalyzed(false);
            return;
        }

        state.previewUrl = URL.createObjectURL(file);
        $("#imagePreview").removeAttr("hidden").attr("src", state.previewUrl);
        $("#uploadPrompt").addClass("hidden");
        $("#analyzeButton").attr("hidden", true);
        setUploadZoneAnalyzed(false);
    }

    function setUploadZoneAnalyzed(isAnalyzed) {
        const $prompt = $("#uploadPrompt");
        $(".upload-zone").toggleClass("is-analyzed", !!isAnalyzed);
        if (isAnalyzed) {
            $("#imagePreview").attr("hidden", true);
            $prompt.removeClass("hidden");
            $prompt.find("strong").text("Choose another photo");
            $prompt.find(".upload-prompt-subtitle").text("Tap to scan a new sky");
            return;
        }

        $prompt.find("strong").text("Drop, take or choose a photo");
        $prompt.find(".upload-prompt-subtitle").text("Automatic analysis · Wide sky · Low glare");
    }

    function ensureAnalyzeUi() {
        const $panelHeader = $(".scanner-panel .panel-header");
        if (!$panelHeader.find("#scannerStatus").length) {
            $panelHeader.append('<span class="badge scanner-status" id="scannerStatus" aria-live="polite">Tap to snap or choose - analyzes automatically</span>');
        }

        const $uploadZone = $(".upload-zone");
        if ($uploadZone.length && !$uploadZone.find("#uploadLoading").length) {
            $uploadZone.append(`
                <div class="upload-loading hidden" id="uploadLoading" aria-hidden="true">
                    <span class="upload-loading-spinner" aria-hidden="true"></span>
                    <strong>Analyzing photo...</strong>
                    <span>Checking shape, texture, and coverage.</span>
                </div>
            `);
        }
    }

    function setAnalyzeLoading(isLoading) {
        const $uploadZone = $(".upload-zone");
        const $uploadLoading = $("#uploadLoading");
        const $scannerStatus = $("#scannerStatus");
        const $analysisPlaceholder = $("#analysisPlaceholder");

        $uploadZone.toggleClass("is-analyzing", isLoading).attr("aria-busy", isLoading ? "true" : "false");
        $uploadLoading.toggleClass("hidden", !isLoading).attr("aria-hidden", isLoading ? "false" : "true");

        if (isLoading) {
            $scannerStatus.text("Analyzing...").addClass("status-busy");
            if (!$analysisPlaceholder.hasClass("hidden")) {
                $analysisPlaceholder
                    .addClass("is-loading")
                    .text("Analyzing your image. Your latest cloud breakdown will appear here in a moment.");
            }
            return;
        }

        $analysisPlaceholder.removeClass("is-loading");
    }

    function showAnalysisFailure(message) {
        state.isAnalyzing = false;
        setAnalyzeLoading(false);
        $("#scannerStatus").text("Ready to retry").removeClass("status-busy");
        $("#analyzeButton").removeAttr("hidden").prop("disabled", false).text("Try analysis again");
        showAlert("Analysis failed", message || "We could not analyze that photo. You can retry the same photo.");
    }

    function registerServiceWorker() {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register(apiUrl("sw.js"))
                .catch(() => undefined);
        }
    }

    $(document).on("click", "[data-open-modal]", function () {
        openModal($(this).data("open-modal"));
    });

    $(document).on("click", "[data-close-modal]", closeModals);

    $(document).on("click", ".shape-dropdown-trigger", function (event) {
        event.stopPropagation();
        const dropdown = $(this).closest(".shape-dropdown");
        const isOpen = dropdown.hasClass("is-open");
        $(".shape-dropdown").removeClass("is-open").find(".shape-dropdown-trigger").attr("aria-expanded", "false");
        dropdown.toggleClass("is-open", !isOpen);
        dropdown.find(".shape-dropdown-trigger").attr("aria-expanded", !isOpen ? "true" : "false");
    });

    $("#heroMenuToggle").on("click", function () {
        toggleHeroMenu();
    });

    $("#heroActions").on("click", ".button", function () {
        closeHeroMenu();
    });

    $(document).on("click", function (event) {
        if (!$(event.target).closest(".shape-dropdown").length) {
            $(".shape-dropdown").removeClass("is-open").find(".shape-dropdown-trigger").attr("aria-expanded", "false");
        }
        if (!$(event.target).closest(".hero-nav").length) {
            closeHeroMenu();
        }
        if (!$(event.target).closest(".bank-card-tools, .bank-card-menu-button").length) {
            $(".bank-card").removeClass("tools-open");
            $(".bank-card-menu-button").attr("aria-expanded", "false");
        }
    });

    $(document).on("keydown", function (event) {
        if (event.key === "Escape") {
            closeHeroMenu();
        }
    });

    $(window).on("resize", function () {
        if (window.innerWidth > 1000) {
            closeHeroMenu();
        }

        if (!$("#shapeStudioModal").hasClass("hidden")) {
            resizeShapeStudioCanvas();
            redrawShapeStudioCanvas();
        }
    });

    $("#cloudBankButton").on("click", openCloudBank);
    $("#shapeStudioButton").on("click", function () {
        closeHeroMenu();
        openShapeStudio();
    });
    $("#mobileCloudBankButton").on("click", function () {
        if (!$("#cloudBankOverlay").hasClass("hidden")) {
            closeCloudBank();
            return;
        }

        closeModals();
        openCloudBank();
    });
    $("#mobileShapeStudioButton").on("click", function () {
        if (!$("#shapeStudioModal").hasClass("hidden")) {
            closeModals();
            return;
        }

        closeCloudBank();
        openShapeStudio();
    });
    $("#mobileCameraButton").on("click", function () {
        const input = document.getElementById("cloudImage");
        const uploadZone = document.querySelector(".upload-zone");
        if (uploadZone) {
            uploadZone.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        if (input) {
            input.setAttribute("capture", "environment");
            input.click();
            window.setTimeout(() => input.removeAttribute("capture"), 1500);
        }
    });
    $("#analyticsButton").on("click", function () {
        loadAnalytics().done(() => {
            if (canViewAnalytics()) {
                openModal("analyticsModal");
            }
        });
    });
    $("#cloudBankOverlay").on("click", function (event) {
        if (event.target === this) {
            closeCloudBank();
        }
    });

    $("#modalBackdrop").on("click", function (event) {
        if (event.target === this) {
            closeModals();
        }
    });

    $("#saveShapeStudioButton").on("click", saveShapeStudio);
    $("#undoShapeStudioButton").on("click", undoShapeStudio);
    $("#redoShapeStudioButton").on("click", redoShapeStudio);
    $("#resetShapeStudioViewButton").on("click", resetShapeStudioView);
    $("#panShapeStudioButton").on("click", function () {
        const nextPanMode = !state.shapeStudio.panMode;
        setShapeStudioPanMode(nextPanMode);
        $(this).toggleClass("active", nextPanMode).attr("aria-pressed", nextPanMode ? "true" : "false");
    });
    $("#shapeStudioPrevButton").on("click", function () {
        stepShapeStudioPicker(-1);
    });
    $("#shapeStudioNextButton").on("click", function () {
        stepShapeStudioPicker(1);
    });
    $("#shapeStudioChooseButton").on("click", function () {
        setShapeStudioSelection(getShapeStudioPickerItem());
    });
    $(document).on("click", "[data-cloud-bank-filter]", function () {
        state.cloudBankFilter = $(this).data("cloud-bank-filter") || "all";
        $("[data-cloud-bank-filter]").removeClass("active");
        $(this).addClass("active");
        renderCloudBank(state.bankItems);
    });

    $(document).on("click", ".bank-card-menu-button", function (event) {
        event.stopPropagation();
        const card = $(this).closest(".bank-card");
        const shouldOpen = !card.hasClass("tools-open");
        $(".bank-card").removeClass("tools-open");
        $(".bank-card-menu-button").attr("aria-expanded", "false");
        card.toggleClass("tools-open", shouldOpen);
        $(this).attr("aria-expanded", shouldOpen ? "true" : "false");
    });

    $(document).on("click", ".bank-card-tools .icon-action-button", function () {
        $(this).closest(".bank-card").removeClass("tools-open").find(".bank-card-menu-button").attr("aria-expanded", "false");
    });

    $(document).on("click", "[data-shape-picker-view]", function () {
        state.shapeStudio.pickerView = $(this).data("shape-picker-view") === "grid" ? "grid" : "stack";
        $("[data-shape-picker-view]").removeClass("active");
        $(this).addClass("active");
        renderShapeStudioList();
    });

    $(document).on("click", "[data-stroke-width]", function () {
        state.shapeStudio.strokeWidth = Number($(this).data("stroke-width")) || 6;
        state.shapeStudio.brushType = "marker";
        $("[data-stroke-width]").removeClass("active");
        $(this).addClass("active");
        $("#shapeStudioBrushLabel").text($(this).data("thickness-label") || `${state.shapeStudio.strokeWidth}px`);
        $("#shapeStudioBrushPreview").css("--stroke-preview-size", `${state.shapeStudio.strokeWidth}px`);
        $("#shapeStudioBrushDropdownButton").attr("aria-expanded", "false").closest(".shape-dropdown").removeClass("is-open");
    });

    $(document).on("click", "[data-stroke-color]", function () {
        state.shapeStudio.strokeColor = $(this).data("stroke-color") || "#ffb34d";
        $("[data-stroke-color]").removeClass("active");
        $(this).addClass("active");
        $("#shapeStudioColorChip").css("background", state.shapeStudio.strokeColor);
        $("#shapeStudioColorInput").val(state.shapeStudio.strokeColor);
    });

    $("#shapeStudioColorInput").on("change", function () {
        const value = `${$(this).val() || ""}`.trim();
        if (!/^#?[0-9a-f]{6}$/i.test(value)) {
            showAlert("Invalid colour", "Paste a full 6-digit hex value like #ffb34d.");
            $(this).val(state.shapeStudio.strokeColor);
            return;
        }

        state.shapeStudio.strokeColor = value.startsWith("#") ? value : `#${value}`;
        $("#shapeStudioColorChip").css("background", state.shapeStudio.strokeColor);
        $("[data-stroke-color]").removeClass("active");
    });

    $(document).on("click", "[data-shape-item-id]", function () {
        const card = $(this);
        const pickerIndex = Number($(this).data("shape-picker-index"));
        const id = $(this).data("shape-item-id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        const shouldOpen = state.shapeStudio.pickerView === "grid"
            || pickerIndex === Number(state.shapeStudio.pickerIndex)
            || card.hasClass("is-center");
        if (Number.isFinite(pickerIndex)) {
            state.shapeStudio.pickerIndex = pickerIndex;
            if (shouldOpen && item) {
                setShapeStudioSelection(item);
                return;
            }
            renderShapeStudioList();
            return;
        }
        setShapeStudioSelection(item || null);
    });

    const shapeStudioCarouselShell = document.getElementById("shapeStudioCarouselShell");
    if (shapeStudioCarouselShell) {
        let swipeStartX = 0;
        let swipeStartY = 0;
        let swipeLastX = 0;
        let swipeStartedAt = 0;
        let swipeTracking = false;
        let swipeMoved = false;
        let swipeAxis = null;
        let activePointerId = null;
        const shapeStudioList = document.getElementById("shapeStudioList");

        const resetSwipePosition = () => {
            if (!shapeStudioList) return;
            shapeStudioList.classList.remove("is-dragging");
            shapeStudioList.style.transform = "";
        };

        const finishSwipe = (clientX, cancelled = false) => {
            if (!swipeTracking || state.shapeStudio.pickerView !== "stack") {
                swipeTracking = false;
                activePointerId = null;
                resetSwipePosition();
                return;
            }

            const deltaX = clientX - swipeStartX;
            const elapsed = Math.max(1, performance.now() - swipeStartedAt);
            const velocity = Math.abs(deltaX) / elapsed;
            const shouldCommit = !cancelled && swipeAxis === "x"
                && (Math.abs(deltaX) >= 52 || (Math.abs(deltaX) >= 24 && velocity > 0.45));
            swipeTracking = false;
            activePointerId = null;
            resetSwipePosition();

            if (shouldCommit) {
                stepShapeStudioPicker(deltaX < 0 ? 1 : -1);
            }

            window.setTimeout(() => {
                swipeMoved = false;
            }, 180);
        };

        shapeStudioCarouselShell.addEventListener("pointerdown", (event) => {
            if (state.shapeStudio.pickerView !== "stack" || (event.pointerType === "mouse" && event.button !== 0)) {
                return;
            }
            swipeTracking = true;
            swipeStartX = event.clientX;
            swipeStartY = event.clientY;
            swipeLastX = event.clientX;
            swipeStartedAt = performance.now();
            swipeAxis = null;
            activePointerId = event.pointerId;
            shapeStudioCarouselShell.setPointerCapture?.(event.pointerId);
        });

        shapeStudioCarouselShell.addEventListener("pointermove", (event) => {
            if (!swipeTracking || activePointerId !== event.pointerId || state.shapeStudio.pickerView !== "stack") {
                return;
            }

            const deltaX = event.clientX - swipeStartX;
            const deltaY = event.clientY - swipeStartY;
            swipeLastX = event.clientX;

            if (!swipeAxis && (Math.abs(deltaX) > 8 || Math.abs(deltaY) > 8)) {
                swipeAxis = Math.abs(deltaX) > Math.abs(deltaY) ? "x" : "y";
            }
            if (swipeAxis === "y") {
                finishSwipe(event.clientX, true);
                return;
            }
            if (swipeAxis !== "x") return;

            event.preventDefault();
            swipeMoved = Math.abs(deltaX) > 10;
            if (shapeStudioList) {
                const resistedDelta = Math.max(-110, Math.min(110, deltaX * 0.72));
                shapeStudioList.classList.add("is-dragging");
                shapeStudioList.style.transform = `translate3d(${resistedDelta}px, 0, 0)`;
            }
        });

        shapeStudioCarouselShell.addEventListener("pointerup", (event) => {
            finishSwipe(event.clientX);
        });

        shapeStudioCarouselShell.addEventListener("pointercancel", () => {
            finishSwipe(swipeLastX, true);
        });

        $(document).on("click", ".shape-studio-carousel-card", function (event) {
            if (swipeMoved) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        });
    }

    const shapeStudioCanvas = document.getElementById("shapeStudioCanvas");
    if (shapeStudioCanvas) {
        const updateActivePointer = (event) => {
            state.shapeStudio.view.activePointers[event.pointerId] = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
            };
        };

        const releaseActivePointer = (pointerId) => {
            delete state.shapeStudio.view.activePointers[pointerId];
            if (Object.keys(state.shapeStudio.view.activePointers).length < 2) {
                state.shapeStudio.view.gesture = null;
            }
        };

        const maybeStartGesture = () => {
            const pointers = getShapeStudioActivePointers();
            if (pointers.length < 2) {
                return false;
            }

            const [pointA, pointB] = pointers;
            state.shapeStudio.isDrawing = false;
            state.shapeStudio.view.gesture = {
                startDistance: Math.max(distanceBetweenPoints(pointA, pointB), 1),
                startAngle: angleBetweenPoints(pointA, pointB),
                startScale: state.shapeStudio.view.scale,
                startRotation: state.shapeStudio.view.rotation,
                startOffsetX: state.shapeStudio.view.offsetX,
                startOffsetY: state.shapeStudio.view.offsetY,
                midpointX: (pointA.x + pointB.x) / 2,
                midpointY: (pointA.y + pointB.y) / 2,
            };
            return true;
        };

        const getCanvasPoint = (event) => {
            const media = document.getElementById("shapeStudioMedia");
            const width = Math.max(shapeStudioCanvas.offsetWidth || media?.offsetWidth || 1, 1);
            const height = Math.max(shapeStudioCanvas.offsetHeight || media?.offsetHeight || 1, 1);
            const rect = (media || shapeStudioCanvas).getBoundingClientRect();
            const centerX = rect.left + (rect.width / 2);
            const centerY = rect.top + (rect.height / 2);
            const scale = clampShapeStudioScale(state.shapeStudio.view.scale || 1);
            const rotation = ((state.shapeStudio.view.rotation || 0) * Math.PI) / 180;
            const dx = (event.clientX - centerX) / scale;
            const dy = (event.clientY - centerY) / scale;
            const localX = (dx * Math.cos(-rotation)) - (dy * Math.sin(-rotation));
            const localY = (dx * Math.sin(-rotation)) + (dy * Math.cos(-rotation));
            return {
                x: Math.max(0, Math.min(1000, ((localX + (width / 2)) / width) * 1000)),
                y: Math.max(0, Math.min(1000, ((localY + (height / 2)) / height) * 1000)),
            };
        };

        shapeStudioCanvas.addEventListener("pointerdown", (event) => {
            const item = getShapeStudioItem();
            if (!item) {
                return;
            }

            updateActivePointer(event);
            if (event.cancelable) {
                event.preventDefault();
            }
            try {
                shapeStudioCanvas.setPointerCapture(event.pointerId);
            } catch (_) {
                // Synthetic or already-released pointers can skip capture.
            }

            if (state.shapeStudio.panMode) {
                state.shapeStudio.isDrawing = false;
                state.shapeStudio.view.gesture = {
                    pointerId: event.pointerId,
                    startOffsetX: state.shapeStudio.view.offsetX,
                    startOffsetY: state.shapeStudio.view.offsetY,
                    startClientX: event.clientX,
                    startClientY: event.clientY,
                };
                return;
            }

            if (maybeStartGesture()) {
                return;
            }

            state.shapeStudio.isDrawing = true;
            state.shapeStudio.redoById[item.id] = [];
            const point = getCanvasPoint(event);
            const stroke = {
                color: state.shapeStudio.strokeColor,
                width: state.shapeStudio.strokeWidth,
                brush: state.shapeStudio.brushType,
                points: [point],
            };
            state.shapeStudio.strokesById[item.id] = [...(state.shapeStudio.strokesById[item.id] || []), stroke];
            redrawShapeStudioCanvas();
        });

        shapeStudioCanvas.addEventListener("pointermove", (event) => {
            if (state.shapeStudio.view.activePointers[event.pointerId]) {
                updateActivePointer(event);
            }

            if (state.shapeStudio.panMode && state.shapeStudio.view.gesture?.pointerId === event.pointerId) {
                state.shapeStudio.view.offsetX = state.shapeStudio.view.gesture.startOffsetX + (event.clientX - state.shapeStudio.view.gesture.startClientX);
                state.shapeStudio.view.offsetY = state.shapeStudio.view.gesture.startOffsetY + (event.clientY - state.shapeStudio.view.gesture.startClientY);
                applyShapeStudioView();
                return;
            }

            const activePointers = getShapeStudioActivePointers();
            if (activePointers.length >= 2) {
                if (!state.shapeStudio.view.gesture) {
                    maybeStartGesture();
                }

                const [pointA, pointB] = activePointers;
                const gesture = state.shapeStudio.view.gesture;
                if (gesture) {
                    if (event.cancelable) {
                        event.preventDefault();
                    }
                    const distance = Math.max(distanceBetweenPoints(pointA, pointB), 1);
                    const angle = angleBetweenPoints(pointA, pointB);
                    const midpointX = (pointA.x + pointB.x) / 2;
                    const midpointY = (pointA.y + pointB.y) / 2;
                    state.shapeStudio.view.scale = clampShapeStudioScale(gesture.startScale * (distance / gesture.startDistance));
                    state.shapeStudio.view.rotation = gesture.startRotation + normalizeAngleDelta(angle - gesture.startAngle);
                    state.shapeStudio.view.offsetX = gesture.startOffsetX + (midpointX - gesture.midpointX);
                    state.shapeStudio.view.offsetY = gesture.startOffsetY + (midpointY - gesture.midpointY);
                    applyShapeStudioView();
                }
                return;
            }

            if (!state.shapeStudio.isDrawing) {
                return;
            }

            if (event.cancelable) {
                event.preventDefault();
            }
            const item = getShapeStudioItem();
            const strokes = item ? state.shapeStudio.strokesById[item.id] || [] : [];
            const currentStroke = strokes[strokes.length - 1];

            if (!currentStroke) {
                return;
            }

            const coalesced = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
            const pointerEvents = coalesced.length ? coalesced : [event];
            pointerEvents.forEach((pointerEvent) => {
                currentStroke.points.push(getCanvasPoint(pointerEvent));
            });
            redrawShapeStudioCanvas();
        });

        const stopDrawing = () => {
            state.shapeStudio.isDrawing = false;
            if (getShapeStudioActivePointers().length === 0) {
                state.shapeStudio.view.gesture = null;
            }
        };

        shapeStudioCanvas.addEventListener("pointerup", (event) => {
            releaseActivePointer(event.pointerId);
            stopDrawing();
        });
        shapeStudioCanvas.addEventListener("pointercancel", (event) => {
            releaseActivePointer(event.pointerId);
            stopDrawing();
        });

        shapeStudioCanvas.addEventListener("wheel", (event) => {
            event.preventDefault();
            const delta = event.deltaY < 0 ? 0.12 : -0.12;
            state.shapeStudio.view.scale = clampShapeStudioScale((state.shapeStudio.view.scale || 1) + delta);
            applyShapeStudioView();
        }, { passive: false });
    }

    $('[data-auth-tab]').on("click", function () {
        const tab = $(this).data("auth-tab");
        $('[data-auth-tab]').removeClass("active");
        $(this).addClass("active");
        $("#loginForm").toggleClass("hidden", tab !== "login");
        $("#registerForm").toggleClass("hidden", tab !== "register");
    });

    $("#cloudImage").on("change", async function () {
        this.removeAttribute("capture");
        const file = this.files[0];
        if (!file) {
            return;
        }
        const kept = await rememberPendingPhoto(file);
        setPreview(kept);
        if (kept) {
            $("#analyzeForm").trigger("submit");
        }
    });

    const uploadZone = document.querySelector(".upload-zone");
    const cloudImageInput = document.getElementById("cloudImage");

    if (uploadZone && cloudImageInput) {
        let dragDepth = 0;

        uploadZone.addEventListener("dragenter", (event) => {
            event.preventDefault();
            dragDepth += 1;
            uploadZone.classList.add("is-dragover");
        });

        uploadZone.addEventListener("dragover", (event) => {
            event.preventDefault();
            uploadZone.classList.add("is-dragover");
        });

        uploadZone.addEventListener("dragleave", (event) => {
            event.preventDefault();
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) {
                uploadZone.classList.remove("is-dragover");
            }
        });

        uploadZone.addEventListener("dragend", () => {
            dragDepth = 0;
            uploadZone.classList.remove("is-dragover");
        });

        uploadZone.addEventListener("drop", (event) => {
            event.preventDefault();
            dragDepth = 0;
            uploadZone.classList.remove("is-dragover");

            const files = event.dataTransfer?.files;
            if (!files || !files.length) {
                return;
            }

            cloudImageInput.files = files;
            const [file] = files;
            rememberPendingPhoto(file).then((kept) => {
                setPreview(kept);
                if (kept) {
                    $("#analyzeForm").trigger("submit");
                }
            });
        });
    }

    $("#analyzeForm").on("submit", async function (event) {
        event.preventDefault();

        if (state.isAnalyzing) {
            return;
        }

        let sourceFile = getAnalyzePhoto();
        if (!sourceFile) {
            showAlert("No photo", "Take or choose a photo first.");
            return;
        }

        if (!state.pendingPhoto) {
            sourceFile = await rememberPendingPhoto(sourceFile) || sourceFile;
        }

        state.isAnalyzing = true;
        const $form = $(this);
        $("#analyzeButton").attr("hidden", true).prop("disabled", true);
        setAnalyzeLoading(true);
        $("#scannerStatus").text("Preparing photo...").addClass("status-busy");

        let uploadFile = state.pendingPhoto || sourceFile;

        try {
            uploadFile = await prepareCloudImageForAnalysis(uploadFile);
        } catch (_) {
            uploadFile = state.pendingPhoto || sourceFile;
        }

        const formData = new FormData();
        formData.append("cloud_image", uploadFile);
        const csrfToken = $form.find('input[name="csrf_token"]').val();
        if (csrfToken) {
            formData.append("csrf_token", csrfToken);
        }

        $("#scannerStatus").text("Analyzing...").addClass("status-busy");

        $.ajax(requestOptions({
            url: apiUrl("api/analyze.php"),
            method: "POST",
            data: formData,
            processData: false,
            contentType: false,
            dataType: "text",
            timeout: 120000,
        })).done((rawText, _textStatus, jqXHR) => {
            const contentType = (jqXHR.getResponseHeader("Content-Type") || "").toLowerCase();
            const trimmed = `${rawText ?? ""}`.trim();

            if (!trimmed) {
                showAnalysisFailure("Cloudify did not receive a result. Check your connection and try again.");
                return;
            }

            if (contentType.includes("text/html") || /^<!doctype/i.test(trimmed) || trimmed.startsWith("<html")) {
                showAnalysisFailure("The photo could not be processed. Try a smaller image or choose another photo.");
                return;
            }

            let response;
            try {
                response = parseJsonLenient(trimmed);
            } catch (_) {
                showAnalysisFailure("Cloudify received an unreadable result. Please try the photo again.");
                return;
            }

            if (!response || response.ok === false) {
                showAnalysisFailure(response?.message || "That photo could not be analyzed. Please try another.");
                return;
            }

            if (!response.analysis || typeof response.analysis !== "object") {
                showAnalysisFailure("No cloud result was returned. Please try the photo again.");
                return;
            }

            state.isAnalyzing = false;
            setAnalyzeLoading(false);
            $("#scannerStatus").text("Ready").removeClass("status-busy");
            $("#analyzeButton").attr("hidden", true);
            state.latestAnalysisSightingId = response.sighting?.id || null;
            state.latestAnalysisImageUrl = response.sighting?.image_url || $("#imagePreview").attr("src") || "";
            renderAnalysis(response.analysis);
            revealAnalysis();
            loadAnalytics({ silent: true });

            if (response.sighting) {
                upsertSighting(response.sighting);
                showToast("Saved to Cloud Bank", response.message || "Your cloud was saved.");
            } else if (response.saved) {
                loadSightings();
                showToast("Saved to Cloud Bank", response.message || "Your cloud was saved.");
            } else {
                showToast("Analysis ready", response.message || "Sign in to save this sighting to My Cloud Bank.");
            }
        }).fail((xhr, textStatus) => {
            const raw = xhr.responseText || "";
            const emptyBody = raw.trim() === "";
            let msg = xhr.responseJSON?.message;
            if (!msg && raw) {
                try {
                    const parsed = parseJsonLenient(raw);
                    msg = parsed?.message;
                } catch (_) {
                    msg = "";
                }
            }
            if (!msg && textStatus === "timeout") {
                msg = "The analysis took too long. Try a smaller image.";
            } else if (!msg && emptyBody && xhr.status === 0) {
                msg = "Cloudify could not connect. Check your connection and try again.";
            } else if (!msg && emptyBody && (xhr.status === 502 || xhr.status === 503 || xhr.status === 504)) {
                msg = "The analysis service took too long to respond. Please try again.";
            } else if (!msg && emptyBody) {
                msg = "Cloudify did not receive a result. Please try again.";
            } else if (!msg && textStatus === "parsererror") {
                msg = "Cloudify received an unreadable result. Please try again.";
            } else if (!msg) {
                msg = xhr.status ? `Request failed (HTTP ${xhr.status}). Please try again.` : "Please try another image.";
            }
            showAnalysisFailure(msg);
        }).always(() => {
            state.isAnalyzing = false;
            $("#analyzeButton").prop("disabled", false);
        });
    });

    $("#loginForm").on("submit", function (event) {
        event.preventDefault();
        const $form = $(this);
        const $submit = $form.find('button[type="submit"]');
        $submit.prop("disabled", true).text("Signing in...");
        $.ajax(requestOptions({
            url: apiUrl("api/login.php"),
            method: "POST",
            data: $form.serialize(),
        }))
            .done((response) => {
                state.user = response.user || state.user;
                state.csrfToken = response.csrf_token || state.csrfToken;
                setAuthUi();
                closeModals();
                showToast("Signed in", response.message);
                refreshSession({ preserveUserOnMissing: true }).done((sessionResponse) => {
                    if (!sessionResponse.user) {
                        showAlert(
                            "Session not sticking",
                            authFailureMessage({ responseJSON: sessionResponse }, "The server accepted the sign-in, but the browser did not keep the session cookie.")
                        );
                    }
                });
            })
            .fail((xhr) => showAlert("Sign in failed", authFailureMessage(xhr, "Please try again.")))
            .always(() => {
                $submit.prop("disabled", false).text("Sign In");
            });
    });

    $("#registerForm").on("submit", function (event) {
        event.preventDefault();
        const $form = $(this);
        const $submit = $form.find('button[type="submit"]');
        $submit.prop("disabled", true).text("Creating account...");
        $.ajax(requestOptions({
            url: apiUrl("api/register.php"),
            method: "POST",
            data: $form.serialize(),
        }))
            .done((response) => {
                state.user = response.user || state.user;
                state.csrfToken = response.csrf_token || state.csrfToken;
                setAuthUi();
                closeModals();
                showToast("Account created", response.message);
                refreshSession({ preserveUserOnMissing: true }).done((sessionResponse) => {
                    if (!sessionResponse.user) {
                        showAlert(
                            "Session not sticking",
                            authFailureMessage({ responseJSON: sessionResponse }, "The server created the account, but the browser did not keep the session cookie.")
                        );
                    }
                });
            })
            .fail((xhr) => showAlert("Could not create account", authFailureMessage(xhr, "Please try again.")))
            .always(() => {
                $submit.prop("disabled", false).text("Create Account");
            });
    });

    $(document).on("click", ".delete-sighting", function () {
        const card = $(this).closest(".bank-card");
        const id = card.data("id");

        showConfirm("Delete sighting?", "This removes the image and all of its saved cloud notes.", function () {
            $.ajax(requestOptions({
                url: apiUrl(`api/sightings.php?id=${id}`),
                method: "DELETE",
            })).done((response) => {
                closeModals();
                loadSightings();
                showAlert("Removed", response.message);
            }).fail((xhr) => {
                showAlert("Could not delete", xhr.responseJSON?.message || "Please try again.");
            });
        });
    });

    $(document).on("click", ".download-sighting", function () {
        const id = $(this).closest(".bank-card").data("id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        if (item) {
            downloadSightingImage(item);
        }
    });

    $(document).on("click", ".download-composite-sighting", function () {
        const id = $(this).closest(".bank-card").data("id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        if (item) {
            downloadComposedSighting(item);
        }
    });

    $(document).on("click", ".open-shape-studio", function () {
        const id = $(this).closest(".bank-card").data("id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        openShapeStudio(item || null);
    });

    $(document).on("click", ".open-latest-shape-studio", function () {
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(state.latestAnalysisSightingId));
        openShapeStudio(item || null);
    });

    $(document).on("click", ".bank-card-surface, .view-sighting-details", function () {
        const card = $(this).closest(".bank-card");
        const id = card.data("id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        openSightingDetail(item || null);
    });

    $(document).on("click", ".hero-menu-thumb-button", function () {
        const id = $(this).data("sighting-id");
        const item = state.bankItems.find((entry) => Number(entry.id) === Number(id));
        closeHeroMenu();
        openSightingDetail(item || null);
    });

    $("#confirmActionButton").on("click", function () {
        if (typeof state.confirmHandler === "function") {
            state.confirmHandler();
        }
    });

    window.addEventListener("appinstalled", () => {
        $("#installAppButton").attr("hidden", true);
        state.deferredInstallPrompt = null;
    });

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        state.deferredInstallPrompt = event;
        $("#installAppButton").removeAttr("hidden");
    });

    $("#installAppButton").on("click", async function () {
        if (!state.deferredInstallPrompt) {
            return;
        }

        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        $(this).attr("hidden", true);
    });

    $("#logoutButton").on("click", function () {
        $.ajax(requestOptions({
            url: apiUrl("api/logout.php"),
            method: "POST",
        }))
            .done((response) => {
                state.user = null;
                setAuthUi();
                syncCloudBank([]);
                renderAnalytics(null);
                $.get(apiUrl("api/session.php")).always((sessionResponse) => {
                    if (sessionResponse?.csrf_token) {
                        state.csrfToken = sessionResponse.csrf_token;
                    }
                    showAlert("Signed out", response.message);
                });
            })
            .fail((xhr) => showAlert("Could not sign out", xhr.responseJSON?.message || "Please try again."));
    });

    $("#profileForm").on("submit", function (event) {
        event.preventDefault();
        state.preferences.heightUnit = $("#profileHeightUnit").val() === "imperial" ? "imperial" : "metric";
        state.preferences.temperatureUnit = $("#profileTemperatureUnit").val() === "imperial" ? "imperial" : "metric";
        savePreferences();

        $.ajax(requestOptions({
            url: apiUrl("api/profile.php"),
            method: "POST",
            data: $(this).serialize(),
        })).done((response) => {
            state.user = response.user;
            setAuthUi();
            closeModals();
            renderAnalysis(state.latestAnalysisCard);
            loadSightings();
            showAlert("Profile saved", response.message);
        }).fail((xhr) => {
            showAlert("Could not save profile", xhr.responseJSON?.message || "Please try again.");
        });
    });

    $(function () {
        loadPreferences();
        setAuthUi();
        ensureAnalyzeUi();
        initializeUploadIllustration();
        setPreview(null);
        renderAnalysis(null);
        renderAnalytics(null);
        renderStarterExamples();
        loadSightings();
        loadAnalytics({ silent: true });
        refreshSession();
        registerServiceWorker();
    });
})(jQuery);
