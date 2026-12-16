<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { getUser } from "../auth";
import {
  getVmList, startVm, stopVm, resetVm, deleteVm,
  bytesToGb, type ApiVm,
} from "../api";

const props = defineProps<{
  vmID: string;
}>();

const router = useRouter();
const user = getUser();

const vm = ref<ApiVm | null>(null);
const loading = ref(false);
const loadError = ref("");
const busy = ref(false);
const actionError = ref("");

const STATE_TEXT: Record<string, string> = {
  running: "läuft",
  stopped: "gestoppt",
  starting: "startet …",
  stopping: "stoppt …",
  unknown: "unbekannt",
};

function stateText(state: string) {
  return STATE_TEXT[state] ?? state;
}

const specs = computed(() => {
  if (!vm.value) return [];

  const cpus = vm.value.instanceType.cpus;
  const memory = vm.value.instanceType.memory;

  return [
    { name: "CPU", text: cpus ? `${cpus} ${cpus === 1 ? "Core" : "Cores"}` : "–" },
    { name: "RAM", text: memory ? `${bytesToGb(memory)} GB` : "–" },
    { name: "Disk", text: `${vm.value.diskSize} GB` },
  ];
});

const consoleLines = computed(() => {
  if (!vm.value) return [];

  if (vm.value.state === "running") {
    return [
      "[  OK  ] Started Journal Service.",
      "[  OK  ] Reached target Network.",
      "[  OK  ] Started OpenSSH server daemon.",
      "[  OK  ] Reached target Multi-User System.",
      "",
      `${vm.value.template.name ?? "Linux"}   ${vm.value.name} tty1`,
      "",
      `${vm.value.name} login: `,
    ];
  }

  return [
    "[  OK  ] Stopped OpenSSH server daemon.",
    "[  OK  ] Reached target Power-Off.",
    "",
    "Die VM ist gestoppt. Starte sie, um die Konsole zu benutzen.",
  ];
});

let pollTimer: ReturnType<typeof setInterval> | undefined;

async function load() {
  try {
    const list = await getVmList();
    vm.value = list.find((v) => v.uuid === props.vmID) ?? null;
  } catch (error) {
    loadError.value = (error as Error).message;
    return;
  }

  const pending = vm.value?.state === "starting" || vm.value?.state === "stopping";

  if (pending && !pollTimer) {
    pollTimer = setInterval(load, 5000);
  } else if (!pending && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

onMounted(async () => {
  loading.value = true;
  await load();
  loading.value = false;
});

onUnmounted(() => clearInterval(pollTimer));

async function vmAction(action: "start" | "stop" | "reset" | "delete") {
  if (!vm.value) return;

  if (action === "reset" && !confirm(`${vm.value.name} wirklich zurücksetzen? Alle Daten auf der VM gehen verloren.`)) {
    return;
  }

  if (action === "delete" && !confirm(`${vm.value.name} wirklich löschen? Das lässt sich nicht rückgängig machen.`)) {
    return;
  }

  busy.value = true;
  actionError.value = "";

  try {
    if (action === "start") {
      await startVm(vm.value.uuid);
    } else if (action === "stop") {
      await stopVm(vm.value.uuid);
    } else if (action === "reset") {
      await resetVm(vm.value.uuid);
    } else {
      await deleteVm(vm.value.uuid);
      router.back();
      return;
    }

    await load();
  } catch (error) {
    actionError.value = (error as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="page">
    <div class="top">
      <button class="back" @click="router.back()" title="Zurück">
        <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>

      <template v-if="vm">
        <span class="name">{{ vm.name }}</span>
        <span class="state" :class="vm.state">{{ stateText(vm.state) }}</span>

        <div class="buttons">
          <button>SSH Manager</button>
          <button
              :disabled="busy || vm.state === 'running' || vm.state === 'starting'"
              @click="vmAction('start')"
          >
            Starten
          </button>
          <button
              :disabled="busy || vm.state === 'stopped' || vm.state === 'stopping'"
              @click="vmAction('stop')"
          >
            Stoppen
          </button>
          <button :disabled="busy" @click="vmAction('reset')">Zurücksetzen</button>
          <button
              v-if="user?.role === 'teacher'"
              class="delete"
              :disabled="busy"
              @click="vmAction('delete')"
          >
            Löschen
          </button>
        </div>
      </template>
    </div>

    <p v-if="loadError" class="error">{{ loadError }}</p>
    <p v-else-if="loading" class="empty">Lade VM …</p>
    <p v-else-if="!vm" class="empty">VM nicht gefunden.</p>

    <template v-else>
      <p v-if="actionError" class="error">{{ actionError }}</p>

      <div class="values">
        <div v-for="value in specs" :key="value.name" class="value">
          <div class="value-label">{{ value.name }}</div>
          <div class="value-number">{{ value.text }}</div>
        </div>
      </div>

      <div class="console">
        <div class="console-bar">
          <span>Konsole</span>
          <span>{{ vm.publicIp ?? "noch keine IP" }}</span>
        </div>
        <pre class="console-text">{{ consoleLines.join("\n") }}<span class="cursor">_</span></pre>
      </div>

      <table class="details">
        <tbody>
          <tr>
            <th>Modul</th>
            <td>
              <template v-if="vm.module">
                {{ vm.module.shortcut }} · {{ vm.module.description }}
              </template>
            </td>
          </tr>
          <tr>
            <th>Betriebssystem</th>
            <td>{{ vm.template.name ?? "unbekannt" }}</td>
          </tr>
          <tr>
            <th>Adresse</th>
            <td>{{ vm.publicIp ?? "noch keine IP" }}</td>
          </tr>
          <tr>
            <th>Grösse</th>
            <td>{{ vm.instanceType.family }} {{ vm.instanceType.size }}</td>
          </tr>
          <tr>
            <th>Gehört zu</th>
            <td>{{ vm.student.name }} {{ vm.student.surname }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </main>
</template>

<style scoped>
.page {
  max-width: 860px;
  margin: 0 auto;
  padding: 32px 20px;
}

.top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}

.back {
  display: flex;
  padding: 4px;
  color: var(--text);
  background: none;
  border: none;
  cursor: pointer;
}

.back:hover {
  color: var(--primary);
}

.name {
  padding: 3px 10px;
  font-family: Consolas, "Courier New", monospace;
  font-weight: 600;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.state {
  font-size: 13px;
}

.state.running {
  color: var(--success);
}

.state.stopped {
  color: var(--text-muted);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}

.buttons button {
  height: 32px;
  padding: 0 14px;
  font-family: inherit;
  font-size: 14px;
  color: var(--text);
  background-color: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  cursor: pointer;
}

.buttons button:hover:not(:disabled) {
  background-color: var(--surface-2);
}

.buttons button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.buttons .delete:hover:not(:disabled) {
  color: var(--danger);
  border-color: var(--danger);
}

.values {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.value {
  flex: 1;
  padding: 14px 16px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.value-label {
  font-size: 13px;
  color: var(--text-muted);
}

.value-number {
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
}

.console {
  min-height: 240px;
  margin-bottom: 16px;
  padding: 16px;
  background-color: #12242e;
  border-radius: 8px;
}

.console-bar {
  display: flex;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: #dde5ea;
}

.console-bar span:last-child {
  font-family: Consolas, "Courier New", monospace;
  font-weight: normal;
  color: #94a6b5;
}

.console-text {
  margin: 0;
  font-family: Consolas, "Courier New", monospace;
  font-size: 13px;
  line-height: 1.6;
  color: #b8c4cc;
  white-space: pre-wrap;
}

.cursor {
  animation: blink 1s steps(1) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

.details {
  width: 100%;
  border-collapse: collapse;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.details th,
.details td {
  padding: 10px 16px;
  text-align: left;
  font-size: 14px;
  border-bottom: 1px solid var(--border);
}

.details tr:last-child th,
.details tr:last-child td {
  border-bottom: none;
}

.details th {
  width: 160px;
  font-weight: normal;
  color: var(--text-muted);
}

.empty {
  color: var(--text-muted);
}

.error {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--danger);
}

@media (max-width: 600px) {
  .buttons {
    width: 100%;
    margin-left: 0;
  }

  .buttons button {
    flex: 1;
    padding: 0 6px;
  }

  .values {
    flex-direction: column;
  }

  .details th {
    width: auto;
  }
}
</style>
