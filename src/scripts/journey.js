// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
// Each district has its own scene: a street of landmarks, a workshop, a café table with the
// papers, and the desk you find when you take the headset off.
// Scrolling picks the stop; the move to it then plays on its own, so it never rests halfway.
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const find = name => root.querySelector(`[data-${name}]`);
    const view = root.firstElementChild;
    const stops = [...root.querySelectorAll("[data-stop]")];
    const [city, world, road, fade] = ["city", "world", "road", "fade"].map(find);
    const [canvas, table, map, yearLabel] = ["matrix", "table", "map", "year-label"].map(find);
    const [tiltButton, form] = ["tilt", "contact"].map(find);
    const [goggles, shell] = ["goggles", "shell"].map(find);
    const scenes = Object.fromEntries(
        [...root.querySelectorAll("[data-scene]")].map(node => [node.dataset.scene, node])
    );
    const hud = map.parentElement;
    const navbar = document.getElementById("navbar");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const CAMERA = 700; // the CSS perspective of .city: how far the camera is from z = 0
    const DEPTH = 1400; // how far away a card starts
    const SPACING = 520; // distance between two towers on the same side
    const TRAVEL = SPACING * 2; // how far the street moves from one stop to the next
    const BAY = 900; // length of one section of the workshop, and the walk between two exhibits
    const NEON = ["orange", "purple", "green"].map(name => `var(--color-brand-${name})`);
    const SCENES = { Work: "street", Projects: "shop", Writing: "table", Contact: "room" };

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
    let towers = [];
    let props = []; // landmarks and steam: fixed places along the first street
    let bays = [];
    let displays = []; // everything belonging to one exhibit, with its place in the hall
    let frame = 0;
    let position = null; // where the camera is, in stops
    let target = 0; // the stop it is heading for
    let move = null; // the step being played: { from, to, progress }
    let curtain = 0; // hides the cut when jumping several stops
    let lastFrame = 0;
    let turnedAt = { raw: 0, direction: 1 }; // scroll position and direction, for picking a stop
    const look = { x: 0, y: 0 }; // where the visitor is looking, -1 to 1

    // ---------- Building the scenes ----------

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

    // A drawing stacked in layers, which gives it real thickness
    const carve = (parent, landmark) => {
        for (let layer = size.narrow ? 6 : 10; layer >= 0; layer--) {
            parent.insertAdjacentHTML(
                "beforeend",
                `<svg class="${layer ? "edge" : ""}" style="transform: translateZ(${layer * -9}px)"><use href="#landmark-${landmark}" /></svg>`
            );
        }
    };

    // How far landmarks and exhibits stand from the middle. On narrow screens this keeps the
    // whole sign on screen
    const statueOffset = () =>
        size.wide ? size.street / 2 - 190 : Math.min(60, (size.width / 2 - 130) / 0.73);

    // On narrow screens they float like holograms, clear of the card below. The lift puts the
    // top just under the edge of the screen (0.73 is the scale at rest)
    const statueLift = () =>
        size.wide ? 0 : Math.max(0, size.ground - 560 + (size.height * 0.52 - 8) / 0.73);

    // Two rows of towers. Each has a front, a wall along the street and a roof; some have a
    // second, narrower block on top.
    function buildTowers() {
        const signs = [
            ...new Set(
                [...root.querySelectorAll(".stop-tech li")].flatMap(li =>
                    li.textContent.split(",").map(text => text.trim())
                )
            ),
        ].filter(text => text.length <= 12);
        const perSide = size.narrow ? 6 : 10;

        towers = Array.from({ length: perSide * 2 }, (_, i) => {
            const side = i % 2 ? 1 : -1;
            const height = 260 + ((i * 173) % 420);
            const width = 180 + ((i * 67) % 120);
            const node = element(scenes.towers, "tower");
            node.style.setProperty("--neon", NEON[i % 3]);

            const block = (inset, bottom, w, h, depth) => {
                const x = side * inset;
                panel(node, "windows", w, h, [x + (side * w) / 2, bottom, -inset]);
                const wall = [x, bottom, -inset - depth / 2];
                panel(node, "windows shade", depth, h, wall, `rotateY(${-side * 90}deg)`);
                const roof = [x + (side * w) / 2, bottom - h, -inset];
                panel(node, "roof", w, depth, roof, "rotateX(90deg)");
            };
            block(0, 0, width, height, 360);
            if (i % 4 < 2) block(35, -height, width - 60, 150, 240);

            const sign = element(node, "sign", signs[i % signs.length]);
            sign.style.transform = `translate3d(${side < 0 ? 4 : -54}px, ${-height * 0.85}px, 6px)`;
            return { node, side, slot: Math.floor(i / 2), perSide };
        });
    }

    function buildStreet() {
        props = [];
        const add = (className, at, x, z = 0, turn = 0) => {
            const node = element(scenes.street, className);
            props.push({ node, at, x, z, turn });
            return node;
        };
        stops.forEach((stop, i) => {
            const { landmark, company } = stop.dataset;
            if (!company) return;
            const side = i % 2 ? 1 : -1;
            // On narrow screens the offset keeps the whole sign on screen
            const x = statueOffset();
            const node = add("landmark", i, side * x, -260, -side * (size.wide ? 28 : 14));
            carve(node, landmark);
            element(node, "neon-sign", company);
        });
        for (let at = 0.3; at < firstStop("Projects"); at += 1.7) {
            add("steam", at, (at % 2 > 1 ? 1 : -1) * size.street * 0.3);
        }
    }

    // The shop front stands at z = 0 of its scene, with a hall of workshop bays behind it
    function buildShop() {
        const { width, height, ground, narrow, wide } = size;
        const shop = scenes.shop;
        const hall = { w: narrow ? 560 : Math.min(1300, width), h: height * 1.15 };
        const products = listItems("products");
        const posters = stops.filter(stop => stop.dataset.company);
        const exhibits = stops.filter(stop => stop.dataset.district === "Projects");
        const count = exhibits.length + 2;

        const decorate = (wall, kind, seed) => {
            if (kind === "shelves") {
                for (let i = 0; i < 15; i++) {
                    const name = products[(seed * 7 + i) % products.length];
                    element(wall, "product", name).style.setProperty(
                        "--neon",
                        NEON[(i + seed) % 3]
                    );
                }
            } else if (kind === "tools") {
                element(wall, "pegboard").innerHTML =
                    '<svg><use href="#prop-tools" /></svg><svg><use href="#prop-tools" /></svg>';
                element(wall, "bench");
            } else {
                for (let i = 0; i < 3; i++) {
                    const { landmark } = posters[(seed * 3 + i) % posters.length].dataset;
                    element(wall, "poster").innerHTML =
                        `<svg><use href="#landmark-${landmark}" /></svg>`;
                }
            }
        };

        const kinds = ["shelves", "tools", "posters"];
        bays = Array.from({ length: count }, (_, k) => {
            const node = element(shop, "bay");
            node.style.transform = `translateZ(${-k * BAY}px)`;
            panel(node, "bay-floor", hall.w, BAY, [0, 0, 0], "rotateX(90deg)");
            panel(node, "bay-ceiling", hall.w, BAY, [0, -hall.h, 0], "rotateX(90deg)");
            for (const side of [-1, 1]) {
                const kind = kinds[(k + (side > 0 ? 1 : 0)) % 3];
                const at = [(side * hall.w) / 2, 0, -BAY / 2];
                const wall = panel(
                    node,
                    `wall ${kind}`,
                    BAY,
                    hall.h,
                    at,
                    `rotateY(${-side * 90}deg)`
                );
                decorate(wall, kind, k * 2 + (side > 0 ? 1 : 0));
            }
            panel(node, "beam", hall.w, 46, [0, -hall.h + 46, 0]);
            return node;
        });
        const end = panel(shop, "wall end", hall.w, hall.h, [0, 0, -count * BAY]);
        element(end, "neon-sign", "Always building");

        displays = exhibits.map((stop, i) => {
            const index = stops.indexOf(stop);
            const side = index % 2 ? 1 : -1;
            const x = side * Math.min(statueOffset(), hall.w / 2 - 200);
            const z = -1060 - i * BAY;
            const group = element(shop, "bay");
            panel(group, "spotlight", 420, hall.h, [x, 0, z - 60]);
            panel(group, "pool", 460, 300, [x, -2, z + 150], "rotateX(90deg)");
            panel(group, "lamp", 150, 60, [x, -hall.h + 110, z - 50]);

            const lift = statueLift();
            const node = element(group, "landmark exhibit");
            node.style.transform = `translate3d(${x}px, ${-lift}px, ${z}px) rotateY(${-side * 20}deg)`;
            panel(node, "plinth", 280, 90, [170, 560, 70]);
            for (const edge of [-1, 1]) {
                panel(
                    node,
                    "plinth shade",
                    220,
                    90,
                    [170 + edge * 140, 560, -40],
                    "rotateY(90deg)"
                );
            }
            panel(node, "plinth-top", 280, 220, [170, 470, 70], "rotateX(90deg)");
            carve(element(node, "turntable"), stop.dataset.landmark);
            return { group, z };
        });

        const front = panel(shop, "shop-front", width * 1.8, height * 1.35, [0, 0, 0]);
        front.style.setProperty("--door", `${narrow ? 130 : 210}px`);
        front.style.setProperty("--door-height", `${ground + height * 0.22}px`);
        const sign = element(shop, "neon-sign shop-sign", "The workshop");
        sign.style.transform = `translate3d(-50%, ${-ground - height * 0.38}px, 12px)`;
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
        const index = districts.findIndex(({ first }) => first === arrival);
        if (index < 1) return 1000;
        return index === districts.length - 1 ? 3400 : 2000;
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
            position = move.from + (move.to - move.from) * ease(move.progress);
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
                // Each paper spins in, then stays on the pile under the next one
                const landed = ease(clamp(1.6 - distance * 1.6));
                const rest = [-3, 4, -2, 5][(i - papers) % 4];
                const shift = Math.min(1, Math.max(0, -distance)) * ((i - papers) % 2 ? 1 : -1);
                style.top = `${cardTop / 2}px`;
                style.transform = `translate3d(calc(-50% + ${shift * size.width * 0.06}px), calc(-50% - ${
                    Math.abs(shift) * 26
                }px), ${i - papers}px) rotate(${rest - (1 - landed) * 720}deg) scale(${0.04 + landed * 0.96})`;
                style.opacity = scene === "table" ? clamp(landed * 5) : 0;
                return;
            }

            // Job and project cards keep to the side opposite their landmark
            const side = landmark && i % 2 ? -1 : 1;
            const passed = Math.max(0, -distance);
            const aside = size.wide ? Math.min(300, size.width * 0.2) : 0;
            const x = side * (aside + passed * size.width * 0.9);
            const z = distance > 0 ? -distance * DEPTH : passed * 300;
            style.transform = `translate3d(calc(-50% + ${x}px), ${
                size.wide ? "-50%" : "-100%"
            }, ${z}px) rotateY(${-side * Math.min(1, near) * 18}deg)`;
            // Only the current card shows: the next one appears once this one has gone
            style.opacity = clamp(1 - near * (distance > 0 ? 6 : 2.2));
        });
    }

    function renderTowers(travel) {
        towers.forEach(({ node, side, slot, perSide }) => {
            // Towers loop: one that passes the camera returns at the far end of the street
            const length = perSide * SPACING;
            const z =
                ((slot * SPACING + (side > 0 ? SPACING / 2 : 0) + travel) % length) - length + 500;
            node.style.transform = `translate3d(${(side * size.street) / 2}px, 0, ${z}px)`;
            // Fade the faces, not the tower: opacity on the parent would flatten its 3D
            node.style.setProperty("--fade", clamp((z + length - 500) / 900));
        });
        road.style.transform = `translateY(${travel % 400}px)`;
    }

    function renderStreet(position) {
        props.forEach(({ node, at, x, z: offset, turn }) => {
            const z = (position - at) * TRAVEL + offset;
            const hidden = z > 420 || z < -3600;
            node.style.display = hidden ? "none" : "";
            if (hidden) return;
            const lift = node.classList.contains("landmark") ? statueLift() : 0;
            node.style.transform = `translate3d(${x}px, ${-lift}px, ${z}px) rotateY(${turn}deg)`;
            node.style.setProperty("--fade", clamp((z + 3600) / 1200));
        });
    }

    // Taking the headset off: goggles close in, the picture dies, then the shell lifts away
    function renderHeadset(progress) {
        const closing = ease(clamp(progress / 0.3));
        const off = clamp((progress - 0.34) / 0.12);
        const lifting = clamp((progress - 0.52) / 0.42);
        const visible = progress > 0 && progress < 1;
        goggles.style.display = visible && progress < 0.5 ? "" : "none";
        goggles.style.transform = `scale(${3.2 - closing * 2.2})`;
        goggles.style.setProperty("--off", off);
        goggles.firstElementChild.style.opacity = closing * (1 - off);
        shell.style.display = visible && progress >= 0.5 ? "" : "none";
        shell.style.transform = `translateY(${-125 * lifting * lifting}%) rotate(${lifting * -5}deg)`;
        city.classList.toggle("is-glitching", visible && progress > 0.06 && progress < 0.46);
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
        const scene = SCENES[current.district];

        // Between two districts, "turn" runs from 0 to 1 and the scene changes at 0.5
        const index = districts.findIndex(
            ({ first }, i) => i > 0 && position > first - 1 && position < first
        );
        const turn = index > 0 ? position - districts[index].first + 1 : 0;
        const arriving = turn > 0.5 ? (turn - 0.5) * 2 : 1; // progress into the new scene
        const into = turn ? SCENES[districts[index].name] : "";

        let yaw = 0;
        let pitch = 0;
        if (into === "shop") {
            // Around the corner
            yaw = turn < 0.5 ? 90 * ease(turn * 2) : -90 * (1 - ease(clamp(arriving * 1.5)));
        } else if (into === "table" && turn < 0.5) {
            // Look down
            pitch = -80 * ease(turn * 2);
        }
        // Turn around the camera, not around the middle of the scene
        world.style.transform = `translate3d(0, 0, ${CAMERA}px) rotateX(${pitch}deg) rotateY(${yaw}deg) translate3d(0, ${size.ground}px, ${-CAMERA}px)`;
        city.style.setProperty("--sun", `${50 - yaw * 1.3}%`);
        const corner = into === "shop" || into === "table" ? 1.3 - Math.abs(turn - 0.5) * 8 : 0;
        fade.style.opacity = clamp(Math.max(corner, curtain));

        city.dataset.scene = scene;
        renderCards(scene);
        if (scene === "street") {
            renderTowers(position * TRAVEL);
            renderStreet(position);
        }
        if (scene === "shop") {
            // Walk up to the shop front, through the door, then on to each exhibit
            const walk = ease(clamp((arriving - 0.35) / 0.65));
            const deeper = Math.max(0, position - firstStop("Projects")) * BAY;
            const z = -500 + walk * 1300 + deeper;
            scenes.shop.style.transform = `translateZ(${z}px)`;
            // Drop what has been passed, before it fills the view
            displays.forEach(display => {
                display.group.style.display = z + display.z > 330 ? "none" : "";
            });
            bays.forEach((bay, k) => {
                bay.style.display = z - (k + 1) * BAY > 600 ? "none" : "";
            });
        }
        if (scene === "table") {
            table.style.transform = `scale(${into === "table" ? 1.35 - ease(arriving) * 0.35 : 1})`;
        }
        renderHeadset(into === "room" ? turn : 0);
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
            street: narrow ? 460 : Math.min(1100, width * 0.7),
            ground: height * 0.42,
        };
        root.style.setProperty("--street", `${size.street}px`);
        Object.values(scenes).forEach(node => node.replaceChildren());

        // Fall back to the plain list if motion is unwanted or a card can't fit on screen
        const room = height - hud.offsetHeight - 40;
        if (reducedMotion.matches || stops.some(stop => stop.offsetHeight > room)) {
            root.classList.remove("is-3d");
            stops.forEach(stop => stop.removeAttribute("style"));
            toggleCode(false);
            return;
        }

        buildTowers();
        buildStreet();
        buildShop();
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
            size.ground = size.height * 0.42;
            requestRender();
        }
    });
    reducedMotion.addEventListener("change", setup);
    setup();
})();
