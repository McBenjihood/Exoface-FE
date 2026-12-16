<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import {
  getInstanceTypes, getTemplates, createVm, getStudents, getVmList,
  startVm, stopVm, resetVm,
  deleteClass, getModules, deleteVm,
  bytesToGb, typeLabel,
  type ApiInstanceType, type ApiTemplate, type ApiVm, type ApiModule,
} from "../api";

const props = defineProps<{
  moduleName: string;
  className: string;

}>();

const router = useRouter();
const confirmDialog = ref<HTMLDialogElement | null>(null);


const MAX_PER_STUDENT = 5;
const DISK_MAX = 500;

const modules = ref<ApiModule[]>([]);

const currentModule = computed(() =>
    modules.value.find((m) => m.shortcut === props.moduleName),
);

const students = ref<{
  studentId: number;
  userId: number | null;
  name: string;
  registered: boolean;
}[]>([]);

const serverVms = ref<ApiVm[]>([]);
const instanceTypes = ref<ApiInstanceType[]>([]);
const templates = ref<ApiTemplate[]>([]);

const selectedTypeId = ref("");
const selectedTemplateId = ref("");
const diskSize = ref(20);

const countPerStudent = ref<Record<number, number>>({});
const onlyForStudentId = ref<number | null>(null);

const createDialog = ref<HTMLDialogElement | null>(null);
const loading = ref(false);
const loadError = ref("");
const creating = ref(false);
const createError = ref("");

const busyVm = ref("");
const failedVm = ref("");
const vmMessage = ref<Record<string, string>>({});

const deleteError = ref("");
const deleting = ref(false);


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

function vmSpecs(vm: ApiVm) {
  const cpus = vm.instanceType.cpus;
  const memory = vm.instanceType.memory;

  return [
    { name: "CPU", text: cpus ? `${cpus} ${cpus === 1 ? "Core" : "Cores"}` : "–" },
    { name: "RAM", text: memory ? `${bytesToGb(memory)} GB` : "–" },
    { name: "Disk", text: `${vm.diskSize} GB` },
  ];
}

function vmsOf(studentId: number) {
  const student = students.value.find((s) => s.studentId === studentId);
  if (!student || student.userId === null) return [];
  return serverVms.value.filter((v) => v.student.userId === student.userId);
}

function vmCountText(studentId: number) {
  const count = vmsOf(studentId).length;
  if (count === 0) return "keine VM";
  if (count === 1) return "1 VM";
  return `${count} VMs`;
}

onMounted(async () => {
  loading.value = true;

  try {
    const list = await getStudents(props.className);
    students.value = list.map((s, i) => ({
      studentId: i + 1,
      userId: s.userId,
      name: `${s.name} ${s.surname}`.trim(),
      registered: s.registriert,
    }));

    serverVms.value = await getVmList();
    modules.value = await getModules();

    const [types, vmTemplates] = await Promise.all([getInstanceTypes(), getTemplates()]);
    instanceTypes.value = types;
    templates.value = vmTemplates;
    selectedTypeId.value = types[0]?.id ?? "";
    selectedTemplateId.value = vmTemplates[0]?.id ?? "";
  } catch (error) {
    loadError.value = (error as Error).message;
  } finally {
    loading.value = false;
  }
});

const targetStudents = computed(() =>
    onlyForStudentId.value === null
        ? students.value
        : students.value.filter((s) => s.studentId === onlyForStudentId.value),
);

const totalNew = computed(() =>
    targetStudents.value.reduce(
        (sum, s) => sum + (countPerStudent.value[s.studentId] ?? 0),
        0,
    ),
);

function changeCount(studentId: number, step: number) {
  const next = (countPerStudent.value[studentId] ?? 0) + step;
  if (next >= 0 && next <= MAX_PER_STUDENT) {
    countPerStudent.value[studentId] = next;
  }
}

const selectedTemplate = computed(() =>
    templates.value.find((t) => t.id === selectedTemplateId.value),
);

const diskMin = computed(() =>
    selectedTemplate.value?.size ? Math.max(10, bytesToGb(selectedTemplate.value.size)) : 10,
);

const diskOk = computed(
    () => diskSize.value >= diskMin.value && diskSize.value <= DISK_MAX,
);

watch(diskMin, () => {
  if (diskSize.value < diskMin.value) diskSize.value = diskMin.value;
});

const canCreate = computed(
    () =>
        !loading.value &&
        !loadError.value &&
        !creating.value &&
        !!selectedTypeId.value &&
        diskOk.value &&
        totalNew.value > 0,
);

function openCreateDialog() {
  onlyForStudentId.value = null;
  createError.value = "";
  students.value.forEach((s) => {
    countPerStudent.value[s.studentId] = 1;
  });
  createDialog.value?.showModal();
}

function openCreateForStudent(studentId: number) {
  onlyForStudentId.value = studentId;
  createError.value = "";
  countPerStudent.value = { [studentId]: 1 };
  createDialog.value?.showModal();
}

function closeCreateDialog() {
  createDialog.value?.close();
}

function freeName(base: string, taken: Set<string>) {
  let name = base;
  let number = 2;
  while (taken.has(name)) {
    name = `${base}-${number}`;
    number++;
  }
  taken.add(name);
  return name;
}

async function createVms() {
  if (!canCreate.value || !currentModule.value) return;

  createError.value = "";
  creating.value = true;

  const taken = new Set(serverVms.value.map((v) => v.name));

  try {
    for (const student of targetStudents.value) {
      if (student.userId === null) continue;

      const lastName = (student.name.split(" ").pop() ?? "").toLowerCase();
      const base = `${props.moduleName}-${props.className}-${lastName}`.toLowerCase();
      const count = countPerStudent.value[student.studentId] ?? 0;

      for (let i = 0; i < count; i++) {
        await createVm({
          targetUserId: student.userId,
          targetModuleId: currentModule.value.moduleId,
          name: freeName(base, taken),
          templateId: selectedTemplateId.value,
          instanceTypeId: selectedTypeId.value,
          diskSize: diskSize.value,
        });
      }
    }

    await refreshVms();
    closeCreateDialog();
  } catch (error) {
    createError.value = (error as Error).message;
  } finally {
    creating.value = false;
  }
}

async function vmAction(vm: ApiVm, action: "start" | "stop" | "reset" | "delete") {
  if (action === "reset" && !confirm(`${vm.name} wirklich zurücksetzen? Alle Daten auf der VM gehen verloren.`)) {
    return;
  }

  if (action === "delete" && !confirm(`${vm.name} wirklich löschen? Das lässt sich nicht rückgängig machen.`)) {
    return;
  }

  busyVm.value = vm.uuid;
  failedVm.value = "";
  vmMessage.value[vm.uuid] = "";

  try {
    if (action === "start") {
      await startVm(vm.uuid);
    } else if (action === "stop") {
      await stopVm(vm.uuid);
    } else if (action === "reset") {
      await resetVm(vm.uuid);
    } else {
      await deleteVm(vm.uuid);
    }

    await refreshVms();
  } catch (error) {
    vmMessage.value[vm.uuid] = (error as Error).message;
    failedVm.value = vm.uuid;
  } finally {
    busyVm.value = "";
  }
}

let pollTimer: ReturnType<typeof setInterval> | undefined;

async function refreshVms() {
  try {
    serverVms.value = await getVmList();
  } catch (error) {
    loadError.value = (error as Error).message;
    return;
  }

  const pending = serverVms.value.some(
      (v) => v.state === "starting" || v.state === "stopping",
  );

  if (pending && !pollTimer) {
    pollTimer = setInterval(refreshVms, 5000);
  } else if (!pending && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

onUnmounted(() => clearInterval(pollTimer));

function goBack() {
  router.push("/overview");
}
function openDeleteDialog() {
  deleteError.value = "";
  confirmDialog.value?.showModal();
}

function closeDeleteDialog() {
  confirmDialog.value?.close();
}

async function deleteCurrentClass() {
  deleteError.value = "";
  deleting.value = true;

  try {
    await deleteClass(props.className);
    closeDeleteDialog();
    router.push("/overview");
  } catch (error) {
    deleteError.value = (error as Error).message;
  } finally {
    deleting.value = false;
  }
}

</script>

<template>
  <main class="page">
    <div class="top">
      <button class="back" @click="goBack" title="Zurück">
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
      <span class="class-code">{{ moduleName }} / {{ className }}</span>
      <span class="module-text" v-if="currentModule">
        {{ currentModule.description }}
      </span>
      <button class="btn btn-delete" @click="openDeleteDialog">
        Klasse löschen
      </button>
    </div>

    <p class="subtitle">
      {{ students.length }} Lernende
    </p>

    <div class="actions">
      <button class="btn btn-primary" @click="openCreateDialog">VMs erstellen</button>
    </div>

    <p v-if="loadError" class="error">{{ loadError }}</p>

    <details
        v-for="student in students"
        :key="student.studentId"
        class="student"
    >
      <summary class="student-head">
        <span class="student-name">{{ student.name }}</span>
        <span class="counter">{{ vmCountText(student.studentId) }}</span>
        <button
            class="btn btn-primary btn-small"
            :disabled="!student.registered"
            :title="student.registered ? '' : 'Hat sich noch nicht registriert'"
            @click.prevent="openCreateForStudent(student.studentId)"
        >
          VM erstellen
        </button>
        <svg
            class="arrow"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>

      <div class="student-body">
        <div
            v-for="vm in vmsOf(student.studentId)"
            :key="vm.uuid"
            class="vm-row"
        >
          <router-link :to="'/vm/' + vm.uuid" class="vm-info">
            <div class="vm-head">
              <span class="vm-name">{{ vm.name }}</span>
              <span class="state" :class="vm.state">{{ stateText(vm.state) }}</span>
            </div>

            <div class="vm-ip">{{ vm.publicIp ?? "noch keine IP" }}</div>

            <div class="values">
              <div v-for="value in vmSpecs(vm)" :key="value.name" class="value">
                <span class="value-label">{{ value.name }}</span>
                <span>{{ value.text }}</span>
              </div>
            </div>

            <span
                v-if="vmMessage[vm.uuid]"
                class="vm-message"
                :class="{ error: failedVm === vm.uuid }"
            >
              {{ vmMessage[vm.uuid] }}
            </span>
          </router-link>
          <div class="vm-buttons">
            <button
                class="btn btn-small"
                :disabled="busyVm === vm.uuid || vm.state === 'running' || vm.state === 'starting'"
                @click="vmAction(vm, 'start')"
            >
              Starten
            </button>
            <button
                class="btn btn-small"
                :disabled="busyVm === vm.uuid || vm.state === 'stopped' || vm.state === 'stopping'"
                @click="vmAction(vm, 'stop')"
            >
              Stoppen
            </button>
            <button
                class="btn btn-small"
                :disabled="busyVm === vm.uuid"
                @click="vmAction(vm, 'reset')"
            >
              Zurücksetzen
            </button>
            <button
                class="btn btn-small btn-delete-vm"
                :disabled="busyVm === vm.uuid"
                @click="vmAction(vm, 'delete')"
            >
              Löschen
            </button>
          </div>
        </div>

        <p v-if="vmsOf(student.studentId).length === 0" class="empty">
          Dieser Schüler hat in diesem Modul noch keine VM.
        </p>
      </div>
    </details>

    <p v-if="!loadError && students.length === 0" class="empty">
      In dieser Klasse sind noch keine Schüler.
    </p>

    <dialog ref="createDialog" class="dialog">
      <h3 v-if="onlyForStudentId === null">VMs erstellen</h3>
      <h3 v-else>VM erstellen für {{ targetStudents[0]?.name }}</h3>

      <p v-if="loadError" class="error">{{ loadError }}</p>
      <p v-else-if="loading" class="dialog-text">Lade Grössen und Templates …</p>
      <p v-else-if="instanceTypes.length === 0" class="error">
        Der Cloud-Provider liefert gerade keine Grössen zurück.
      </p>

      <template v-else>
        <div class="fields">
          <label class="field field-wide">
            Grösse
            <select v-model="selectedTypeId">
              <option v-for="t in instanceTypes" :key="t.id" :value="t.id">
                {{ typeLabel(t) }}
              </option>
            </select>
          </label>
          <label class="field">
            Template
            <select v-model="selectedTemplateId">
              <option v-for="t in templates" :key="t.id" :value="t.id">
                {{ t.name }}
              </option>
            </select>
          </label>
          <label class="field">
            Disk in GB
            <input
                v-model.number="diskSize"
                type="number"
                :min="diskMin"
                :max="DISK_MAX"
            />
          </label>
        </div>
        <p v-if="!diskOk" class="error">
          Die Disk muss zwischen {{ diskMin }} und {{ DISK_MAX }} GB sein.
        </p>

        <template v-if="onlyForStudentId === null">
          <hr class="divider" />

          <div class="student-counts">
            <div
                v-for="student in students"
                :key="student.studentId"
                class="count-row"
            >
              <span class="count-name">{{ student.name }}</span>

              <span class="count-field">
                <button
                    class="step"
                    type="button"
                    :disabled="(countPerStudent[student.studentId] ?? 0) === 0"
                    @click="changeCount(student.studentId, -1)"
                >
                  −
                </button>
                <span class="count-value">{{ countPerStudent[student.studentId] ?? 0 }}</span>
                <button
                    class="step"
                    type="button"
                    :disabled="(countPerStudent[student.studentId] ?? 0) >= MAX_PER_STUDENT"
                    @click="changeCount(student.studentId, 1)"
                >
                  +
                </button>
              </span>
            </div>

            <div class="count-total">
              <span>Total</span>
              <span class="total-value">{{ totalNew }}</span>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="count-single">
            <span>Anzahl VMs</span>
            <span class="count-field">
              <button
                  class="step"
                  type="button"
                  :disabled="(countPerStudent[onlyForStudentId] ?? 0) === 0"
                  @click="changeCount(onlyForStudentId, -1)"
              >
                −
              </button>
              <span class="count-value">{{ countPerStudent[onlyForStudentId] ?? 0 }}</span>
              <button
                  class="step"
                  type="button"
                  :disabled="(countPerStudent[onlyForStudentId] ?? 0) >= MAX_PER_STUDENT"
                  @click="changeCount(onlyForStudentId, 1)"
              >
                +
              </button>
            </span>
          </div>
        </template>

        <p v-if="createError" class="error">{{ createError }}</p>
      </template>

      <div class="dialog-footer">
        <button class="btn" :disabled="creating" @click="closeCreateDialog">
          Abbrechen
        </button>
        <button class="btn btn-primary" :disabled="!canCreate" @click="createVms">
          {{ creating ? "Wird erstellt …" : "Erstellen" }}
        </button>
      </div>
    </dialog>
    <dialog ref="confirmDialog" class="dialog">
      <h3>Klasse löschen</h3>
      <p class="dialog-text">
        Soll die Klasse „{{ className }}“ wirklich gelöscht werden?
        Das lässt sich nicht rückgängig machen.
      </p>

      <p v-if="deleteError" class="error">{{ deleteError }}</p>

      <div class="dialog-footer">
        <button class="btn" :disabled="deleting" @click="closeDeleteDialog">
          Abbrechen
        </button>
        <button class="btn btn-danger" :disabled="deleting" @click="deleteCurrentClass">
          {{ deleting ? "Wird gelöscht …" : "Löschen" }}
        </button>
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
  gap: 12px;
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

.class-code {
  font-weight: 600;
}

.module-text {
  color: var(--text-muted);
}

.subtitle {
  margin: 12px 0 16px;
  color: var(--text-muted);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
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

.btn:hover:not(:disabled) {
  background-color: var(--surface-2);
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.btn-primary {
  color: var(--on-primary);
  background-color: var(--primary);
  border-color: var(--primary);
}

.btn-primary:hover:not(:disabled) {
  background-color: var(--primary-hover);
}

.btn-small {
  height: 28px;
  padding: 0 10px;
  font-size: 13px;
}

.student {
  margin-bottom: 12px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  interpolate-size: allow-keywords;
}

.student-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  cursor: pointer;
  user-select: none;
  list-style: none;
}

.student-head::-webkit-details-marker {
  display: none;
}

.student-name {
  font-weight: 600;
}

.counter {
  margin-left: auto;
  font-size: 13px;
  color: var(--text-muted);
}

.arrow {
  color: var(--text-muted);
}

.student[open] .arrow {
  transform: rotate(180deg);
}

.student-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-top: 1px solid var(--border);
}

.student::details-content {
  block-size: 0;
  overflow: hidden;
  transition:
      block-size 0.3s ease,
      content-visibility 0.3s allow-discrete;
}

.student[open]::details-content {
  block-size: auto;
}
.vm-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 12px;
  font-size: 14px;
  background-color: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.vm-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  color: inherit;
  text-decoration: none;
}

.vm-row:hover {
  border-color: var(--primary);
}

.vm-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.vm-name {
  font-family: Consolas, "Courier New", monospace;
  font-weight: 600;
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

.vm-ip {
  margin-top: 4px;
  font-size: 14px;
  color: var(--text-muted);
}

.values {
  margin-top: 6px;
}

.value {
  display: flex;
  gap: 8px;
  font-size: 13px;
}

.value-label {
  width: 32px;
  color: var(--text-muted);
}

.vm-message {
  margin-top: 6px;
  font-size: 12px;
  color: var(--success);
}

.vm-message.error {
  color: var(--danger);
}

.vm-buttons {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.vm-buttons .btn {
  min-width: 120px;
}

.btn-delete-vm:hover:not(:disabled) {
  color: var(--danger);
  border-color: var(--danger);
  background-color: var(--surface);
}

.empty {
  margin: 0;
  color: var(--text-muted);
}

.error {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--danger);
}

.dialog {
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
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
  margin: 0 0 8px;
  font-size: 18px;
}

.dialog-text {
  margin: 0 0 12px;
  font-size: 14px;
  color: var(--text-muted);
}

.fields {
  display: grid;
  grid-template-columns: 1fr 110px;
  gap: 12px;
}

.field-wide {
  grid-column: 1 / -1;
}

.field select,
.field input {
  width: 100%;
  height: 32px;
  padding: 0 8px;
  font-family: inherit;
  font-size: 14px;
  color: var(--text);
  background-color: var(--surface-2);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
}

.divider {
  margin: 20px 0 0;
  border: 0;
  border-top: 1px solid var(--border);
}

.student-counts {
  margin-top: 14px;
}

.count-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  font-size: 14px;
}

.count-row + .count-row {
  border-top: 1px solid var(--border);
}

.count-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.count-single {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
  font-size: 14px;
}

.count-field {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.count-value {
  width: 32px;
  text-align: center;
}

.step {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  font-family: inherit;
  font-size: 16px;
  line-height: 1;
  color: var(--text-muted);
  background: none;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}

.step:hover:not(:disabled) {
  color: var(--text);
  background-color: var(--surface-2);
}

.step:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.count-total {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding-top: 10px;
  margin-top: 4px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--text-muted);
}

.total-value {
  width: 84px;
  text-align: center;
  font-weight: 600;
  color: var(--text);
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}

@media (max-width: 600px) {
  .top {
    flex-wrap: wrap;
  }

  .vm-row {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (prefers-reduced-motion: reduce) {
  .student::details-content {
    transition: none;
  }
}

.btn-delete {
  margin-left: auto;
}

.btn-delete:hover:not(:disabled) {
  color: var(--danger);
  border-color: var(--danger);
  background-color: var(--surface);
}

.btn-danger {
  color: var(--on-primary);
  background-color: var(--danger);
  border-color: var(--danger);
}

.btn-danger:hover:not(:disabled) {
  opacity: 0.85;
}
</style>