// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
// Each district has its own scene: a street of landmarks, a shop, a newsstand, and "the matrix".
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const find = name => root.querySelector(`[data-${name}]`);
    const view = root.firstElementChild;
    const stops = [...root.querySelectorAll("[data-stop]")];
    const [city, world, road, fade] = ["city", "world", "road", "fade"].map(find);
    const [canvas, notice, map, yearLabel] = ["matrix", "notice", "map", "year-label"].map(find);
    const [tiltButton, form] = ["tilt", "contact"].map(find);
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
    const NEON = ["orange", "purple", "green"].map(name => `var(--color-brand-${name})`);
    const SCENES = { Work: "street", Projects: "shop", Writing: "newsstand", Contact: "matrix" };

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
    let gate;
    let stand;
    let frame = 0;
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
        const layers = size.narrow ? 6 : 10;
        stops.forEach((stop, i) => {
            const { landmark, company } = stop.dataset;
            if (!landmark) return;
            const side = i % 2 ? 1 : -1;
            // On narrow screens the offset keeps the whole sign on screen
            const x = size.wide
                ? size.street / 2 - 190
                : Math.min(60, (size.width / 2 - 130) / 0.73);
            const node = add("landmark", i, side * x, -260, -side * (size.wide ? 28 : 14));
            // The drawing is stacked in layers to give it real thickness
            for (let layer = layers; layer >= 0; layer--) {
                node.insertAdjacentHTML(
                    "beforeend",
                    `<svg class="${layer ? "edge" : ""}" style="transform: translateZ(${layer * -9}px)"><use href="#landmark-${landmark}" /></svg>`
                );
            }
            element(node, "neon-sign", company);
        });
        for (let at = 0.3; at < firstStop("Projects"); at += 1.7) {
            add("steam", at, (at % 2 > 1 ? 1 : -1) * size.street * 0.3);
        }
    }

    // The shop front stands at z = 0 of its scene, with the room behind it
    function buildShop() {
        const { width, height, ground, narrow } = size;
        const room = { w: narrow ? 560 : Math.min(1300, width), h: height * 1.15, d: 1900 };
        const shop = scenes.shop;
        const products = listItems("products");
        const shelves = (wall, columns, offset) => {
            for (let i = 0; i < columns * 3; i++) {
                const product = element(wall, "product", products[(i + offset) % products.length]);
                product.style.setProperty("--neon", NEON[(i + offset) % 3]);
            }
            wall.style.setProperty("--columns", columns);
        };
        panel(shop, "shop-floor", room.w, room.d, [0, 0, 0], "rotateX(90deg)");
        panel(shop, "shop-ceiling", room.w, room.d, [0, -room.h, 0], "rotateX(90deg)");
        shelves(panel(shop, "shop-wall", room.w, room.h, [0, 0, -room.d]), narrow ? 3 : 5, 0);
        for (const side of [-1, 1]) {
            const position = [(side * room.w) / 2, 0, -room.d / 2];
            const turn = `rotateY(${-side * 90}deg)`;
            shelves(panel(shop, "shop-wall shade", room.d, room.h, position, turn), 7, side + 8);
        }

        const front = panel(shop, "shop-front", width * 1.8, height * 1.35, [0, 0, 0]);
        front.style.setProperty("--door", `${narrow ? 130 : 210}px`);
        front.style.setProperty("--door-height", `${ground + height * 0.22}px`);
        const sign = element(shop, "neon-sign shop-sign", "The workshop");
        sign.style.transform = `translate3d(-50%, ${-ground - height * 0.38}px, 12px)`;
    }

    function buildNewsstand() {
        gate = element(scenes.newsstand, "gate");
        element(gate, "neon-sign", "Writing");

        stand = element(scenes.newsstand, "stand");
        const back = panel(stand, "stand-back", 520, 430, [0, 0, -120]);
        listItems("headlines").forEach(title => element(back, "paper", title));
        for (const side of [-1, 1]) {
            panel(stand, "stand-side", 240, 430, [side * 260, 0, 0], "rotateY(90deg)");
        }
        panel(stand, "stand-counter", 540, 130, [0, 0, 120]);
        panel(stand, "stand-top", 540, 110, [0, -130, 120], "rotateX(90deg)");
        for (const x of [-180, -60, 60, 180]) {
            panel(stand, "stand-pile", 90, 26, [x, -130, 100]);
            panel(stand, "stand-pile-top", 90, 60, [x, -156, 100], "rotateX(90deg)");
        }
        panel(stand, "stand-awning", 600, 300, [0, -385, 185], "rotateX(62deg)");
        panel(stand, "stand-valance", 600, 34, [0, -352, 185]);
        element(stand, "neon-sign stand-sign", "Newsstand");
    }

    // ---------- Falling code behind the contact form ----------

    const GLYPHS = "アイウエオカキクケコサシスセソ0123456789<>/{}";
    let drops = [];
    let rainTimer = 0;
    const pen = canvas.getContext("2d");

    function drawCode() {
        const box = root.getBoundingClientRect();
        if (document.hidden || box.bottom < 0 || box.top > innerHeight) return;
        pen.fillStyle = "rgb(4 12 9 / 0.14)";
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

    function renderCards(position) {
        const cardTop = size.height - hud.offsetHeight - 30;
        stops.forEach((stop, i) => {
            const distance = i - position; // above 0 is ahead, below 0 is behind the camera
            const { landmark, district } = stop.dataset;
            // Job cards keep to the side opposite their landmark, posts to the left of the stand
            const side = landmark ? (i % 2 ? -1 : 1) : -1;
            const aside = size.wide && (landmark || district === "Writing");
            const passed = Math.max(0, -distance);
            const x =
                side * ((aside ? Math.min(300, size.width * 0.2) : 0) + passed * size.width * 0.9);
            const z = distance > 0 ? -distance * DEPTH : passed * 300;
            const near = Math.abs(distance);

            stop.style.top = size.wide ? "" : `${cardTop}px`;
            stop.style.transform = `translate3d(calc(-50% + ${x}px), ${
                size.wide ? "-50%" : "-100%"
            }, ${z}px) rotateY(${-side * Math.min(1, near) * 18}deg)`;
            // Only the current card shows: the next one appears once this one has gone
            stop.style.opacity = clamp(1 - near * (distance > 0 ? 4 : 2.2));
            stop.style.pointerEvents = near < 0.4 ? "auto" : "none";
            stop.style.zIndex = near < 0.5 ? 1 : 0;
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
            // On narrow screens landmarks float like holograms, clear of the card below. The lift
            // puts the sign just under the top of the screen (0.73 is the scale at rest)
            const lift =
                !size.wide && node.classList.contains("landmark")
                    ? Math.max(0, size.ground - 560 + (size.height * 0.52 - 8) / 0.73)
                    : 0;
            node.style.transform = `translate3d(${x}px, ${-lift}px, ${z}px) rotateY(${turn}deg)`;
            node.style.setProperty("--fade", clamp((z + 3600) / 1200));
        });
    }

    function render() {
        frame = 0;
        if (!root.classList.contains("is-3d")) return;

        const last = stops.length - 1;
        const raw = clamp((scrollY - start()) / (step() * last)) * last;
        // Linger on each stop so its card can be read, then move quickly to the next one
        const whole = Math.floor(raw);
        const position = whole + ease(clamp((raw - whole - 0.2) / 0.6));
        const current = stops[Math.round(position)].dataset;
        const scene = SCENES[current.district];

        // Between two districts, "turn" runs from 0 to 1 and the scene changes at 0.5
        const index = districts.findIndex(
            ({ first }, i) => i > 0 && position > first - 1 && position < first
        );
        const turn = index > 0 ? position - districts[index].first + 1 : 0;
        const leaving = index === districts.length - 1; // the way out is a glitch, not a corner
        const arriving = turn > 0.5 ? (turn - 0.5) * 2 : 1; // progress into the new scene

        let yaw = 0;
        if (turn && !leaving) {
            const direction = index % 2 ? 1 : -1;
            yaw =
                turn < 0.5
                    ? direction * 90 * ease(turn * 2)
                    : -direction * 90 * (1 - ease(clamp(arriving * 1.5)));
        }
        // Turn around the camera, not around the middle of the scene
        world.style.transform = `translate3d(0, 0, ${CAMERA}px) rotateY(${yaw}deg) translate3d(0, ${size.ground}px, ${-CAMERA}px)`;
        city.style.setProperty("--sun", `${50 - yaw * 1.3}%`);
        fade.style.opacity = turn && !leaving ? clamp(1.3 - Math.abs(turn - 0.5) * 8) : 0;

        city.dataset.scene = scene;
        renderCards(position);
        if (scene === "street" || scene === "newsstand") renderTowers(position * TRAVEL);
        if (scene === "street") renderStreet(position);
        if (scene === "shop") {
            // Walk up to the shop front, through the door, then a little deeper per project
            const walk = ease(clamp((arriving - 0.35) / 0.65));
            const deeper = Math.max(0, position - firstStop("Projects")) * 90;
            scenes.shop.style.transform = `translateZ(${-500 + walk * 1300 + deeper}px)`;
        }
        if (scene === "newsstand") {
            const closer = Math.max(0, position - firstStop("Writing")) * 40;
            const x = size.wide ? size.street / 2 - 270 : 0;
            stand.style.transform = `translate3d(${x}px, 0, ${-480 - (1 - ease(arriving)) * 1000 + closer}px) rotateY(${size.wide ? -16 : 0}deg)`;
            const gateZ = -1200 + arriving * 1800;
            gate.style.display = gateZ > 420 ? "none" : "";
            gate.style.transform = `translateZ(${gateZ}px)`;
        }

        const disconnect = scene === "matrix" ? 1 : leaving ? clamp(turn * 2) : 0;
        canvas.style.opacity = disconnect;
        toggleCode(disconnect > 0);
        const glitching = leaving && turn > 0.08 && turn < 0.85;
        city.classList.toggle("is-glitching", glitching);
        notice.style.opacity = glitching ? 1 : 0;

        yearLabel.textContent = current.label;
        districts.forEach(({ name, first, count }, i) => {
            buttons[i].style.setProperty("--done", clamp((raw - first + 1) / count));
            buttons[i].toggleAttribute("aria-current", name === current.district);
        });
        city.style.perspectiveOrigin = `${50 + look.x * 14}% ${52 + look.y * 8}%`;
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
        buildNewsstand();
        canvas.width = width;
        canvas.height = height;
        drops = Array.from({ length: Math.ceil(width / 20) }, () =>
            Math.floor((Math.random() * height) / 20)
        );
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
