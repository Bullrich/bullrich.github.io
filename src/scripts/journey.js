// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
// It is one long camera shot: down a street with a building per job, through the doors of the HQ
// into a server room with a drive per project, up to a wall of TVs with a channel per post. Then
// the headset comes off, and the contact form is on a monitor on the desk.
// Scrolling picks the stop; the move to it then plays on its own, so it never rests halfway.
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const find = name => root.querySelector(`[data-${name}]`);
    const view = root.firstElementChild;
    const stops = [...root.querySelectorAll("[data-stop]")];
    const [city, world, road, fade] = ["city", "world", "road", "fade"].map(find);
    const [canvas, map, yearLabel] = ["matrix", "map", "year-label"].map(find);
    const [tiltButton, form] = ["tilt", "contact"].map(find);
    const [goggles, stage] = ["goggles", "stage"].map(find);
    const hud = map.parentElement;
    const navbar = document.getElementById("navbar");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const CAMERA = 700; // the CSS perspective of .city: how far the camera is from z = 0
    const EYE = 280; // eye height
    const DEPTH = 1400; // how far away a card starts
    const STREET = 1000; // width of the street
    const BLOCK = 1300; // from one company building to the next
    // Buildings by company size, from a house to a skyscraper: width, height, depth, and how high
    // the icon hangs
    const SIZES = {
        1: { w: 420, h: 250, d: 300, icon: 262 },
        2: { w: 480, h: 470, d: 340, icon: 215 },
        3: { w: 620, h: 740, d: 420, icon: 260 },
        4: { w: 680, h: 1080, d: 440, icon: 420 },
        5: { w: 960, h: 2300, d: 700, icon: 640 },
    };
    const HALL = 330; // from the middle of the server room to the racks
    const AISLE = 800; // from one project's rack to the next
    const TURN = Math.PI / 180;
    const NEON = ["orange", "purple", "green"].map(name => `var(--color-brand-${name})`);

    const clamp = value => Math.min(1, Math.max(0, value));
    const ease = value => value * value * (3 - 2 * value);
    const listItems = name => [...find(name).children].map(li => li.textContent.trim());

    // Districts in order, with the stop each one starts at
    const districts = [];
    stops.forEach((stop, i) => {
        const name = stop.dataset.district;
        if (districts.at(-1)?.name !== name) districts.push({ name, first: i, count: 0 });
        districts.at(-1).count++;
    });
    const firstStop = name => districts.find(district => district.name === name)?.first ?? 0;

    let size = {}; // measurements taken in setup()
    let things = []; // everything in the world, with its place, so far-off things can be hidden
    let drives = [];
    let screens = [];
    let features = []; // the TVs that come forward, one per post
    let headset;
    let hq;
    let poses = []; // where the camera stands and looks at each stop
    let frame = 0;
    let position = null; // where the camera is, in stops
    let target = 0; // the stop it is heading for
    let move = null; // the step being played: { from, to, progress }
    let curtain = 0; // hides the cut when jumping several stops
    let lastFrame = 0;
    let turnedAt = { raw: 0, direction: 1 }; // scroll position and direction, for picking a stop
    const look = { x: 0, y: 0 }; // where the visitor is looking, -1 to 1

    // ---------- Building the world ----------

    const element = (parent, className, text = "") => {
        const node = parent.appendChild(document.createElement("div"));
        node.className = className;
        node.textContent = text;
        return node;
    };

    // A flat panel whose bottom centre sits at x, y, z. Boxes are made of several of these.
    const panel = (parent, className, width, height, [x, y, z], turn = "", text = "") => {
        const node = element(parent, `panel ${className}`, text);
        node.style.cssText = `width: ${width}px; height: ${height}px; left: ${-width / 2}px; top: ${-height}px`;
        node.style.transform = `translate3d(${x}px, ${y}px, ${z}px) ${turn}`;
        return node;
    };

    // A solid block with its bottom centre at x, y, z (z is its front)
    const box = (parent, className, [x, y, z], [w, h, d]) => {
        const node = element(parent, `solid ${className}`);
        node.style.transform = `translate3d(${x}px, ${y}px, ${z}px)`;
        panel(node, "front", w, h, [0, 0, 0]);
        panel(node, "side", d, h, [-w / 2, 0, -d / 2], "rotateY(-90deg)");
        panel(node, "side", d, h, [w / 2, 0, -d / 2], "rotateY(90deg)");
        panel(node, "top", w, d, [0, -h, 0], "rotateX(90deg)");
        return node;
    };

    // Put something in the world and remember where it is along the way
    const place = (className, x, z, turn = 0) => {
        const node = element(world, `thing ${className}`);
        node.style.transform = `translate3d(${x}px, 0, ${z}px) rotateY(${turn}deg)`;
        const thing = { node, z };
        things.push(thing);
        return thing;
    };

    // The blue square monster, in blocks. Its front is at z = 0
    const monster = (parent, position, scale, turn = 0) => {
        const node = element(parent, "monster");
        node.style.transform = `translate3d(${position.map(value => `${value}px`).join()}) rotateY(${turn}deg) scale3d(${scale}, ${scale}, ${scale})`;
        const head = box(node, "blue", [-20, -124, 0], [110, 56, 70]);
        panel(head, "eye", 10, 10, [-31, -31, 1]);
        panel(head, "eye", 11, 11, [9, -31, 1]);
        box(node, "blue", [0, -14, 0], [70, 110, 70]);
        box(node, "blue", [55, -14, -10], [40, 30, 50]);
        box(node, "blue", [-27, 0, 0], [15, 14, 70]);
        box(node, "blue", [27, 0, 0], [15, 14, 70]);
        panel(node, "arm", 23, 28, [16, -92, 2]);
    };

    // ---------- The street ----------

    const jobZ = i => -900 - i * BLOCK;
    const sideOf = i => (i % 2 ? 1 : -1);

    function buildStreet(jobs, end) {
        const signs = [
            ...new Set(
                [...root.querySelectorAll(".stop-tech li")].flatMap(li =>
                    li.textContent.split(",").map(text => text.trim())
                )
            ),
        ].filter(text => text.length <= 12);

        jobs.forEach((stop, i) => {
            const side = sideOf(i);
            const { landmark, company, scale } = stop.dataset;
            const { w, h, d, icon } = SIZES[scale];
            const tall = { 1: 130, 2: 190, 5: 400 }[scale] ?? 260; // size of the icon
            const thing = place("building", (side * STREET) / 2, jobZ(i), -side * 90);
            const { node } = thing;
            node.style.setProperty("--neon", NEON[i % 3]);
            const sign = element(node, "neon-sign company-sign", company);

            if (scale === "1") {
                buildHouse(node, w, h, d);
                sign.style.fontSize = "1.6rem";
                sign.style.transform = `translate3d(-50%, ${-h + 8}px, 24px)`;
            } else {
                box(node, "office", [0, 0, 0], [w, h, d]);
                if (scale === "5") {
                    box(node, "office", [0, -h, -60], [w - 240, 420, d - 160]);
                    thing.far = 12000; // it looms over the whole street
                }
                const front = Math.min(w - 40, 560);
                panel(node, "entrance", front, 190, [0, 0, 3]);
                box(node, "canopy", [0, -190, 70], [front + 40, 18, 68]);
                sign.style.fontSize = scale === "5" ? "6rem" : "2.6rem";
                sign.style.transform = `translate3d(-50%, ${-icon - tall - (scale === "5" ? 180 : 92)}px, 30px)`;
            }

            if (landmark === "monster") {
                // The owner's own company: the monster itself stands in the front yard,
                // or on the roof where a card would hide the yard
                monster(node, size.wide ? [80, 0, 190] : [0, -h - 160, -70], 0.95, side * 40);
                return;
            }
            const plate = box(node, `icon icon-${landmark}`, [0, -icon, 44], [tall, tall, 40]);
            plate.querySelector(".front").innerHTML =
                `<svg><use href="#landmark-${landmark}" /></svg>`;
        });

        // Ordinary towers fill the gaps on both sides
        const gap = size.narrow ? 640 : 470;
        let n = 0;
        for (const side of [-1, 1]) {
            for (let z = 300; z > end + 500; z -= gap) {
                // Towers reach 360 back from z; leave room for the company buildings
                const taken = jobs.some(({ dataset }, i) => {
                    const room =
                        SIZES[dataset.scale].w / 2 + (dataset.landmark === "monster" ? 60 : 30);
                    return sideOf(i) === side && z - 360 < jobZ(i) + room && z > jobZ(i) - room;
                });
                if (taken) continue;
                n++;
                const height = 300 + ((n * 173) % 460);
                const width = 180 + ((n * 67) % 120);
                const { node } = place("tower", (side * STREET) / 2, z);
                node.style.setProperty("--neon", NEON[n % 3]);
                const block = (inset, bottom, w, h, depth) => {
                    const x = side * inset;
                    panel(node, "windows", w, h, [x + (side * w) / 2, bottom, -inset]);
                    const wall = [x, bottom, -inset - depth / 2];
                    panel(node, "windows shade", depth, h, wall, `rotateY(${-side * 90}deg)`);
                };
                block(0, 0, width, height, 360);
                if (n % 3 === 0) block(35, -height, width - 60, 150, 240);
                if (n % 2) {
                    const sign = element(node, "sign", signs[n % signs.length]);
                    sign.style.transform = `translate3d(${side < 0 ? 4 : -54}px, ${-height * 0.85}px, 6px)`;
                }
            }
        }
        for (let z = -200; z > end + 600; z -= 1100) {
            place("steam", ((z / 100) % 2 ? 1 : -1) * 260, z);
        }
    }

    // A small house: gable towards the street, pitched roof, a fence
    function buildHouse(node, w, h, d) {
        const rise = 170;
        box(node, "house", [0, 0, 0], [w, h, d]);
        panel(node, "house-door", 84, 150, [0, 0, 3]);
        for (const x of [-138, 138]) panel(node, "house-window", 90, 84, [x, -66, 3]);
        panel(node, "gable", w, rise, [0, -h, 0]);
        const slope = Math.hypot(w / 2, rise);
        const lean = Math.atan2(w / 2, rise) / TURN;
        for (const side of [-1, 1]) {
            const at = [(side * w) / 2, -h, -d / 2];
            panel(node, "house-roof", d, slope, at, `rotateY(${side * 90}deg) rotateX(${lean}deg)`);
        }
        for (const x of [-190, 190]) panel(node, "fence", 210, 46, [x, 0, 90]);
    }

    // ---------- Blue Square Monster HQ, across the end of the street ----------

    function buildHq(z) {
        const thing = place("hq", 0, z);
        const { node } = thing;
        const doors = [-1, 1].map(side => panel(node, "door", 150, 430, [side * 75, 0, -8]));
        panel(node, "hq-front", 2200, 860, [0, 0, 0]);
        const sign = element(node, "neon-sign hq-sign", "Blue Square Monster");
        sign.style.transform = "translate3d(-50%, -600px, 14px)";
        box(node, "plinth", [0, -860, 0], [420, 40, 200]);
        monster(node, [0, -900, -40], 2.2);
        return { ...thing, doors };
    }

    // ---------- The server room ----------

    // Small models that sit inside the drives, made of blocks
    const models = {
        robot(node) {
            box(node, "white", [-16, 0, 6], [14, 26, 20]);
            box(node, "white", [16, 0, 6], [14, 26, 20]);
            box(node, "green", [0, -26, 10], [64, 44, 34]);
            const head = box(node, "green", [0, -74, 16], [84, 50, 44]);
            panel(head, "visor", 64, 24, [0, -14, 1]);
            box(node, "orange", [0, -124, 0], [8, 18, 8]);
            panel(node, "page", 40, 38, [-19, -24, 38], "rotateY(24deg)");
            panel(node, "page", 40, 38, [19, -24, 38], "rotateY(-24deg)");
        },
        cube(node) {
            const safe = box(node, "purple", [0, -14, 45], [96, 96, 90]);
            panel(safe, "lock", 30, 36, [0, -28, 1]);
            box(node, "orange", [-86, -70, 10], [22, 22, 22]);
            box(node, "green", [84, -30, 30], [18, 18, 18]);
            box(node, "gold", [62, -128, 0], [16, 16, 16]);
            box(node, "white", [0, 0, 20], [40, 14, 40]);
        },
        splitter(node) {
            const coin = box(node, "gold", [0, -92, 14], [58, 58, 14]);
            panel(coin, "stamp", 30, 30, [0, -14, 1]);
            box(node, "orange", [0, -58, 12], [12, 34, 12]);
            box(node, "orange", [0, -46, 12], [172, 12, 12]);
            for (const x of [-80, 0, 80]) {
                if (x) box(node, "orange", [x, -36, 12], [12, 10, 12]);
                box(node, "gold", [x, 0, 16], [36, 36, 14]);
            }
        },
        crate(node) {
            box(node, "gold", [0, 0, 40], [100, 84, 80]);
        },
    };

    // The racks are a grid of 3 by 8 slots per bay. A project's drive fills the middle slot of the
    // second row from the floor, so it has to be exactly this big
    const RACK = { height: 620, columns: 3, rows: 8 };
    const SLOT = { w: 232, h: 64, bottom: 105, index: 19, depth: 210 };
    const rackZ = (hqZ, k) => hqZ - 10 - AISLE * (k + 1.5);

    function buildServers(hqZ, projects, end) {
        const names = listItems("products");
        const bays = Math.ceil((hqZ - end) / AISLE);
        const { height } = RACK;
        for (let k = 0; k < bays; k++) {
            const near = hqZ - 10 - k * AISLE;
            const length = Math.min(AISLE, near - end);
            const { node } = place("bay", 0, near);
            panel(node, "bay-floor", HALL * 2, length, [0, -2, 0], "rotateX(90deg)");
            panel(node, "bay-ceiling", HALL * 2, length, [0, -height, 0], "rotateX(90deg)");
            for (const side of [-1, 1]) {
                const at = [side * HALL, 0, -length / 2];
                const wall = panel(node, "racks", length, height, at, `rotateY(${-side * 90}deg)`);
                for (let i = 0; i < RACK.columns * RACK.rows; i++) {
                    const name = names[(i * 5 + k * 7 + (side > 0 ? 3 : 0)) % names.length];
                    const unit = element(wall, "unit", i % 3 ? "" : name);
                    unit.style.setProperty("--neon", NEON[(i + k) % 3]);
                    const stop = projects[k - 1];
                    if (i === SLOT.index && stop && sideOf(stops.indexOf(stop)) === side) {
                        unit.className = "slot";
                        unit.textContent = "";
                    }
                }
            }
        }

        drives = projects.map((stop, k) => {
            const side = sideOf(stops.indexOf(stop));
            const { node } = place("drive", side * (HALL - 2), rackZ(hqZ, k), -side * 90);
            // The tray grows out of the rack, open at the top, with a lid hinged at the back
            const { w, h, bottom, depth } = SLOT;
            const tray = element(node, "solid tray");
            panel(tray, "tray-floor", w, depth, [0, -bottom - 2, depth], "rotateX(90deg)");
            panel(tray, "tray-wall", w, h, [0, -bottom, 3]);
            for (const x of [-w / 2, w / 2]) {
                panel(tray, "tray-side", depth, h, [x, -bottom, depth / 2], "rotateY(90deg)");
            }
            const front = panel(tray, "tray-front", w, h, [0, -bottom, depth]);
            front.textContent = stop.querySelector("h2").textContent.trim();
            const model = element(node, "solid model");
            (models[stop.dataset.landmark] ?? models.crate)(model);
            const lid = panel(node, "tray-lid", w, depth, [0, -bottom - h, 6]);
            return { tray, model, lid, at: stops.indexOf(stop) };
        });
    }

    // ---------- The wall of TVs ----------

    function buildTvs(z, room) {
        const { node } = place("tvs", 0, z);
        const height = 900;
        panel(node, "tv-floor", 2000, room, [0, 0, room], "rotateX(90deg)");
        panel(node, "tv-back", 2000, height, [0, 0, -140]);
        for (const side of [-1, 1]) {
            panel(
                node,
                "tv-side",
                room + 140,
                height,
                [side * 1000, 0, room / 2 - 70],
                `rotateY(${-side * 90}deg)`
            );
        }
        const shows = ["bars", "static", "blue", "code", "static", "test"];
        screens = [];
        features = [];
        // These slots belong to the TVs that come forward
        const featured = ["-1,1", "1,1", "0,2"];
        const columns = size.narrow ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
        columns.forEach((column, i) => {
            for (let row = 0; row < 3; row++) {
                const wobble = ((i * 37 + row * 53) % 40) - 20;
                const at = [column * 330 + wobble / 2, -20 - row * 262, wobble];
                const tv = box(node, "tv", at, [306, 244, 120]);
                const channel = featured.indexOf(`${column},${row}`);
                if (channel >= 0) {
                    tv.classList.add("feature");
                    screens.push(panel(tv, "screen static", 286, 208, [0, -26, 1]));
                    features[channel] = { node: tv, at };
                    continue;
                }
                const show = shows[(i * 2 + row * 5) % shows.length];
                const screen = panel(tv, `screen ${show}`, 236, 188, [-18, -28, 1]);
                if (show === "blue") {
                    screen.innerHTML = '<svg><use href="#landmark-monster" /></svg>';
                }
                screens.push(screen);
            }
        });
        // They lose signal in a scattered order
        screens.sort((a, b) => ((screens.indexOf(a) * 7) % 5) - ((screens.indexOf(b) * 7) % 5));
    }

    // ---------- Where the camera stands ----------

    // Stand at "eye" and look so that "focus" shows up right/up pixels from the middle
    function aim(eye, focus, right, up) {
        const ahead = eye.z - focus.z;
        const across = focus.x - eye.x;
        const yaw = Math.atan2(across, ahead) - Math.atan(right / CAMERA);
        const pitch =
            Math.atan2(focus.h - eye.h, Math.hypot(ahead, across)) - Math.atan(up / CAMERA);
        return { ...eye, yaw: yaw / TURN, pitch: pitch / TURN };
    }

    function buildWorld() {
        const of = name => stops.filter(stop => stop.dataset.district === name);
        const jobs = of("Work");
        const projects = of("Projects");
        const hqZ = jobZ(jobs.length - 1) - 1800;
        const hallEnd = rackZ(hqZ, projects.length - 1) - AISLE / 2;
        const room = 1000;
        const tvZ = hallEnd - room;

        things.forEach(({ node }) => node.remove());
        things = [];
        buildStreet(jobs, hqZ);
        hq = buildHq(hqZ);
        buildServers(hqZ, projects, hallEnd);
        buildTvs(tvZ, room);
        headset = buildHeadset();
        Object.assign(size, { hqZ, tvZ });

        const cardBottom = size.height - hud.offsetHeight - 30;
        const aside = Math.min(300, size.width * 0.2);
        poses = stops.map((stop, i) => {
            const side = sideOf(i);
            // Beside the card on wide screens, in the space above it on others
            const free = Math.max(120, cardBottom - stop.offsetHeight);
            const right = size.wide ? side * aside : 0;
            const up = size.wide ? 24 : size.height * 0.52 - free / 2;
            const { district } = stop.dataset;
            if (district === "Work") {
                const eye = { x: -side * 340, h: EYE, z: jobZ(i) + (size.wide ? 430 : 760) };
                const { icon, w } = SIZES[stop.dataset.scale];
                // Look at the icon, or higher up a skyscraper
                const onRoof = stop.dataset.landmark === "monster" && !size.wide;
                const h =
                    { 1: onRoof ? 440 : 270, 5: 960 }[stop.dataset.scale] ??
                    icon + (size.wide ? 180 : 250);
                if (stop.dataset.scale === "1") {
                    // Step closer to a house
                    eye.x = -side * (size.wide ? 60 : 200);
                    eye.z = jobZ(i) + (size.wide ? 330 : 480);
                }
                const z =
                    jobZ(i) +
                    (stop.dataset.landmark === "monster" && size.wide ? side * (w / 4) : 0);
                return aim(eye, { x: (side * STREET) / 2, h, z }, right, up);
            }
            if (district === "Projects") {
                const z = rackZ(hqZ, i - jobs.length);
                const eye = {
                    x: -side * (size.wide ? 130 : 250),
                    h: 430,
                    z: z + (size.wide ? 270 : 330),
                };
                return aim(eye, { x: side * (HALL - 105), h: 165, z }, right, up);
            }
            return { x: 0, h: 380, z: tvZ + 930, yaw: 0, pitch: 0 };
        });
    }

    // The camera between two stops: turn to face the way ahead, travel, then turn to the next thing
    function cameraAt(position) {
        const from = poses[Math.floor(position)];
        const to = poses[Math.ceil(position)];
        const t = position - Math.floor(position);
        const travel = ease(clamp((t - 0.1) / 0.8));
        const mix = (a, b, amount) => a + (b - a) * amount;
        const away = 1 - ease(clamp(t / 0.36));
        const back = ease(clamp((t - 0.64) / 0.36));
        // Walk through the HQ doors in the middle, not at an angle
        const middle = from.z > size.hqZ && to.z < size.hqZ;
        const x = middle
            ? from.x * (1 - ease(clamp(t / 0.4))) + to.x * back
            : mix(from.x, to.x, travel);
        return {
            x,
            h: middle ? mix(EYE, to.h, back) : mix(from.h, to.h, travel),
            z: mix(from.z, to.z, travel),
            yaw: from.yaw * away + to.yaw * back,
            pitch: from.pitch * away + to.pitch * back,
        };
    }

    // ---------- Falling code on the monitor ----------

    const GLYPHS = "アイウエオカキクケコサシスセソ0123456789<>/{}";
    let drops = [];
    let rainTimer = 0;
    const pen = canvas.getContext("2d");

    function drawCode() {
        const box = root.getBoundingClientRect();
        if (document.hidden || box.bottom < 0 || box.top > innerHeight) return;
        pen.fillStyle = "rgb(2 10 7 / 0.14)";
        pen.fillRect(0, 0, canvas.width, canvas.height);
        pen.fillStyle = "#00b87c";
        pen.font = "700 16px monospace";
        drops = drops.map((y, column) => {
            pen.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], column * 20, y * 20);
            return y * 20 > canvas.height && Math.random() > 0.96 ? 0 : y + 1;
        });
    }

    function toggleCode(on) {
        if (on && !rainTimer) rainTimer = setInterval(drawCode, 70);
        if (!on && rainTimer) rainTimer = clearInterval(rainTimer) ?? 0;
    }

    // ---------- Moving through the city ----------

    // Distance scrolled for each stop, and where the section starts
    const step = () => (root.offsetHeight - view.offsetHeight) / (stops.length - 1);
    const start = () => root.getBoundingClientRect().top + scrollY - size.nav;

    // Pick a stop from the scroll position. A move starts a third of the way to the next stop, in
    // the direction of travel; small wobbles don't count as turning back
    function chooseTarget(raw) {
        const last = stops.length - 1;
        const { direction } = turnedAt;
        if ((raw - turnedAt.raw) * direction > 0) turnedAt.raw = raw;
        else if (Math.abs(raw - turnedAt.raw) > 0.08) turnedAt = { raw, direction: -direction };
        const next = turnedAt.direction > 0 ? Math.ceil(raw - 0.3) : Math.floor(raw + 0.3);
        target = Math.min(last, Math.max(0, next));
    }

    // How long the step between two neighbouring stops takes, in ms
    function duration({ from, to }) {
        const arrival = Math.max(from, to);
        const { district } = stops[arrival].dataset;
        const enters = firstStop(district) === arrival;
        if (district === "Contact") return 5600;
        if (district === "Writing") return enters ? 3400 : 2200;
        if (district === "Projects") return enters ? 5000 : 2800;
        return 2400;
    }

    // Play the current step, and start the next one if there is further to go
    function advance(time) {
        const elapsed = Math.min(50, Math.max(0, time - lastFrame));
        lastFrame = time;
        curtain = Math.max(0, curtain - elapsed / 500);
        if (!move && position !== target) {
            const direction = Math.sign(target - position);
            if (Math.abs(target - position) > 2) {
                position = target - direction;
                curtain = 1;
            }
            move = { from: position, to: position + direction, progress: 0 };
        }
        if (!move) return;
        // Turned back halfway: play the same step in reverse
        if ((target - move.from) * (move.to - move.from) <= 0) {
            move = { from: move.to, to: move.from, progress: 1 - move.progress };
        }
        const remaining = Math.abs(target - move.to);
        move.progress += (elapsed / duration(move)) * (1 + remaining * 0.7);
        if (move.progress >= 1) {
            position = move.to;
            move = null;
        } else {
            position = move.from + (move.to - move.from) * move.progress;
        }
    }

    function renderCards(scene) {
        const cardTop = size.height - hud.offsetHeight - 30;
        stops.forEach((stop, i) => {
            const distance = i - position; // above 0 is ahead, below 0 is behind the camera
            const { landmark, district } = stop.dataset;
            const near = Math.abs(distance);
            const { style } = stop;
            style.pointerEvents = near < 0.4 ? "auto" : "none";
            style.top = size.wide ? "" : `${cardTop}px`;

            if (district === "Contact") {
                // The monitor: it stays put on the desk
                style.transform = `translate(-50%, ${size.wide ? "-50%" : "-100%"})`;
                style.opacity = scene === "room" ? 1 : 0;
                return;
            }
            if (district === "Writing") {
                // The screen of the TV that has come forward (see renderFeatures). It takes over
                // once the TV has arrived, and its picture comes in through static
                const leaving = i === stops.length - 2 && distance < 0;
                const on = leaving ? 1 : clamp((0.1 - near) / 0.03);
                style.transform = `translate(-50%, ${size.wide ? "-50%" : "-100%"})`;
                style.opacity = scene === "room" ? 0 : on;
                style.setProperty("--static", clamp(near * (leaving ? 9 : 14)));
                stop.classList.toggle("is-lost", leaving && near > 0.1);
                return;
            }

            // Job and project cards keep to the side opposite their landmark
            const side = landmark && i % 2 ? -1 : 1;
            const x = side * (size.wide ? Math.min(300, size.width * 0.2) : 0);
            const z = distance > 0 ? -distance * DEPTH : 0;
            style.transform = `translate3d(calc(-50% + ${x - side * Math.max(0, -distance) * 500}px), ${
                size.wide ? "-50%" : "-100%"
            }, ${z}px)`;
            // Only the current card shows: the next one appears once this one has gone
            style.opacity = clamp(1 - near * (distance > 0 ? 7 : 5));
        });
    }

    // Hide what is behind the camera or too far off, and fade in what is coming up
    function renderThings(eye) {
        things.forEach(({ node, z, far = 4000 }) => {
            const ahead = eye.z - z;
            const indoors = z <= size.hqZ - 10;
            const hidden =
                ahead < (indoors ? -1100 : -900) ||
                (!indoors && ahead > far) ||
                (indoors && eye.z > size.hqZ + 1500) ||
                (!indoors && eye.z < size.hqZ);
            node.style.display = hidden ? "none" : "";
            if (!hidden) node.style.setProperty("--fade", indoors ? 1 : clamp((far - ahead) / 900));
        });

        const open = ease(clamp((1250 - eye.z + size.hqZ) / 650));
        hq.doors.forEach((door, i) => {
            door.style.translate = `${(i ? 1 : -1) * open * 150}px 0`;
        });

        // Slide the drive out, lift the lid, then raise what is inside
        drives.forEach(({ tray, model, lid, at }) => {
            const near = Math.abs(position - at);
            const out = ease(clamp((0.34 - near) / 0.16));
            const up = ease(clamp((0.2 - near) / 0.14));
            tray.style.transform = `scaleZ(${Math.max(0.01, out)})`;
            lid.style.transform = `translate3d(0, ${-SLOT.bottom - SLOT.h}px, 6px) rotateX(${-90 + up * 76}deg) scaleY(${Math.max(0.01, out)})`;
            model.style.display = up > 0.02 ? "" : "none";
            model.style.transform = `translate3d(0, ${-SLOT.bottom - 4 - up * 10}px, ${SLOT.depth / 2}px) scale3d(${up}, ${up}, ${up})`;
        });
    }

    // For each post, its TV slides out of the wall, comes forward and fills the space of the card.
    // It goes back before the next one comes
    function renderFeatures() {
        const cardBottom = size.height - hud.offsetHeight - 30;
        const reach = 480; // how far from the camera a TV stops
        const zoom = CAMERA / reach;
        features.forEach(({ node, at }, i) => {
            const index = firstStop("Writing") + i;
            const stop = stops[index];
            const last = index === stops.length - 2;
            const near = last && position > index ? 0 : Math.abs(position - index);
            const out = ease(clamp((0.5 - near) / 0.4));
            const spread = ease(clamp((out - 0.25) / 0.75)); // clear the wall before moving sideways
            const middle = size.wide ? size.height / 2 - 52 : cardBottom - stop.offsetHeight / 2;
            const w = stop.offsetWidth / zoom;
            const h = stop.offsetHeight / zoom;
            const bottom = -380 + (middle - size.height * 0.52) / zoom + h / 2;
            const mix = (a, b, amount) => a + (b - a) * amount;
            node.style.transform = `translate3d(${mix(at[0], 0, spread)}px, ${mix(at[1], bottom, spread)}px, ${mix(at[2], 930 - reach, out)}px) scale3d(${mix(1, w / 306, spread)}, ${mix(1, h / 244, spread)}, 1)`;
        });
    }

    // The headset itself, in blocks. Its front faces +z, with the lenses at the back
    function buildHeadset() {
        stage.replaceChildren();
        const node = element(stage, "solid");
        const body = box(node, "headset-body", [0, 0, 0], [280, 140, 100]);
        panel(body, "headset-visor", 248, 96, [0, -22, 1]);
        panel(body, "headset-lenses", 280, 140, [0, 0, -100], "rotateY(180deg)");
        for (const x of [-138, 138]) {
            panel(node, "strap", 110, 22, [x, -118, -156], "rotateY(90deg)");
        }
        panel(node, "strap", 276, 22, [0, -118, -211]);
        panel(node, "strap", 30, 110, [0, -138, -101], "rotateX(90deg)");
        return node;
    }

    // Leaving: the TVs lose their signal, the picture goes dark, and the headset moves away from
    // the eyes, turns round and settles on the desk
    function renderHeadset(progress) {
        const on = progress > 0 && progress < 1;
        const part = (from, to) => ease(clamp((progress - from) / (to - from)));
        const mix = (a, b, amount) => a + (b - a) * amount;

        screens.forEach((screen, i) => {
            screen.classList.toggle("is-lost", progress > 0.03 + (i / screens.length) * 0.24);
        });
        goggles.style.display = on && progress < 0.5 ? "" : "none";
        goggles.style.transform = `scale(${3.2 - part(0.26, 0.44) * 2.2})`;
        goggles.style.setProperty("--off", part(0.38, 0.47));

        stage.style.display = progress >= 0.5 ? "" : "none";
        if (progress < 0.5) return;
        const { width, height, wide, desk } = size;
        const monitor = stops.at(-1).offsetHeight;
        const above = height - hud.offsetHeight - 32 - monitor; // free space over the monitor
        // Beside the monitor, or on top of it when there is no room on the desk
        const rest = wide
            ? { x: width / 2 - 185, y: desk + 14, scale: 0.75 }
            : { x: 60, y: above, scale: Math.min(0.4, Math.max(0.15, (above - 12) / 150)) };
        const away = part(0.5, 0.8);
        const settle = part(0.62, 0.97);
        const x = mix(0, rest.x, settle);
        const y = mix(70, rest.y - height * 0.52, settle) - Math.sin(settle * Math.PI) * 40;
        const z = mix(545, 0, away);
        const scale = mix(1, rest.scale, settle);
        headset.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${mix(0, -6, settle)}deg) rotateY(${mix(180, -24, settle)}deg) scale3d(${scale}, ${scale}, ${scale})`;
        const blur = on ? (1 - part(0.55, 0.8)) * 10 : 0;
        root.style.setProperty("--focus", blur ? `blur(${blur}px)` : "none");
    }

    function render(time) {
        frame = 0;
        if (!root.classList.contains("is-3d")) return;

        const last = stops.length - 1;
        const raw = clamp((scrollY - start()) / (step() * last)) * last;
        chooseTarget(raw);
        position ??= target;
        advance(time);

        const current = stops[Math.round(position)].dataset;
        const leaving = Math.max(0, position - (last - 1)); // from the last post to the desk
        const eye = cameraAt(position);
        const scene = leaving >= 0.5 ? "room" : eye.z < size.hqZ ? "inside" : "street";
        city.dataset.scene = scene;

        world.style.transform = `translateZ(${CAMERA}px) rotateX(${eye.pitch}deg) rotateY(${eye.yaw}deg) translate3d(${-eye.x}px, ${eye.h}px, ${-eye.z}px)`;
        // The sky is flat: slide it so the horizon and the sun stay where they belong
        city.style.setProperty("--sun", `${50 - eye.yaw * 1.6}%`);
        city.style.setProperty("--horizon", `${Math.tan(eye.pitch * TURN) * CAMERA}px`);
        if (scene === "street") {
            road.parentElement.style.transform = `translateZ(${eye.z - 1300}px) rotateX(90deg)`;
            road.style.transform = `translateY(${-(eye.z % 400)}px)`;
        }
        if (scene !== "room") renderThings(eye);
        if (scene === "inside") renderFeatures();
        renderCards(scene);
        renderHeadset(leaving);
        fade.style.opacity = clamp(curtain);
        toggleCode(scene === "room");

        yearLabel.textContent = current.label;
        districts.forEach(({ name, first, count }, i) => {
            buttons[i].style.setProperty("--done", clamp((raw - first + 1) / count));
            buttons[i].toggleAttribute("aria-current", name === current.district);
        });
        city.style.perspectiveOrigin = `${50 + look.x * 14}% ${52 + look.y * 8}%`;
        city.style.setProperty("--look", look.x);

        if (move || position !== target || curtain) requestRender();
    }

    const requestRender = () => {
        frame ||= requestAnimationFrame(render);
    };

    const goTo = i => scrollTo({ top: start() + i * step(), behavior: "instant" });

    // One button per district: shows where you are, and jumps there
    const buttons = districts.map(({ name, first }) => {
        const button = map.appendChild(document.createElement("button"));
        button.type = "button";
        button.textContent = name;
        button.addEventListener("click", () => goTo(first));
        return button;
    });

    function setup() {
        const nav =
            navbar && getComputedStyle(navbar).position === "sticky" ? navbar.offsetHeight : 0;
        root.style.setProperty("--nav", `${nav}px`);
        root.classList.add("is-3d");

        const width = innerWidth;
        const height = view.offsetHeight;
        const narrow = width < 768;
        size = {
            nav,
            width,
            height,
            narrow,
            wide: width >= 1100, // room for a card beside its landmark
        };

        // Fall back to the plain list if motion is unwanted or a card can't fit on screen
        const room = height - hud.offsetHeight - 40;
        if (reducedMotion.matches || stops.some(stop => stop.offsetHeight > room)) {
            root.classList.remove("is-3d");
            stops.forEach(stop => stop.removeAttribute("style"));
            toggleCode(false);
            return;
        }

        buildWorld();
        const screen = canvas.parentElement;
        canvas.width = screen.clientWidth;
        canvas.height = screen.clientHeight;
        drops = Array.from({ length: Math.ceil(canvas.width / 20) }, () =>
            Math.floor((Math.random() * canvas.height) / 20)
        );
        // The desk starts just under the monitor
        const monitor = stops.at(-1).offsetHeight;
        const base = size.wide ? height / 2 - 52 + monitor / 2 : height - hud.offsetHeight - 30;
        size.desk = base + (size.wide ? 34 : 8);
        root.style.setProperty("--desk", `${size.desk}px`);
        requestRender();
    }

    // Keyboard users: bring a focused card to the front
    stops.forEach((stop, i) =>
        stop.addEventListener("focusin", () => {
            if (root.classList.contains("is-3d") && stop.style.pointerEvents === "none") goTo(i);
        })
    );

    // The site has no server, so the form hands the message to the visitor's own email app
    form.addEventListener("submit", event => {
        event.preventDefault();
        const { name, message } = Object.fromEntries(new FormData(form));
        const subject = name ? `Hello from ${name}` : "Hello from bullrich.dev";
        location.href = `mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    });

    // Look around: follow the mouse, or the phone's tilt once the visitor allows it
    const lookAt = (x, y) => {
        look.x = Math.max(-1, Math.min(1, x));
        look.y = Math.max(-1, Math.min(1, y));
        requestRender();
    };
    addEventListener("pointermove", event => {
        if (event.pointerType !== "mouse") return;
        lookAt((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    });

    let restingPitch; // how the phone was held when tilting started
    const onTilt = ({ beta, gamma }) => {
        if (beta === null || gamma === null) return;
        restingPitch ??= beta;
        lookAt(gamma / 25, (beta - restingPitch) / 25);
    };
    if (matchMedia("(pointer: coarse)").matches && window.DeviceOrientationEvent) {
        tiltButton.hidden = false;
        tiltButton.addEventListener("click", async () => {
            // iOS asks for permission, and only in response to a tap
            const ask = DeviceOrientationEvent.requestPermission;
            const answer = ask
                ? await DeviceOrientationEvent.requestPermission().catch(() => "denied")
                : "granted";
            if (answer !== "granted") {
                tiltButton.textContent = "Tilt blocked";
                return;
            }
            addEventListener("deviceorientation", onTilt);
            tiltButton.hidden = true;
        });
    }

    addEventListener("scroll", requestRender, { passive: true });
    // Phones resize when the browser bar moves; only a new width needs a rebuild
    let lastWidth = innerWidth;
    addEventListener("resize", () => {
        if (innerWidth !== lastWidth) {
            lastWidth = innerWidth;
            setup();
        } else if (root.classList.contains("is-3d")) {
            size.height = view.offsetHeight;
            requestRender();
        }
    });
    reducedMotion.addEventListener("change", setup);
    setup();
})();
