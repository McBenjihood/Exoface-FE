export interface InstanceType {
    name: string;
    ram: number;
    cpu: number;
    diskMin: number;
    diskMax: number;
    price: number;
}

export const instanceTypes: InstanceType[] = [
    { name: "Micro", ram: 0.5, cpu: 1, diskMin: 10, diskMax: 200, price: 0.00729 },
    { name: "Tiny", ram: 1, cpu: 1, diskMin: 10, diskMax: 400, price: 0.01458 },
    { name: "Small", ram: 2, cpu: 2, diskMin: 10, diskMax: 400, price: 0.02333 },
    { name: "Medium", ram: 4, cpu: 2, diskMin: 10, diskMax: 400, price: 0.04666 },
    { name: "Large", ram: 8, cpu: 4, diskMin: 10, diskMax: 400, price: 0.09333 },
    { name: "Extra-Large", ram: 16, cpu: 4, diskMin: 10, diskMax: 800, price: 0.18667 },
    { name: "Huge", ram: 32, cpu: 8, diskMin: 10, diskMax: 800, price: 0.37334 },
    { name: "Mega", ram: 64, cpu: 12, diskMin: 10, diskMax: 800, price: 0.74667 },
    { name: "Titan", ram: 128, cpu: 16, diskMin: 10, diskMax: 1600, price: 1.49333 },
    { name: "Jumbo", ram: 225, cpu: 24, diskMin: 10, diskMax: 1600, price: 2.24 },
];

export interface Template {
    name: string;
    diskMin: number;
}

export const templates: Template[] = [
    { name: "Ubuntu 24.04 LTS", diskMin: 10 },
    { name: "Ubuntu 22.04 LTS", diskMin: 10 },
    { name: "Debian 12", diskMin: 10 },
    { name: "Rocky Linux 9", diskMin: 10 },
    { name: "Windows Server 2022", diskMin: 50 },
];