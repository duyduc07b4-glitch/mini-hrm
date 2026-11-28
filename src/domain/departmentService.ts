// Nghiệp vụ phòng ban: CRUD + số nhân viên thuộc phòng (luật 20–23).
import { BaseService } from "./baseService.js";
import type { HrmRepository } from "./ports.js";
import { DomainError, notFound, validationError } from "./errors.js";
import type { Department, HrmState } from "./types.js";
import { isBlank } from "./validation.js";

export interface DepartmentInput {
  name?: string;
  description?: string;
  managerName?: string;
}

export interface DepartmentView extends Department {
  headcount: number;
}

export function countInDepartment(state: HrmState, departmentId: string): number {
  return state.employees.filter((e) => e.departmentId === departmentId).length;
}

export function toDepartmentView(
  state: HrmState,
  department: Department,
): DepartmentView {
  return { ...department, headcount: countInDepartment(state, department.id) };
}

export class DepartmentService extends BaseService {
  constructor(repo: HrmRepository) {
    super(repo);
  }

  async list(): Promise<DepartmentView[]> {
    const state = await this.load();
    return state.departments.map((d) => toDepartmentView(state, d));
  }

  async create(input: DepartmentInput): Promise<DepartmentView> {
    const state = await this.load();
    if (isBlank(input.name)) {
      throw validationError({ name: "Tên phòng ban là bắt buộc" });
    }
    state.counters.department += 1;
    const code = `PB${String(state.counters.department).padStart(2, "0")}`;
    const department: Department = {
      id: code,
      code,
      name: (input.name ?? "").trim(),
      description: input.description ?? "",
      managerName: input.managerName ?? "",
    };
    state.departments.push(department);
    await this.save(state);
    return toDepartmentView(state, department);
  }

  async update(id: string, input: DepartmentInput): Promise<DepartmentView> {
    const state = await this.load();
    const department = state.departments.find((d) => d.id === id);
    if (!department) {
      throw notFound("phòng ban");
    }
    if (input.name !== undefined && isBlank(input.name)) {
      throw validationError({ name: "Tên phòng ban là bắt buộc" });
    }
    department.name = input.name?.trim() ?? department.name;
    department.description = input.description ?? department.description;
    department.managerName = input.managerName ?? department.managerName;
    await this.save(state);
    return toDepartmentView(state, department);
  }

  async remove(id: string): Promise<void> {
    const state = await this.load();
    const index = state.departments.findIndex((d) => d.id === id);
    if (index < 0) {
      throw notFound("phòng ban");
    }
    if (countInDepartment(state, id) > 0) {
      throw new DomainError(
        "DEPARTMENT_NOT_EMPTY",
        "Phòng ban còn nhân viên, không thể xóa",
      );
    }
    state.departments.splice(index, 1);
    await this.save(state);
  }
}
