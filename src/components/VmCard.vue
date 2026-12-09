<script setup lang="ts">
import { computed } from "vue";
import { vms, type Vm } from "../mockData";
import { vmValues } from "../vmValues";

const props = defineProps<{
  vm: Vm;
  deletable?: boolean;
}>();

const values = computed(() => vmValues(props.vm));

function startStopVm() {
  props.vm.status = props.vm.status === "active" ? "inactive" : "active";
}

function resetVm() {
  console.log("Reset:", props.vm.name);
}

function deleteVm() {
  const index = vms.findIndex((v) => v.vmID === props.vm.vmID);
  if (index !== -1) {
    vms.splice(index, 1);
  }
}
</script>

<template>
  <div class="vm">
    <router-link :to="'/vm/' + vm.vmID" class="vm-link">
      <div class="vm-head">
        <span class="vm-name">{{ vm.name }}</span>
        <span class="status" :class="vm.status">
          {{ vm.status === "active" ? "läuft" : "gestoppt" }}
        </span>
      </div>
      <div class="vm-ip">{{ vm.ip }}</div>

      <div class="values">
        <div v-for="value in values" :key="value.name" class="value">
          <span class="value-label">{{ value.name }}</span>
          <span>{{ value.text }}</span>
        </div>
      </div>
    </router-link>

    <div class="vm-buttons">
      <button @click="startStopVm">
        {{ vm.status === "active" ? "Stoppen" : "Starten" }}
      </button>
      <button @click="resetVm">Zurücksetzen</button>
      <button v-if="deletable" class="delete" @click="deleteVm">Löschen</button>
    </div>
  </div>
</template>

<style scoped>
.vm {
  display: flex;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.vm:hover {
  border-color: var(--primary);
  background-color: var(--primary-soft);
}

.vm-link {
  flex: 1;
  color: inherit;
  text-decoration: none;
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

.status {
  font-size: 13px;
}

.status.active {
  color: var(--success);
}

.status.inactive {
  color: var(--text-muted);
}

.vm-ip {
  margin-top: 4px;
  font-size: 14px;
  color: var(--text-muted);
}

.value {
  display: flex;
  gap: 6px;
  font-size: 13px;
}

.value-label {
  color: var(--text-muted);
}

.vm-buttons {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vm-buttons button {
  min-width: 120px;
  height: 32px;
  padding: 0 12px;
  font-family: inherit;
  font-size: 14px;
  color: var(--text);
  background-color: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  cursor: pointer;
}

.vm-buttons button:hover {
  background-color: var(--surface-2);
}

.vm-buttons .delete:hover {
  color: var(--danger);
  border-color: var(--danger);
}

@media (max-width: 600px) {
  .vm {
    flex-direction: column;
  }

  .vm-buttons {
    flex-direction: row;
  }

  .vm-buttons button {
    min-width: 0;
    flex: 1;
  }
}
</style>