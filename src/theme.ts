import { ref, watch } from "vue";

type Theme = "light" | "dark";

const stored = localStorage.getItem("theme") as Theme | null;
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

export const theme = ref<Theme>(stored ?? (systemPrefersDark ? "dark" : "light"));

watch(
    theme,
    (next) => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("theme", next);
    },
    { immediate: true },
);

export function toggleTheme() {
    theme.value = theme.value === "dark" ? "light" : "dark";
}