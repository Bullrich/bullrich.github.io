// Scroll-driven CSS 3D timeline for /journey. Without this script the page is a plain list.
(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const stops = [...root.querySelectorAll("[data-stop]")];
    const shapes = [...root.querySelectorAll("[data-shape]")];
    const yearLabel = root.querySelector("[data-year-label]");
    const progressBar = root.querySelector("[data-progress]");
    const navbar = document.getElementById("navbar");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const DEPTH = 1400; // distance in px between two stops
    let frame = 0;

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

        const visibleShapes = narrow ? 3 : shapes.length;
        shapes.forEach((shape, i) => {
            shape.style.display = i < visibleShapes ? "" : "none";
            // Each shape loops from far away to just past the camera
            const loop = (((i / visibleShapes + position * 0.22) % 1) + 1) % 1;
            const side = i % 2 ? 1 : -1;
            const x = side * innerWidth * (0.3 + (i % 3) * 0.08);
            const y = ((i * 37) % 60) - 35;
            shape.style.transform = `translate3d(${x}px, ${y}vh, ${loop * 2600 - 2200}px) rotate(${
                position * 40 * side
            }deg)`;
            shape.style.left = "calc(50% - 3rem)";
            shape.style.top = "45%";
            shape.style.opacity = clamp(Math.min(loop, 1 - loop) * 5) * 0.7;
        });

        root.style.setProperty("--floor", `${(position * 480) % 120}px`);
        yearLabel.textContent = stops[Math.round(position)].dataset.year;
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
        const room = root.firstElementChild.offsetHeight - 90;
        const fits = stops.every(stop => stop.offsetHeight <= room);
        if (reducedMotion.matches || !fits) {
            root.classList.remove("is-3d");
            [...stops, ...shapes].forEach(el => el.removeAttribute("style"));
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
    addEventListener("resize", setup);
    reducedMotion.addEventListener("change", setup);
    setup();
})();
