import type { Vm } from "./mockData";
import { instanceTypes } from "./instanceTypes";

function limitOf(value: string) {
    return (value.split("/")[1] ?? value).trim();
}

export function vmValues(vm: Vm) {
    const type = instanceTypes.find((t) => t.name === vm.instanceType);

    return [
        { name: "CPU", text: type ? `${type.cpu} ${type.cpu === 1 ? "Core" : "Cores"}` : "–" },
        { name: "RAM", text: limitOf(vm.ram) },
        { name: "Disk", text: limitOf(vm.storage) },
    ];
}

export function countRunningVms(list: Vm[]) {
    return list.filter((v) => v.status === "active").length;
}