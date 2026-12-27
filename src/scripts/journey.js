// Scroll-driven CSS 3D city for /journey. Without this script the page is a plain list.
// It is one long camera shot: down a street with a building per job, through the doors of the HQ
// into a server room with a drive per project, up to a wall of TVs with a channel per post. Then
// the headset comes off, and the contact form is on a monitor on the desk.
// The page itself doesn't scroll: it fills the screen, and one swipe, scroll or key press goes
// exactly one stop further. The move then plays on its own, so it never rests halfway.
import { mat, TURN } from "./journey-gl.js";
import {
    DRIVE_HEIGHT,
    HALL,
    SIZES,
    STREET,
    TV,
    World,
    jobZ,
    layoutOf,
    sideOf,
} from "./journey-world.js";

(() => {
    const root = document.querySelector("[data-journey]");
    if (!root) return;

    const find = name => root.querySelector(`[data-${name}]`);
    const view = root.firstElementChild;
    const stops = [...root.querySelectorAll("[data-stop]")];
    const [city, picture, fade] = ["city", "world", "fade"].map(find);
    const [canvas, map, yearLabel] = ["matrix", "map", "year-label"].map(find);
    const [tiltButton, form] = ["tilt", "contact"].map(find);
    const [goggles, lenses, hint] = ["goggles", "lenses", "hint"].map(find);
    const hud = map.parentElement;
    const boot = document.querySelector("[data-boot]");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

    const CAMERA = 700; // focal length in CSS pixels: something this far away is drawn life-size
    const MIDDLE = 0.52; // the horizon, as a part of the height
    const EYE = 280; // eye height
    const DEPTH = 1400; // how far away a card starts

    const clamp = value => Math.min(1, Math.max(0, value));
    const mix = (a, b, amount) => a + (b - a) * amount;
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
    let world = null; // the 3D picture (journey-world.js)
    let layout = {};
    let poses = []; // where the camera stands and looks at each stop
    let frame = 0;
    let position = null; // where the camera is, in stops
    let target = 0; // the stop it is heading for
    let move = null; // the step being played: { from, to, progress }
    let curtain = 0; // hides the cut when jumping several stops
    let lastFrame = 0;
    const look = { x: 0, y: 0 }; // where the visitor is looking, -1 to 1

    // ---------- Building the world ----------

    const inDistrict = name => stops.filter(stop => stop.dataset.district === name);

    function buildWorld() {
        const jobs = inDistrict("Work");
        const projects = inDistrict("Projects");
        layout = layoutOf(jobs.length, projects.length);
        const words = [...root.querySelectorAll(".stop-tech li")].flatMap(li =>
            li.textContent.split(",").map(text => text.trim())
        );
        world.build({
            jobs: jobs.map(({ dataset }) => ({ ...dataset })),
            projects: projects.map(stop => ({
                name: stop.querySelector("h2").textContent.trim(),
                exhibit: stop.dataset.landmark,
                index: stops.indexOf(stop),
            })),
            signs: [...new Set(words)].filter(text => text.length <= 12),
            names: listItems("products"),
            narrow: size.narrow,
            wide: size.wide,
        });
        placeCamera();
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

    function placeCamera() {
        const jobs = inDistrict("Work").length;
        const cardBottom = size.height - hud.offsetHeight - 30;
        const aside = Math.min(300, size.width * 0.2);
        poses = stops.map((stop, i) => {
            const side = sideOf(i);
            // Beside the card on wide screens, in the space above it on others
            const free = Math.max(120, cardBottom - stop.offsetHeight);
            const right = size.wide ? side * aside : 0;
            const up = size.wide ? 24 : size.height * MIDDLE - free / 2;
            const { district, scale, landmark } = stop.dataset;
            if (district === "Work") {
                const { at, icon, w } = SIZES[scale];
                // Rise with taller buildings and face them straighter: looking up from the
                // ground would skew their icons
                const eye = {
                    x: -side * 340,
                    h: { 3: 330, 4: 420, 5: 520 }[scale] ?? EYE,
                    z: jobZ(i) + (size.wide ? ({ 4: 340, 5: 250 }[scale] ?? 430) : 700),
                };
                let h = at + icon * (size.wide ? 0.6 : scale === "5" ? 0.72 : 0.95);
                if (scale === "1") {
                    // Step closer to a house
                    eye.x = -side * (size.wide ? 60 : 200);
                    eye.z = jobZ(i) + (size.wide ? 330 : 480);
                    h = landmark === "monster" ? (size.wide ? 210 : 440) : 290;
                }
                const yard = landmark === "monster" && size.wide ? side * (w / 4) : 0;
                return aim(eye, { x: (side * STREET) / 2, h, z: jobZ(i) + yard }, right, up);
            }
            if (district === "Projects") {
                const z = layout.rackZ(i - jobs);
                const eye = {
                    x: -side * (size.wide ? 130 : 250),
                    h: 430,
                    z: z + (size.wide ? 270 : 330),
                };
                return aim(eye, { x: side * (HALL - 105), h: DRIVE_HEIGHT + 60, z }, right, up);
            }
            return { x: 0, h: 380, z: layout.tvZ + 930, yaw: 0, pitch: 0 };
        });
    }

    // The camera between two stops: turn to face the way ahead, travel, then turn to the next thing
    function cameraAt(position) {
        const from = poses[Math.floor(position)];
        const to = poses[Math.ceil(position)];
        const t = position - Math.floor(position);
        const travel = ease(clamp((t - 0.1) / 0.8));
        const away = 1 - ease(clamp(t / 0.36));
        const back = ease(clamp((t - 0.64) / 0.36));
        // Walk through the HQ doors in the middle, not at an angle
        const middle = from.z > layout.hqZ && to.z < layout.hqZ;
        const x = middle
            ? from.x * (1 - ease(clamp(t / 0.4))) + to.x * back
            : mix(from.x, to.x, travel);
        return {
            x,
            h: middle
                ? EYE + (from.h - EYE) * (1 - ease(clamp(t / 0.4))) + (to.h - EYE) * back
                : mix(from.h, to.h, travel),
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

    // Slide the drive out, lift the lid, then raise what is inside
    const driveStates = () =>
        inDistrict("Projects").map(stop => {
            const near = Math.abs(position - stops.indexOf(stop));
            return {
                out: ease(clamp((0.36 - near) / 0.16)),
                up: ease(clamp((0.24 - near) / 0.18)),
            };
        });

    // For each post, its TV slides out of the wall, comes forward and fills the space of the card.
    // It goes back before the next one comes
    function featureStates() {
        const cardBottom = size.height - hud.offsetHeight - 30;
        const reach = 480; // how far from the camera a TV stops
        const zoom = CAMERA / reach;
        return world.features.map(({ at }, i) => {
            const index = firstStop("Writing") + i;
            const stop = stops[index];
            const last = index === stops.length - 2;
            const near = last && position > index ? 0 : Math.abs(position - index);
            const out = ease(clamp((0.5 - near) / 0.4));
            const spread = ease(clamp((out - 0.25) / 0.75)); // clear the wall before moving sideways
            const middle = size.wide ? size.height / 2 - 52 : cardBottom - stop.offsetHeight / 2;
            const h = stop.offsetHeight / zoom;
            return {
                x: mix(at[0], 0, spread),
                y: mix(at[1], 380 - (middle - size.height * MIDDLE) / zoom - h / 2, spread),
                z: mix(at[2], 930 - reach, out),
                sx: mix(1, stop.offsetWidth / zoom / TV.w, spread),
                sy: mix(1, h / TV.h, spread),
            };
        });
    }

    // Leaving: the TVs lose their signal and the picture goes dark. Then the headset moves away from
    // the eyes, turns round and settles on the desk. Returns where it is
    function headsetPlace(progress) {
        const on = progress > 0 && progress < 1;
        const part = (from, to) => ease(clamp((progress - from) / (to - from)));
        // The view closes down into two round lenses, exactly where the headset's own lenses are
        // when it takes over at 0.5. After that, what is left is darkness that lifts
        goggles.style.display = on && progress < 0.72 ? "" : "none";
        goggles.style.opacity = 1 - part(0.52, 0.7);
        // From far wider than the screen down to its real size, at an even pace for the eye
        openLenses(size.lens * (size.lensOpen / size.lens) ** (1 - part(0.1, 0.42)));
        lenses.style.setProperty("--off", part(0.36, 0.47));
        lenses.style.visibility = progress < 0.5 ? "" : "hidden";
        goggles.classList.toggle("is-dark", progress >= 0.5);
        const blur = on && progress >= 0.5 ? (1 - part(0.55, 0.8)) * 10 : 0;
        root.style.setProperty("--focus", blur ? `blur(${blur}px)` : "none");
        if (progress < 0.5) return null;

        const { width, height, wide, desk } = size;
        // Free space over the monitor
        const above = height - hud.offsetHeight - 32 - stops.at(-1).offsetHeight;
        // Beside the monitor, or on top of it when there is no room on the desk. On the
        // smallest phones there is no room there either, and it shrinks away
        const rest = wide
            ? { x: width / 2 - 175, y: desk + 16, scale: 1.05 }
            : { x: 60, y: above, scale: Math.min(0.56, Math.max(0.01, (above - 12) / 112)) };
        const away = part(0.5, 0.82);
        const settle = part(0.62, 0.97);
        const x = mix(0, rest.x, settle);
        const y = mix(-73, height * MIDDLE - rest.y, settle) + Math.sin(settle * Math.PI) * 40;
        const grow = mix(1.4, rest.scale, settle);
        return mat.chain(
            mat.move(x, y, mix(size.lensStart, -CAMERA, away)),
            mat.turnX(mix(0, 5, settle)),
            mat.turnY(mix(180, -26, settle)),
            mat.scale(grow)
        );
    }

    function render(time) {
        frame = 0;
        if (!root.classList.contains("is-3d")) return;
        if (document.hidden) return;

        const last = stops.length - 1;
        position ??= target;
        advance(time);

        const current = stops[Math.round(position)].dataset;
        const leaving = Math.max(0, position - (last - 1)); // from the last post to the desk
        const eye = cameraAt(position);
        const scene = leaving >= 0.5 ? "room" : eye.z < layout.hqZ ? "inside" : "street";
        city.dataset.scene = scene;

        // Looking around fades out at the TVs, which have to line up with the card
        const free = 1 - clamp(position - firstStop("Writing") + 1);
        eye.yaw += look.x * 7 * free;
        eye.pitch -= look.y * 5 * free;
        const headset = headsetPlace(leaving);
        const reveal = renderBoot(time);
        world.render({
            reveal,
            eye: headset ? { x: 0, h: 0, z: 0, yaw: 0, pitch: 0 } : eye,
            width: size.width,
            height: size.height,
            distance: CAMERA,
            middle: MIDDLE,
            time: (time / 1000) % 3600,
            doors: ease(clamp((1250 - eye.z + layout.hqZ) / 650)),
            drives: driveStates(),
            features: featureStates(),
            lost: clamp((leaving - 0.03) / 0.24) * 1.01,
            headset,
        });
        // The headset comes to rest in front of the page
        picture.classList.toggle("is-front", scene === "room");
        renderCards(scene);
        fade.style.opacity = clamp(curtain);
        toggleCode(scene === "room");

        yearLabel.textContent = current.label;
        districts.forEach(({ name, first, count }, i) => {
            buttons[i].style.setProperty("--done", clamp((position - first + 1) / count));
            buttons[i].toggleAttribute("aria-current", name === current.district);
        });
        city.style.setProperty("--look", look.x);

        // The street and the TVs are never still; the desk only moves while the headset does
        if (scene !== "room" || move || position !== target || curtain) requestRender();
    }

    const requestRender = () => {
        frame ||= requestAnimationFrame(render);
    };

    const goTo = i => {
        target = Math.min(stops.length - 1, Math.max(0, i));
        if (target) hint.hidden = true;
        requestRender();
    };

    // One button per district: shows where you are, and jumps there
    const buttons = districts.map(({ name, first }) => {
        const button = map.appendChild(document.createElement("button"));
        button.type = "button";
        button.textContent = name;
        button.addEventListener("click", () => goTo(first));
        return button;
    });

    // Fill the screen and keep the page still, or give it back its normal scrolling
    function lock(on) {
        root.classList.toggle("is-3d", on);
        document.documentElement.classList.toggle("journey-lock", on);
        if (on) scrollTo(0, 0);
    }

    // Two lenses that fit the screen. The headset in journey-world.js is drawn 1.4 times its size,
    // with lenses 44 either side of its middle and 28 wide inside a ring of 35
    function placeLenses() {
        const { width, height } = size;
        const unit = Math.min((width * 0.46) / 79, (height * 0.42) / 35);
        // How far away the headset has to be for its lenses to appear at that size
        size.lensStart = -(1.4 * CAMERA) / unit - 49;
        size.lens = 28 * unit;
        size.lensOpen = Math.hypot(width, height) * 1.1;
        goggles.setAttribute("viewBox", `0 0 ${width} ${height}`);
        goggles.querySelectorAll("circle").forEach((circle, i) => {
            circle.setAttribute("cx", width / 2 + (i % 2 ? 44 : -44) * unit);
            circle.setAttribute("cy", height * MIDDLE);
        });
    }

    // While they are big the two openings overlap, and part as they get smaller
    function openLenses(radius) {
        goggles.querySelectorAll("circle").forEach(circle => {
            const ring = circle.parentElement.matches(".headset-rings") ? 35 / 28 : 1;
            circle.setAttribute("r", radius * ring);
        });
    }

    function setup() {
        lock(true);
        const width = innerWidth;
        const height = view.offsetHeight;
        const narrow = width < 768;
        size = {
            width: view.clientWidth,
            height,
            narrow,
            wide: width >= 1100, // room for a card beside its landmark
        };

        // Cards taller than the free space scroll inside. Fall back to the plain list if motion is
        // unwanted, or on a screen too low for that, like a phone on its side
        const room = height - hud.offsetHeight - 40;
        root.style.setProperty("--room", `${room}px`);
        if (!world || reducedMotion.matches || room < 260) {
            lock(false);
            endBoot();
            stops.forEach(stop => stop.removeAttribute("style"));
            toggleCode(false);
            return;
        }

        placeLenses();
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

    // ---------- Loading screen ----------

    // It counts up what the city is made of, with the real names flashing by. Then the city shows
    // up as outlines and the colour sweeps through it. Times are in seconds
    const ROW = 0.62; // from one line to the next
    const booting = { on: false, start: null, time: 0 };
    const rows = [...boot.querySelectorAll("[data-load]")].map(node => ({
        total: Number(node.dataset.load),
        names: [...node.querySelectorAll("[data-names] li")].map(li => li.textContent.trim()),
        node,
        count: node.querySelector("[data-count]"),
        name: node.querySelector("[data-name]"),
    }));
    const LOADED = 0.35 + rows.length * ROW + 0.35;
    const REVEALED = LOADED + 2.3;

    // Returns how much of the city has its colours, from 0 to 1
    function renderBoot(time) {
        if (!booting.on) return 1;
        booting.start ??= time;
        booting.time = (time - booting.start) / 1000;
        const { time: t } = booting;
        rows.forEach(({ total, names, node, count, name }, i) => {
            const done = clamp((t - 0.35 - i * ROW) / (ROW * 0.9));
            const loaded = Math.round(total * done);
            node.classList.toggle("is-loading", done > 0);
            node.classList.toggle("is-done", done === 1);
            count.textContent = loaded;
            name.textContent = done > 0 && done < 1 ? (names[Math.max(0, loaded - 1)] ?? "") : "";
        });
        const all = clamp((t - 0.2) / (LOADED - 0.5));
        boot.style.setProperty("--loaded", all);
        boot.style.opacity = 1 - clamp((t - LOADED) / 0.5);
        root.classList.toggle("is-booting", t < REVEALED - 0.7);
        if (t >= REVEALED) endBoot();
        return ease(clamp((t - LOADED - 0.35) / (REVEALED - LOADED - 0.35)));
    }

    function endBoot() {
        booting.on = false;
        root.classList.remove("is-booting");
        document.documentElement.classList.remove("journey-boot");
    }

    // The first swipe or tap skips the loading, a second one the sweep of colour
    function skipBoot() {
        if (booting.start === null) return;
        booting.start -=
            Math.max(0, (booting.time < LOADED ? LOADED : REVEALED) - booting.time) * 1000;
        booting.time = Math.max(booting.time, LOADED);
        requestRender();
    }
    boot.addEventListener("click", skipBoot);

    // ---------- One swipe, scroll or key press is one stop ----------

    const locked = () => root.classList.contains("is-3d");
    const busy = () => Boolean(move) || position !== target;
    const step = direction => {
        if (booting.on) return skipBoot();
        if (!busy()) goTo(target + direction);
    };
    // A card with more text than fits scrolls by itself first
    const scrollsItself = (node, direction) => {
        const box = node.closest?.(".stop-card, textarea");
        if (!box) return false;
        const left =
            direction > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
        return left > 1;
    };

    // A trackpad keeps sending events long after the fingers have left it. Those belong to the same
    // scroll, which counts once: a new one starts after a pause, or with a clear new push
    const wheel = { last: 0, size: 0, sum: 0, spent: false, spentAt: 0 };
    addEventListener(
        "wheel",
        event => {
            if (!locked() || event.ctrlKey) return;
            const amount = event.deltaY * (event.deltaMode ? 30 : 1);
            const now = performance.now();
            const pause = now - wheel.last;
            wheel.last = now;
            if (pause > 200) Object.assign(wheel, { sum: 0, spent: false });
            if (!wheel.spent && scrollsItself(event.target, amount)) return;
            event.preventDefault();
            const push = Math.abs(amount);
            const before = wheel.size;
            wheel.size = push;
            if (busy()) {
                wheel.spent = true;
                return;
            }
            if (wheel.spent) {
                if (push < 20 || push < before * 1.5) return;
                Object.assign(wheel, { sum: 0, spent: false });
            }
            wheel.sum += amount;
            if (Math.abs(wheel.sum) < 24) return;
            wheel.spent = true;
            step(Math.sign(wheel.sum));
        },
        { passive: false }
    );

    let touch = null;
    addEventListener(
        "touchstart",
        event => {
            const [{ clientX: x, clientY: y }] = event.touches;
            touch = event.touches.length === 1 ? { x, y, target: event.target, done: false } : null;
        },
        { passive: true }
    );
    addEventListener(
        "touchmove",
        event => {
            if (!locked() || !touch || event.touches.length > 1) return;
            const [{ clientX, clientY }] = event.touches;
            const up = touch.y - clientY;
            // Decide once per swipe whether it moves the card's text or the city
            if (touch.inside === undefined && Math.abs(up) > 4) {
                touch.inside = scrollsItself(touch.target, up);
            }
            if (touch.inside) return;
            if (event.cancelable) event.preventDefault();
            if (touch.done || Math.abs(up) < 40 || Math.abs(up) < Math.abs(touch.x - clientX))
                return;
            touch.done = true;
            step(Math.sign(up));
        },
        { passive: false }
    );

    const KEYS = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 };
    addEventListener("keydown", event => {
        if (!locked() || event.metaKey || event.ctrlKey || event.altKey) return;
        if (booting.on && ["Enter", "Escape"].includes(event.key)) return skipBoot();
        if (
            event.target.closest?.("input, textarea, button, a") &&
            event.key !== "PageDown" &&
            event.key !== "PageUp"
        )
            return;
        if (event.key === "Home" || event.key === "End")
            goTo(event.key === "End" ? stops.length - 1 : 0);
        else if (KEYS[event.key]) {
            if (!event.repeat) step(event.key === " " && event.shiftKey ? -1 : KEYS[event.key]);
        } else return;
        event.preventDefault();
    });
    // iPhones push the page up for the keyboard and can leave it there
    form.addEventListener("focusout", () => locked() && scrollTo(0, 0));

    // Phones resize when the browser bar moves; only a new width needs a rebuild
    let lastWidth = innerWidth;
    addEventListener("resize", () => {
        if (innerWidth !== lastWidth) {
            lastWidth = innerWidth;
            setup();
        } else if (root.classList.contains("is-3d")) {
            size.height = view.offsetHeight;
            root.style.setProperty("--room", `${size.height - hud.offsetHeight - 40}px`);
            placeLenses();
            placeCamera();
            requestRender();
        }
    });
    reducedMotion.addEventListener("change", setup);
    const touchy = matchMedia("(pointer: coarse)").matches;
    hint.textContent = touchy ? "Swipe up" : "Scroll";
    hint.classList.toggle("is-touch", touchy);
    document.addEventListener("visibilitychange", requestRender);

    function start3d() {
        try {
            world = new World(picture);
        } catch (error) {
            console.warn("Showing the plain list instead of the city:", error.message);
            world = null;
        }
        const wanted = document.documentElement.classList.contains("journey-boot");
        booting.on = wanted && Boolean(world);
        setup();
        if (!locked()) endBoot();
    }
    picture.addEventListener("webglcontextlost", event => {
        event.preventDefault();
        world = null;
        endBoot();
        lock(false);
    });
    picture.addEventListener("webglcontextrestored", start3d);
    start3d();
})();
