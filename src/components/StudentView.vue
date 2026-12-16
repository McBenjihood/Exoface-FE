<script setup lang="ts">
import { computed } from "vue";
import { getUser } from "../auth";
import { vms } from "../mockData";
import { countRunningVms } from "../vmValues";
import VmCard from "./VmCard.vue";

const user = getUser();

const modules = [
  { moduleId: 1, abbreviation: "M111", description: "Netzwerke und Serverinfrastruktur" },
  { moduleId: 2, abbreviation: "M183", description: "Applikationssicherheit implementieren" },
  { moduleId: 3, abbreviation: "M306", description: "IT-Projekte abwickeln" },
];

const classModules = [
  { moduleId: 1, classId: 1 },
  { moduleId: 1, classId: 2 },
  { moduleId: 2, classId: 1 },
  { moduleId: 3, classId: 1 },
];

const students = [
  { studentId: 104, name: "Jan Huppertz", email: "jan.huppertz@sluz.ch", classId: 1 },
];

const currentStudent = computed(() =>
    students.find((s) => s.email === user?.email),
);

const myModules = computed(() => {
  const student = currentStudent.value;
  if (!student) return [];

  const myModuleIds = classModules
      .filter((cm) => cm.classId === student.classId)
      .map((cm) => cm.moduleId);

  return modules
      .filter((m) => myModuleIds.includes(m.moduleId))
      .map((m) => ({
        ...m,
        vms: vms.filter((v) => v.moduleID === m.moduleId && v.studentID === student.studentId),
      }));
});

const myVms = computed(() =>
    vms.filter((v) => v.studentID === currentStudent.value?.studentId),
);

function vmCountText(count: number, running: number) {
  if (count === 0) return "keine VM";
  return `${running} von ${count} laufen`;
}
</script>

<template>
  <main class="page">
    <h1>Meine Module</h1>
    <p class="subtitle">
      {{ countRunningVms(myVms) }} von {{ myVms.length }} VMs laufen gerade.
    </p>

    <details
        v-for="(modul, index) in myModules"
        :key="modul.moduleId"
        class="module"
        :open="index === 0"
    >
      <summary class="module-head">
        <span class="module-code">{{ modul.abbreviation }}</span>
        <span class="module-text">{{ modul.description }}</span>
        <span class="counter">
          {{ vmCountText(modul.vms.length, countRunningVms(modul.vms)) }}
        </span>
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

      <div class="module-body">
        <VmCard v-for="vm in modul.vms" :key="vm.vmID" :vm="vm" />

        <p v-if="modul.vms.length === 0" class="empty">
          Die Lehrperson hat für dieses Modul noch keine VM erstellt.
        </p>
      </div>
    </details>

    <p v-if="myModules.length === 0" class="empty">
      Du bist noch in keinem Modul eingetragen.
    </p>
  </main>
</template>

<style scoped>
.page {
  max-width: 860px;
  margin: 0 auto;
  padding: 32px 20px;
}

h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
}

.subtitle {
  margin: 6px 0 24px;
  color: var(--text-muted);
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
  cursor: pointer;
  user-select: none;
  list-style: none;
}

.module-head::-webkit-details-marker {
  display: none;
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

.counter {
  margin-left: auto;
  font-size: 13px;
  color: var(--text-muted);
}

.arrow {
  color: var(--text-muted);
}

.module[open] .arrow {
  transform: rotate(180deg);
}

.module-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-top: 1px solid var(--border);
}

.empty {
  margin: 0;
  color: var(--text-muted);
}

@media (max-width: 600px) {
  .module-text {
    display: none;
  }
}
</style>