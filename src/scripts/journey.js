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
    const [goggles, shell, hands, leak, lids] = ["goggles", "shell", "hands", "leak", "lids"].map(
        find
    );
    const hud = map.parentElement;
    const navbar = document.getElementById("navbar");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const CAMERA = 700; // the CSS perspective of .city: how far the camera is from z = 0
    const EYE = 280; // eye height
    const DEPTH = 1400; // how far away a card starts
    const STREET = 1000; // width of the street
    const BLOCK = 1300; // from one company building to the next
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

    // A drawing stacked in layers, which gives it real thickness
    const carve = (parent, landmark) => {
        for (let layer = size.narrow ? 6 : 10; layer >= 0; layer--) {
            parent.insertAdjacentHTML(
                "beforeend",
                `<svg class="${layer ? "edge" : ""}" style="transform: translateZ(${layer * -9}px)"><use href="#landmark-${landmark}" /></svg>`
            );
        }
    };

    // The blue square monster, in blocks. Its front is at z = 0
    const monster = (parent, position, scale) => {
        const node = element(parent, "monster");
        node.style.transform = `translate3d(${position.map(value => `${value}px`).join()}) scale3d(${scale}, ${scale}, ${scale})`;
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
            const { node } = place("building", (side * STREET) / 2, jobZ(i), -side * 90);
            node.style.setProperty("--neon", NEON[i % 3]);
            box(node, "office", [0, 0, 0], [620, 740, 420]);
            panel(node, "entrance", 560, 190, [0, 0, 3]);
            box(node, "canopy", [0, -190, 70], [600, 18, 68]);
            const landmark = element(node, "landmark");
            landmark.style.transform = "translateZ(98px)";
            carve(landmark, stop.dataset.landmark);
            const sign = element(node, "neon-sign company-sign", stop.dataset.company);
            sign.style.transform = "translate3d(-50%, -690px, 30px)";
        });

        // Ordinary towers fill the gaps on both sides
        const gap = size.narrow ? 640 : 470;
        let n = 0;
        for (const side of [-1, 1]) {
            for (let z = 300; z > end + 500; z -= gap) {
                // Towers reach 360 back from z; leave room for the company buildings
                const taken = jobs.some(
                    (_, i) => sideOf(i) === side && z - 360 < jobZ(i) + 330 && z > jobZ(i) - 330
                );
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

    const rackZ = (hqZ, k) => hqZ - 750 - k * AISLE;

    function buildServers(hqZ, projects, end) {
        const names = listItems("products");
        const bays = Math.ceil((hqZ - end) / AISLE);
        const height = 620;
        for (let k = 0; k < bays; k++) {
            const near = hqZ - 10 - k * AISLE;
            const length = Math.min(AISLE, near - end);
            const { node } = place("bay", 0, near);
            panel(node, "bay-floor", HALL * 2, length, [0, -2, 0], "rotateX(90deg)");
            panel(node, "bay-ceiling", HALL * 2, length, [0, -height, 0], "rotateX(90deg)");
            for (const side of [-1, 1]) {
                const at = [side * HALL, 0, -length / 2];
                const wall = panel(node, "racks", length, height, at, `rotateY(${-side * 90}deg)`);
                for (let i = 0; i < 24; i++) {
                    const name = names[(i * 5 + k * 7 + (side > 0 ? 3 : 0)) % names.length];
                    const unit = element(wall, "unit", i % 3 ? "" : name);
                    unit.style.setProperty("--neon", NEON[(i + k) % 3]);
                }
            }
        }

        drives = projects.map((stop, k) => {
            const side = sideOf(stops.indexOf(stop));
            const { node } = place("drive", side * (HALL - 2), rackZ(hqZ, k), -side * 90);
            // The tray grows out of the rack, open at the top, with a lid hinged at the back
            const tray = element(node, "solid tray");
            panel(tray, "tray-floor", 300, 250, [0, -112, 250], "rotateX(90deg)");
            panel(tray, "tray-wall", 300, 70, [0, -110, 4]);
            for (const x of [-150, 150]) {
                panel(tray, "tray-side", 250, 70, [x, -110, 125], "rotateY(90deg)");
            }
            const front = panel(tray, "tray-front", 300, 70, [0, -110, 250]);
            front.textContent = stop.querySelector("h2").textContent.trim();
            const model = element(node, "solid model");
            (models[stop.dataset.landmark] ?? models.crate)(model);
            const lid = panel(node, "tray-lid", 300, 250, [0, -182, 6]);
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
        const columns = size.narrow ? [-1, 0, 1] : [-2, -1, 0, 1, 2];
        columns.forEach((column, i) => {
            for (let row = 0; row < 3; row++) {
                const wobble = ((i * 37 + row * 53) % 40) - 20;
                const at = [column * 330 + wobble / 2, -20 - row * 262, wobble];
                const tv = box(node, "tv", at, [306, 244, 120]);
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
        const hallEnd = rackZ(hqZ, projects.length - 1) - 550;
        const room = 1000;
        const tvZ = hallEnd - room;

        things.forEach(({ node }) => node.remove());
        things = [];
        buildStreet(jobs, hqZ);
        hq = buildHq(hqZ);
        buildServers(hqZ, projects, hallEnd);
        buildTvs(tvZ, room);
        Object.assign(size, { hqZ, hallEnd });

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
                return aim(
                    eye,
                    { x: (side * STREET) / 2, h: size.wide ? 440 : 510, z: jobZ(i) },
                    right,
                    up
                );
            }
            if (district === "Projects") {
                const z = rackZ(hqZ, i - jobs.length);
                const eye = {
                    x: -side * (size.wide ? 210 : 290),
                    h: 430,
                    z: z + (size.wide ? 270 : 330),
                };
                return aim(eye, { x: side * (HALL - 125), h: 175, z }, right, up);
            }
            // Drift a little from one channel to the next
            const drift = [-50, 50, 0][i % 3];
            return { x: drift, h: 380, z: tvZ + 930 - Math.abs(drift), yaw: drift / 25, pitch: 0 };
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
        if (district === "Contact") return 6000;
        if (district === "Writing") return enters ? 2800 : 900;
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
        const papers = firstStop("Writing");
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
                // The big TV: channels change in place, through a burst of static
                const arriving = i === papers && distance > 0;
                const leaving = i === stops.length - 2 && distance < 0;
                const on = arriving ? clamp(1 - distance * 6) : near < 0.5 || leaving ? 1 : 0;
                style.transform = `translate(-50%, ${size.wide ? "-50%" : "-100%"})`;
                style.opacity = scene === "room" ? 0 : on;
                style.setProperty("--static", arriving ? 0 : clamp(near * (leaving ? 9 : 3)));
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
        things.forEach(({ node, z }) => {
            const ahead = eye.z - z;
            const indoors = z <= size.hqZ - 10;
            const hidden =
                ahead < (indoors ? -1100 : -900) ||
                (!indoors && ahead > 4000) ||
                (indoors && eye.z > size.hqZ + 1500) ||
                (!indoors && eye.z < size.hqZ);
            node.style.display = hidden ? "none" : "";
            if (!hidden)
                node.style.setProperty("--fade", indoors ? 1 : clamp((4000 - ahead) / 900));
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
            lid.style.transform = `translate3d(0, -182px, ${6 * out}px) rotateX(${-90 + up * 105}deg) scaleY(${Math.max(0.01, out)})`;
            model.style.display = up > 0.02 ? "" : "none";
            model.style.transform = `translate3d(0, ${-114 - up * 14}px, ${125}px) scale3d(${up}, ${up}, ${up})`;
        });
    }

    // Taking the headset off. The signal goes, the goggles close in, hands come up and grip the
    // headset, it comes away from the face and lets the room in, and the eyes adjust.
    function renderHeadset(progress) {
        const on = progress > 0 && progress < 1;
        const part = (from, to) => ease(clamp((progress - from) / (to - from)));
        const lift = part(0.6, 0.8);
        const tug = Math.sin(clamp((progress - 0.5) / 0.1) * Math.PI);

        screens.forEach((screen, i) => {
            screen.classList.toggle("is-lost", progress > 0.02 + (i / screens.length) * 0.16);
        });

        goggles.style.display = on && progress < 0.48 ? "" : "none";
        goggles.style.transform = `scale(${3.2 - part(0.12, 0.32) * 2.2})`;
        goggles.style.setProperty("--off", part(0.38, 0.46));
        goggles.firstElementChild.style.opacity = part(0.2, 0.28) * (1 - part(0.4, 0.46));

        // Everything held in the hands moves together
        const held = `translateY(${tug * 3 - lift * 135}%) rotate(${tug * 1.2 - lift * 7}deg)`;
        shell.style.display = on && progress >= 0.46 ? "" : "none";
        shell.style.transform = held;
        hands.style.display = on && progress > 0.32 ? "" : "none";
        hands.style.transform = `${held} translateY(${(1 - part(0.34, 0.5)) * 90}%)`;
        leak.style.opacity = on ? part(0.44, 0.6) * (1 - part(0.74, 0.86)) : 0;

        // One slow blink while the focus comes back
        const blink = Math.sin(clamp((progress - 0.78) / 0.12) * Math.PI);
        lids.style.setProperty("--shut", on ? blink : 0);
        const blur = on && progress >= 0.5 ? (1 - part(0.8, 0.97)) * 16 : 0;
        root.style.setProperty(
            "--focus",
            blur ? `blur(${blur}px) brightness(${1 + blur / 22})` : "none"
        );
        // The headset lands on the desk at the end
        root.style.setProperty("--landed", on ? part(0.86, 1) : 1);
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
        root.style.setProperty("--desk", `${base + (size.wide ? 34 : 8)}px`);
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
