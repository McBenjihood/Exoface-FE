import { authHeader, getToken } from "./auth";

export type Role = "teacher" | "student" | "admin";

export interface User {
    userId: number;
    role: Role;
    email: string;
}

interface JwtPayload {
    sub: string;
    email: string;
    role: Role;
    exp: number;
    iss: string;
}

function base64UrlDecode(input: string): string {
    const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=");
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

export function decodeToken(token: string): JwtPayload {
    const part = token.split(".")[1];
    if (!part) throw new Error("Ungültiger Token");
    return JSON.parse(base64UrlDecode(part)) as JwtPayload;
}

async function request(path: string, init: RequestInit = {}) {
    const res = await fetch(`/api${path}`, {
        ...init,
        headers: {
            "Content-Type": "application/json",
            ...authHeader(),
            ...(init.headers ?? {}),
        },
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
        if (res.status === 401 && getToken()) {
            throw new Error("Deine Sitzung ist abgelaufen. Bitte melde dich neu an.");
        }
        if (res.status === 403) {
            throw new Error("Dafür fehlen dir die Berechtigungen.");
        }
        throw new Error(data.error ?? data.message ?? `Fehler ${res.status}`);
    }

    return data;
}

//auth

export async function login(
    email: string,
    password: string,
): Promise<{ user: User; token: string }> {
    const data = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password: password,
        }),
    });

    const token: string = data.token;
    const payload = decodeToken(token);

    const user: User = {
        userId: Number(payload.sub),
        role: payload.role,
        email: payload.email,
    };

    return { user, token };
}

export async function sendResetCode(email: string) {
    await request("/auth/init-register", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
}

export async function setNewPassword(
    email: string,
    otp: string,
    password: string,
): Promise<string> {
    const data = await request("/auth/verify-register", {
        method: "POST",
        body: JSON.stringify({
            email: email.trim().toLowerCase(),
            otp,
            password,
        }),
    });

    if (!data?.token || typeof data.token !== "string") {
        throw new Error("Kein gültiger Token");
    }

    return data.token;
}

//vms

export interface ApiInstanceType {
    id: string;
    family: string;
    size: string;
    cpus: number;
    memory: number;
}

export interface ApiTemplate {
    id: string;
    name: string;
    family?: string;
    description?: string;
    size?: number;
}

export interface CreatedVm {
    uuid: string;
    name: string;
    userId: number;
}

export interface ApiVm {
    uuid: string;
    name: string;
    state: string;
    publicIp: string | null;
    diskSize: number;
    instanceType: {
        id?: string;
        family?: string;
        size?: string;
        cpus?: number;
        memory?: number;
    };
    template: {
        id?: string;
        name?: string;
        family?: string;
        description?: string;
    };
    student: {
        userId: number;
        name: string;
        surname: string;
        email: string;
    };
    module?: {
        moduleId: number;
        shortcut: string;
        description: string;
    } | null;
}

export interface ApiStudent {
    userId: number | null;
    name: string;
    surname: string;
    email: string;
    registriert: boolean;
}

export async function getInstanceTypes(): Promise<ApiInstanceType[]> {
    const data = await request("/exoscale/types");
    return data.instanceTypes ?? [];
}

export async function getTemplates(): Promise<ApiTemplate[]> {
    const data = await request("/exoscale/templates");
    return data.templates ?? [];
}

export async function getVmList(): Promise<ApiVm[]> {
    const data = await request("/exoscale/vms");
    return data.vms ?? [];
}

export async function getStudents(className: string): Promise<ApiStudent[]> {
    const data = await request(`/class/${encodeURIComponent(className)}/students`);
    return data.data ?? [];
}

export async function createVm(params: {
    targetUserId: number;
    targetModuleId: number;
    name: string;
    templateId: string;
    instanceTypeId: string;
    diskSize?: number;
}): Promise<CreatedVm> {
    const data = await request("/exoscale/create", {
        method: "POST",
        body: JSON.stringify(params),
    });
    return data.vm as CreatedVm;
}

export async function startVm(uuid: string) {
    await request(`/exoscale/${uuid}/start`, { method: "PUT" });
}

export async function stopVm(uuid: string) {
    await request(`/exoscale/${uuid}/stop`, { method: "PUT" });
}

export async function resetVm(uuid: string) {
    await request("/exoscale/reset", {
        method: "POST",
        body: JSON.stringify({ id: uuid }),
    });
}

export async function deleteVm(uuid: string) {
    await request(`/exoscale/${uuid}/delete`, { method: "DELETE" });
}

export function bytesToGb(bytes: number): number {
    return Math.round(bytes / 1024 ** 3);
}

export function typeLabel(t: ApiInstanceType): string {
    const gb = t.memory / 1024 ** 3;
    const ram = gb < 1 ? `${Math.round(gb * 1024)} MB` : `${gb} GB`;
    return `${t.family} ${t.size} · ${t.cpus} ${t.cpus === 1 ? "Core" : "Cores"} · ${ram} RAM`;
}

//modules and classes

export interface ApiModule {
    moduleId: number;
    shortcut: string;
    description: string;
    classNames?: string[];
}

export interface ApiClass {
    name: string;
}

export async function getModules(): Promise<ApiModule[]> {
    const data = await request("/module/showmodules");
    return data.data ?? [];
}

export async function getClasses(): Promise<ApiClass[]> {
    const data = await request("/class/showclasses");
    return data.data ?? [];
}

export async function addModule(shortcut: string, description = "") {
    await request("/module/addmodule", {
        method: "POST",
        body: JSON.stringify({ shortcut, description }),
    });
}

export async function deleteClass(className: string) {
    await request("/class/deleteclasses", {
        method: "DELETE",
        body: JSON.stringify({ classname: className }),
    });
}

export async function setModuleClasses(moduleId: number, classes: string[]) {
    await request("/class/updateclassmodule", {
        method: "PUT",
        body: JSON.stringify({ moduleId, classNames: classes }),
    });
}