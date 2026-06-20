import { PrismaClient, EmployeeRole } from '@prisma/client';

const prisma = new PrismaClient();

export class Employee {
    id?: number;
    companyId: number;
    name: string;
    email: string;
    role: EmployeeRole;
    isActive: boolean;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.companyId = data.companyId;
        this.name = data.name;
        this.email = data.email;
        this.role = data.role;
        this.isActive = data.isActive !== undefined ? data.isActive : true;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const employeeData: any = {
            companyId: this.companyId,
            name: this.name,
            email: this.email,
            role: this.role,
            isActive: this.isActive
        };

        if (this.id) {
            // Update existing employee
            return await prisma.employee.update({
                where: { id: this.id },
                data: employeeData
            });
        } else {
            // Create new employee
            return await prisma.employee.create({
                data: employeeData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false): Promise<Employee | null> {
        const data = await prisma.employee.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            }
        });
        if (!data) return null;
        return new Employee(data);
    }

    static async findByCompany(companyId: number, includeDeleted: boolean = false): Promise<Employee[]> {
        const employees = await prisma.employee.findMany({
            where: {
                companyId,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            orderBy: { name: 'asc' }
        });
        return employees.map(e => new Employee(e));
    }

    static async findByEmail(companyId: number, email: string): Promise<Employee | null> {
        const data = await prisma.employee.findUnique({
            where: { 
                companyId_email: { companyId, email },
                deletedAt: null
            }
        });
        if (!data) return null;
        return new Employee(data);
    }

    async deactivate(): Promise<void> {
        if (!this.id) throw new Error('Cannot deactivate unsaved employee');
        await prisma.employee.update({
            where: { id: this.id },
            data: { isActive: false }
        });
        this.isActive = false;
    }

    async activate(): Promise<void> {
        if (!this.id) throw new Error('Cannot activate unsaved employee');
        await prisma.employee.update({
            where: { id: this.id },
            data: { isActive: true }
        });
        this.isActive = true;
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved employee');
        await prisma.employee.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }
}
