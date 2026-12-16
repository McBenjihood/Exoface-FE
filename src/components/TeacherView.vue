<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { getModules, getClasses, addModule, setModuleClasses, type ApiModule } from "../api";

const router = useRouter();

interface ClassTile {
  title: string;
  status: string;
  active: boolean;
}

interface ModuleWithClasses {
  moduleId: number;
  name: string;
  description: string;
  classes: ClassTile[];
}

const modules = ref<ModuleWithClasses[]>([]);
const classNames = ref<string[]>([]);
const loading = ref(false);
const loadError = ref("");

const moduleDialog = ref<HTMLDialogElement | null>(null);
const classDialog = ref<HTMLDialogElement | null>(null);
const activeModule = ref<ModuleWithClasses | null>(null);
const newModuleName = ref("");
const selectedClasses = ref<string[]>([]);
const saveError = ref("");
const classSaveError = ref("");

async function load() {
  loading.value = true;
  loadError.value = "";

  try {
    const [moduleList, classList] = await Promise.all([getModules(), getClasses()]);

    classNames.value = classList.map((c) => c.name);

    modules.value = moduleList.map((m: ApiModule) => ({
      moduleId: m.moduleId,
      name: m.shortcut,
      description: m.description,
      classes: (m.classNames ?? []).map((name) => ({
        title: name,
        status: "",
        active: false,
      })),
    }));
  } catch (error) {
    loadError.value = (error as Error).message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);

function openModuleDialog() {
  newModuleName.value = "";
  saveError.value = "";
  moduleDialog.value?.showModal();
}

function closeModuleDialog() {
  moduleDialog.value?.close();
}

async function saveModule() {
  const shortcut = newModuleName.value.trim();
  if (shortcut === "") return;

  saveError.value = "";

  try {
    await addModule(shortcut);
    closeModuleDialog();
    await load();
  } catch (error) {
    saveError.value = (error as Error).message;
  }
}

function openClassDialog(modul: ModuleWithClasses) {
  activeModule.value = modul;
  selectedClasses.value = modul.classes.map((c) => c.title);
  classSaveError.value = "";
  classDialog.value?.showModal();
}


function closeClassDialog() {
  classDialog.value?.close();
}


async function saveClassAssignment() {
  if (!activeModule.value) return;

  classSaveError.value = "";

  try {
    await setModuleClasses(activeModule.value.moduleId, selectedClasses.value);
    closeClassDialog();
    await load();
  } catch (error) {
    classSaveError.value = (error as Error).message;
  }
}


function goToCsvImport() {
  router.push("/csv");
}
</script>

<template>
  <main class="page">
    <div class="top">
      <h1>Meine Klassen</h1>
      <button class="btn" @click="goToCsvImport">CSV importieren</button>
    </div>

    <p v-if="loadError" class="error">{{ loadError }}</p>
    <p v-else-if="loading" class="empty">Lade Module …</p>

    <section v-for="modul in modules" :key="modul.moduleId" class="module">
      <div class="module-head">
        <span class="module-code">{{ modul.name }}</span>
        <span class="module-text">{{ modul.description }}</span>
        <button class="btn btn-primary module-button" @click="openClassDialog(modul)">
          Klassen zuordnen
        </button>
      </div>

      <div class="module-body">
        <router-link
            v-for="klasse in modul.classes"
            :key="klasse.title"
            :to="`/class/${modul.name}/${klasse.title}`"
            class="class-tile"
        >
          <div>
            <div class="class-name">{{ klasse.title }}</div>
            <div class="class-status" :class="{ active: klasse.active }">
              {{ klasse.status }}
            </div>
          </div>
          <svg
              class="arrow"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
          >
            <path d="M9 18l6-6-6-6" />
          </svg>
        </router-link>

        <p v-if="modul.classes.length === 0" class="empty">
          Diesem Modul ist noch keine Klasse zugeordnet.
        </p>
      </div>
    </section>

    <button class="new-module" @click="openModuleDialog">
      + Neues Modul erstellen
    </button>

    <dialog ref="classDialog" class="dialog">
      <h3>Klassen für {{ activeModule?.name }} auswählen</h3>

      <label v-for="name in classNames" :key="name" class="checkbox">
        <input type="checkbox" :value="name" v-model="selectedClasses" />
        Klasse {{ name }}
      </label>
      <p v-if="classSaveError" class="error">{{ classSaveError }}</p>
      <div class="dialog-buttons">
        <button class="btn" @click="closeClassDialog">Abbrechen</button>
        <button class="btn btn-primary" @click="saveClassAssignment">Speichern</button>
      </div>
    </dialog>

    <dialog ref="moduleDialog" class="dialog">
      <h3>Neues Modul erstellen</h3>
      <input
          v-model="newModuleName"
          type="text"
          placeholder="M123..."
          @keyup.enter="saveModule"
      />
      <p v-if="saveError" class="error">{{ saveError }}</p>
      <div class="dialog-buttons">
        <button class="btn" @click="closeModuleDialog">Abbrechen</button>
        <button class="btn btn-primary" @click="saveModule">Erstellen</button>
      </div>
    </dialog>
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
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
}

h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
}

.btn {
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

.btn:hover {
  color: var(--on-primary);
  background-color: var(--primary);
}

.btn-primary {
  color: var(--on-primary);
  background-color: var(--primary);
  border-color: var(--primary);
}

.btn-primary:hover {
  background-color: var(--primary-hover);
}

.module {
  margin-bottom: 12px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.module-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
}

.module-code {
  padding: 3px 10px;
  font-weight: 600;
  background-color: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 6px;
}

.module-text {
  color: var(--text-muted);
}

.module-button {
  margin-left: auto;
}

.module-body {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  padding: 16px;
  border-top: 1px solid var(--border);
}

.class-tile {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  color: inherit;
  text-decoration: none;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.class-tile:hover {
  border-color: var(--primary);
}

.class-tile:hover .arrow {
  color: var(--primary);
}

.class-name {
  font-weight: 600;
}

.class-status {
  margin-top: 2px;
  font-size: 13px;
  color: var(--text-muted);
}

.class-status.active {
  color: var(--success);
}

.arrow {
  color: var(--text-muted);
}

.empty {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--text-muted);
}

.error {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--danger);
}

.new-module {
  width: 100%;
  padding: 12px;
  font-family: inherit;
  font-size: 14px;
  color: var(--text-muted);
  background: none;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;
  cursor: pointer;
}

.new-module:hover {
  color: var(--primary);
  border-color: var(--primary);
}

.dialog {
  width: 100%;
  max-width: 360px;
  padding: 20px;
  color: var(--text);
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-sizing: border-box;
}

.dialog::backdrop {
  background-color: var(--overlay);
}

.dialog h3 {
  margin: 0 0 16px;
  font-size: 18px;
}

.dialog input[type="text"] {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  font-family: inherit;
  font-size: 14px;
  color: var(--text);
  background-color: var(--surface-2);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  box-sizing: border-box;
}

.checkbox {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  cursor: pointer;
}

.dialog-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

@media (max-width: 600px) {
  .module-text {
    display: none;
  }

  .module-body {
    grid-template-columns: 1fr;
  }
}
</style>