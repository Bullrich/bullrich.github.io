// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const stops = [...root.querySelectorAll("[data-stop]")];
    const world = root.querySelector("[data-world]");
    const road = root.querySelector("[data-road]");
    const yearLabel = root.querySelector("[data-year-label]");
    const map = root.querySelector("[data-map]");
    const tiltButton = root.querySelector("[data-tilt]");
    const city = root.querySelector("[data-city]");
    const hud = map.parentElement;
    const navbar = document.getElementById("navbar");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const DEPTH = 1400; // distance in px between two stops
    const SPACING = 520; // distance between two towers on the same side
    const NEON = ["orange", "purple", "green"].map(name => `var(--color-brand-${name})`);
    // Neon signs advertise the technologies from the job and project cards
    const signs = [
        ...new Set(
            [...root.querySelectorAll(".stop-tech li")].flatMap(li =>
                li.textContent.split(",").map(text => text.trim())
            )
        ),
    ].filter(text => text.length <= 12);
    const TRAVEL = SPACING * 2; // how far the street moves from one stop to the next
    // Districts in order, with the stop each one starts at
    const districts = [];
    stops.forEach((stop, i) => {
        const name = stop.dataset.district;
        if (districts.at(-1)?.name !== name) districts.push({ name, first: i, count: 0 });
        districts.at(-1).count++;
    });
    let towers = [];
    let props = []; // landmarks, gates and steam: fixed places along the street
    const look = { x: 0, y: 0 }; // where the visitor is looking, -1 to 1
    let frame = 0;

    const element = (tag, parent, style = "") => {
        const node = parent.appendChild(document.createElement(tag));
        node.style.cssText = style;
        return node;
    };

    // Two rows of towers, each with a front face, a face along the street and a sign
    function build(narrow, street) {
        towers.forEach(tower => tower.node.remove());
        const perSide = narrow ? 6 : 10;
        towers = Array.from({ length: perSide * 2 }, (_, i) => {
            const side = i % 2 ? 1 : -1;
            const height = 260 + ((i * 173) % 420);
            const width = 180 + ((i * 67) % 120);
            const node = element("div", world, `--neon: ${NEON[i % 3]}; --h: ${height}px`);
            node.className = "tower";
            const front = element("i", node, `--w: ${width}px`);
            front.style.transform = `translate3d(${(side * width) / 2}px, 0, 0)`;
            const wall = element("i", node, `--w: ${SPACING * 0.7}px`);
            wall.style.transform = `translateZ(${-SPACING * 0.35}px) rotateY(${-side * 90}deg)`;
            const sign = element("b", node);
            sign.textContent = signs[i % signs.length];
            sign.style.transform = `translate3d(${side < 0 ? 0 : -50}px, ${-height * 0.85}px, 4px)`;
            return { node, side, slot: Math.floor(i / 2), perSide, x: (side * street) / 2 };
        });
    }

    // Things that sit at one point of the journey; "at" is measured in stops
    function buildProps(street) {
        props.forEach(prop => prop.node.remove());
        props = [];
        const add = (className, at, x, z = 0) => {
            const node = element("div", world);
            node.className = className;
            props.push({ node, at, x, z });
            return node;
        };
        stops.forEach((stop, i) => {
            const { landmark, company } = stop.dataset;
            if (!landmark) return;
            const side = i % 2 ? 1 : -1;
            // The narrow-screen offset keeps the whole sign on screen
            const x =
                innerWidth >= 1100 ? street / 2 - 175 : Math.min(60, (innerWidth / 2 - 130) / 0.73);
            const node = add("landmark", i, side * x, -260);
            element("b", node).textContent = company;
            node.insertAdjacentHTML("beforeend", `<svg><use href="#landmark-${landmark}" /></svg>`);
        });
        districts.slice(1).forEach(({ name, first }) => {
            element("b", add("gate", first - 0.5, 0)).textContent = name;
        });
        for (let at = 0.3; at < stops.length; at += 1.7) {
            add("steam", at, (at % 2 > 1 ? 1 : -1) * street * 0.3);
        }
    }

    // One button per district: shows where you are, and jumps there
    const buttons = districts.map(({ name, first }) => {
        const button = element("button", map);
        button.type = "button";
        button.textContent = name;
        button.addEventListener("click", () =>
            scrollTo({ top: start() + first * step(), behavior: "instant" })
        );
        return button;
    });

    const clamp = value => Math.min(1, Math.max(0, value));
    // Distance scrolled inside the section for each stop, and where the section starts
    const step = () =>
        (root.offsetHeight - root.firstElementChild.offsetHeight) / (stops.length - 1);
    const start = () =>
        root.getBoundingClientRect().top +
        scrollY -
        (parseFloat(root.style.getPropertyValue("--nav")) || 0);

    function render() {
        frame = 0;
        if (!root.classList.contains("is-3d")) return;

        const raw = clamp((scrollY - start()) / (step() * (stops.length - 1))) * (stops.length - 1);
        // Linger on each stop so its card can be read, then move quickly to the next one
        const whole = Math.floor(raw);
        const part = clamp((raw - whole - 0.2) / 0.6);
        const position = whole + part * part * (3 - 2 * part);
        const narrow = innerWidth < 768;

        // Wide screens fit a job card beside its landmark; others put the card under it
        const wide = innerWidth >= 1100;
        const cardTop = root.firstElementChild.offsetHeight - hud.offsetHeight - 30;

        stops.forEach((stop, i) => {
            const distance = i - position; // above 0 is ahead, below 0 is behind the camera
            const job = Boolean(stop.dataset.landmark);
            // Landmarks stand on this side, so job cards keep to the other one
            const side = (i % 2 ? 1 : -1) * (job ? -1 : 1);
            const passed = Math.max(0, -distance);
            const aside = job && wide ? Math.min(300, innerWidth * 0.2) : 0;
            const x =
                side *
                (aside + passed * innerWidth * 0.9 + Math.max(0, distance) * (narrow ? 60 : 320));
            const z = distance > 0 ? -distance * DEPTH : passed * 300;
            const opacity = distance < 0 ? clamp(1 + distance * 1.8) : clamp(1 - distance * 0.75);

            stop.style.top = wide ? "" : `${cardTop}px`;
            stop.style.transform = `translate3d(calc(-50% + ${x}px), ${
                wide ? "-50%" : "-100%"
            }, ${z}px) rotateY(${-side * Math.min(1, Math.abs(distance)) * 18}deg)`;
            stop.style.opacity = opacity;
            stop.style.zIndex = stops.length - Math.round(Math.abs(distance));
            stop.style.pointerEvents = Math.abs(distance) < 0.5 ? "auto" : "none";
        });

        // Towers loop: one that passes the camera returns at the far end of the street
        const travel = position * TRAVEL;
        const ground = root.firstElementChild.offsetHeight * 0.42;
        towers.forEach(({ node, side, slot, perSide, x }) => {
            const length = perSide * SPACING;
            const z =
                ((slot * SPACING + (side > 0 ? SPACING / 2 : 0) + travel) % length) - length + 500;
            node.style.transform = `translate3d(${x}px, ${ground}px, ${z}px)`;
            // Fade the faces, not the tower: opacity on the parent would flatten its 3D
            const fade = clamp((z + length - 500) / 900);
            for (const face of node.children) face.style.opacity = fade;
        });
        world.firstElementChild.style.transform = `translate3d(0, ${ground}px, -1600px) rotateX(90deg)`;
        road.style.transform = `translateY(${travel % 400}px)`;

        props.forEach(({ node, at, x, z: offset }) => {
            const z = (position - at) * TRAVEL + offset;
            node.style.display = z > 420 || z < -4500 ? "none" : "";
            // Under 1100px landmarks float like holograms, clear of the card below
            // The lift puts the sign just under the top of the screen (0.73 is the scale at rest)
            const height = root.firstElementChild.offsetHeight;
            const lift =
                !wide && node.classList.contains("landmark")
                    ? Math.max(0, ground - 560 + (height * 0.52 - 8) / 0.73)
                    : 0;
            node.style.transform = `translate3d(${x}px, ${ground - lift}px, ${z}px)`;
            node.style.opacity = clamp((z + 4500) / 1500);
        });

        const current = stops[Math.round(position)].dataset;
        yearLabel.textContent = current.label;
        districts.forEach(({ name, first, count }, i) => {
            const done = clamp((raw - first + 1) / count);
            buttons[i].style.setProperty("--done", done);
            buttons[i].toggleAttribute("aria-current", name === current.district);
        });
        city.style.perspectiveOrigin = `${50 + look.x * 14}% ${52 + look.y * 8}%`;
    }

    const requestRender = () => {
        frame ||= requestAnimationFrame(render);
    };

    function setup() {
        const sticky = navbar && getComputedStyle(navbar).position === "sticky";
        const nav = sticky ? navbar.offsetHeight : 0;
        root.style.setProperty("--nav", `${nav}px`);

        // Fall back to the plain list if motion is unwanted or a card can't fit on screen
        root.classList.add("is-3d");
        const narrow = innerWidth < 768;
        const street = narrow ? 460 : Math.min(1100, innerWidth * 0.7);
        root.style.setProperty("--street", `${street}px`);
        build(narrow, street);
        buildProps(street);

        const room = root.firstElementChild.offsetHeight - hud.offsetHeight - 40;
        const fits = stops.every(stop => stop.offsetHeight <= room);
        if (reducedMotion.matches || !fits) {
            root.classList.remove("is-3d");
            stops.forEach(el => el.removeAttribute("style"));
        }
        requestRender();
    }

    // Keyboard users: bring a focused card to the front
    stops.forEach((stop, i) =>
        stop.addEventListener("focusin", () => {
            if (root.classList.contains("is-3d") && stop.style.pointerEvents === "none") {
                scrollTo({ top: start() + i * step(), behavior: "instant" });
            }
        })
    );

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
            const answer = ask ? await ask().catch(() => "denied") : "granted";
            if (answer !== "granted") {
                tiltButton.textContent = "Tilt blocked";
                return;
            }
            addEventListener("deviceorientation", onTilt);
            tiltButton.hidden = true;
        });
    }

    addEventListener("scroll", requestRender, { passive: true });
    let lastWidth = innerWidth;
    addEventListener("resize", () => {
        if (innerWidth === lastWidth) return requestRender();
        lastWidth = innerWidth;
        setup();
    });
    reducedMotion.addEventListener("change", setup);
    setup();
})();
