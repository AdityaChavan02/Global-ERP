// Minimal DOM-based toast utility to avoid external runtime dependencies.
const containerId = "app-toast-container";

function getContainer() {
    let container = document.getElementById(containerId);
    if (!container) {
        container = document.createElement("div");
        container.id = containerId;
        container.style.position = "fixed";
        container.style.top = "16px";
        container.style.right = "16px";
        container.style.zIndex = "9999";
        container.style.display = "flex";
        container.style.flexDirection = "column";
        container.style.gap = "8px";
        document.body.appendChild(container);
    }
    return container;
}

function showToast(message: string, bg = "#111827", color = "#fff") {
    try {
        const container = getContainer();
        const el = document.createElement("div");
        el.textContent = message;
        el.style.background = bg;
        el.style.color = color;
        el.style.padding = "10px 14px";
        el.style.borderRadius = "8px";
        el.style.boxShadow = "0 4px 14px rgba(0,0,0,0.08)";
        el.style.fontSize = "13px";
        el.style.maxWidth = "320px";
        el.style.opacity = "0";
        el.style.transition = "opacity 180ms ease, transform 180ms ease";
        el.style.transform = "translateY(-6px)";

        container.appendChild(el);

        // Trigger enter
        requestAnimationFrame(() => {
            el.style.opacity = "1";
            el.style.transform = "translateY(0)";
        });

        const timeout = setTimeout(() => {
            // exit
            el.style.opacity = "0";
            el.style.transform = "translateY(-6px)";
            setTimeout(() => {
                el.remove();
            }, 200);
        }, 4000);

        // Allow click to dismiss early
        el.addEventListener("click", () => {
            clearTimeout(timeout);
            el.style.opacity = "0";
            el.style.transform = "translateY(-6px)";
            setTimeout(() => el.remove(), 180);
        });
    } catch (e) {
        // graceful fallback
        try { console.log(message); } catch (_) { }
    }
}

export const notify = {
    success: (msg: string) => showToast(msg, "#0f5132", "#d1fae5"),
    error: (msg: string) => {
        // A login without an employee record (HR/admin system account) opening a self-service
        // screen is expected, not a fault the user can act on - keep it out of the red toast.
        if (/no employee record is linked/i.test(String(msg))) { console.info("[notify] suppressed:", msg); return; }
        showToast(msg, "#4c1f23", "#fee2e2");
    },
    info: (msg: string) => showToast(msg, "#0f172a", "#e2e8f0"),
};
