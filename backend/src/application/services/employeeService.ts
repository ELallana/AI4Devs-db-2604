import { Employee } from '../../domain/models/Employee';
import { PrismaClient, EmployeeRole } from '@prisma/client';
import { NotFoundError, ConflictError, ValidationError } from '../../middleware/errorHandler';
import { validateEmail, validateEnum } from '../validator';

const prisma = new PrismaClient();

interface CreateEmployeeData {
    companyId: number;
    name: string;
    email: string;
    role: EmployeeRole;
    isActive?: boolean;
}

/**
 * Create a new employee
 */
export const createEmployee = async (data: CreateEmployeeData): Promise<Employee> => {
    // Validate required fields
    if (!data.name || data.name.trim().length === 0) {
        throw new ValidationError('Employee name is required');
    }
    if (data.name.length > 255) {
        throw new ValidationError('Employee name must be 255 characters or less');
    }

    // Validate email
    validateEmail(data.email);

    // Validate role enum
    validateEnum(data.role, EmployeeRole, 'role');

    // Check if company exists
    const company = await prisma.company.findUnique({
        where: { id: data.companyId, deletedAt: null }
    });
    if (!company) {
        throw new NotFoundError('Company not found');
    }

    // Check if email already exists for this company
    const existing = await Employee.findByEmail(data.companyId, data.email);
    if (existing) {
        throw new ConflictError('An employee with this email already exists in this company');
    }

    const employee = new Employee(data);
    const result = await employee.save();
    return new Employee(result);
};

/**
 * Get employee by ID
 */
export const getEmployeeById = async (id: number, includeDeleted: boolean = false): Promise<Employee> => {
    const employee = await Employee.findOne(id, includeDeleted);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }
    return employee;
};

/**
 * Get all employees for a company
 */
export const getEmployeesByCompany = async (
    companyId: number,
    filters?: { isActive?: boolean; role?: EmployeeRole },
    includeDeleted: boolean = false
): Promise<Employee[]> => {
    const where: any = {
        companyId,
        ...(includeDeleted ? {} : { deletedAt: null })
    };

    if (filters?.isActive !== undefined) {
        where.isActive = filters.isActive;
    }

    if (filters?.role) {
        where.role = filters.role;
    }

    const employees = await prisma.employee.findMany({
        where,
        orderBy: { name: 'asc' }
    });

    return employees.map(e => new Employee(e));
};

/**
 * Update employee
 */
export const updateEmployee = async (
    id: number,
    data: { name?: string; email?: string; role?: EmployeeRole; isActive?: boolean }
): Promise<Employee> => {
    const employee = await Employee.findOne(id, false);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }

    // Update fields if provided
    if (data.name !== undefined) {
        if (data.name.trim().length === 0) {
            throw new ValidationError('Employee name cannot be empty');
        }
        if (data.name.length > 255) {
            throw new ValidationError('Employee name must be 255 characters or less');
        }
        employee.name = data.name;
    }

    if (data.email !== undefined) {
        validateEmail(data.email);
        
        // Check if new email already exists for this company (excluding current employee)
        const existing = await prisma.employee.findFirst({
            where: {
                companyId: employee.companyId,
                email: data.email,
                id: { not: id },
                deletedAt: null
            }
        });
        if (existing) {
            throw new ConflictError('An employee with this email already exists in this company');
        }
        
        employee.email = data.email;
    }

    if (data.role !== undefined) {
        validateEnum(data.role, EmployeeRole, 'role');
        employee.role = data.role;
    }

    if (data.isActive !== undefined) {
        employee.isActive = data.isActive;
    }

    const result = await employee.save();
    return new Employee(result);
};

/**
 * Deactivate employee (set isActive to false)
 */
export const deactivateEmployee = async (id: number): Promise<void> => {
    const employee = await Employee.findOne(id, false);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }

    await employee.deactivate();
};

/**
 * Activate employee (set isActive to true)
 */
export const activateEmployee = async (id: number): Promise<void> => {
    const employee = await Employee.findOne(id, false);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }

    await employee.activate();
};

/**
 * Soft delete employee
 */
export const softDeleteEmployee = async (id: number): Promise<void> => {
    const employee = await Employee.findOne(id, false);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }

    await employee.softDelete();
};

/**
 * Check if email is unique within a company
 */
export const validateUniqueEmailInCompany = async (
    companyId: number,
    email: string,
    excludeEmployeeId?: number
): Promise<boolean> => {
    const where: any = {
        companyId,
        email,
        deletedAt: null
    };

    if (excludeEmployeeId) {
        where.id = { not: excludeEmployeeId };
    }

    const existing = await prisma.employee.findFirst({ where });
    return !existing;
};

/**
 * Get employee's interview schedule for a date range
 */
export const getEmployeeSchedule = async (
    employeeId: number,
    startDate: Date,
    endDate: Date
) => {
    const employee = await Employee.findOne(employeeId, false);
    if (!employee) {
        throw new NotFoundError('Employee not found');
    }

    const interviews = await prisma.interview.findMany({
        where: {
            employeeId,
            interviewDate: {
                gte: startDate,
                lte: endDate
            },
            deletedAt: null
        },
        include: {
            application: {
                include: {
                    candidate: true,
                    position: true
                }
            },
            interviewStep: {
                include: {
                    interviewType: true
                }
            }
        },
        orderBy: { interviewDate: 'asc' }
    });

    return interviews;
};
