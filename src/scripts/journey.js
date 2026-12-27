// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const stops = [...root.querySelectorAll("[data-stop]")];
    const world = root.querySelector("[data-world]");
    const road = root.querySelector("[data-road]");
    const districtLabel = root.querySelector("[data-district-label]");
    const yearLabel = root.querySelector("[data-year-label]");
    const progressBar = root.querySelector("[data-progress]");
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
    let towers = [];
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

        stops.forEach((stop, i) => {
            const distance = i - position; // above 0 is ahead, below 0 is behind the camera
            const side = i % 2 ? 1 : -1;
            const passed = Math.max(0, -distance);
            const x =
                side * (passed * innerWidth * 0.9 + Math.max(0, distance) * (narrow ? 60 : 320));
            const z = distance > 0 ? -distance * DEPTH : passed * 300;
            const opacity = distance < 0 ? clamp(1 + distance * 1.8) : clamp(1 - distance * 0.75);

            stop.style.transform = `translate3d(calc(-50% + ${x}px), -50%, ${z}px) rotateY(${
                -side * Math.min(1, Math.abs(distance)) * 18
            }deg)`;
            stop.style.opacity = opacity;
            stop.style.zIndex = stops.length - Math.round(Math.abs(distance));
            stop.style.pointerEvents = Math.abs(distance) < 0.5 ? "auto" : "none";
        });

        // Towers loop: one that passes the camera returns at the far end of the street
        const travel = position * SPACING * 2;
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

        const current = stops[Math.round(position)].dataset;
        yearLabel.textContent = current.label;
        districtLabel.textContent = `${current.district} district`;
        progressBar.style.transform = `scaleX(${raw / (stops.length - 1)})`;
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

        const room = root.firstElementChild.offsetHeight - 90;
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
