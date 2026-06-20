import { Company } from '../../domain/models/Company';
import { PrismaClient } from '@prisma/client';
import { NotFoundError, ConflictError, ForbiddenError } from '../../middleware/errorHandler';

const prisma = new PrismaClient();

/**
 * Create a new company
 */
export const createCompany = async (data: { name: string }): Promise<Company> => {
    if (!data.name || data.name.trim().length === 0) {
        throw new Error('Invalid name: Company name is required');
    }

    if (data.name.length > 255) {
        throw new Error('Invalid name: Company name must be 255 characters or less');
    }

    const company = new Company(data);
    const result = await company.save();
    return new Company(result);
};

/**
 * Get company by ID
 */
export const getCompanyById = async (id: number, includeDeleted: boolean = false): Promise<Company> => {
    const company = await Company.findOne(id, includeDeleted);
    if (!company) {
        throw new NotFoundError('Company not found');
    }
    return company;
};

/**
 * Get all companies
 */
export const getAllCompanies = async (includeDeleted: boolean = false): Promise<Company[]> => {
    return await Company.findAll(includeDeleted);
};

/**
 * Get company by name
 */
export const getCompanyByName = async (name: string): Promise<Company | null> => {
    return await Company.findByName(name);
};

/**
 * Update company
 */
export const updateCompany = async (id: number, data: { name?: string }): Promise<Company> => {
    const company = await Company.findOne(id, false);
    if (!company) {
        throw new NotFoundError('Company not found');
    }

    if (data.name) {
        if (data.name.trim().length === 0) {
            throw new Error('Invalid name: Company name cannot be empty');
        }
        if (data.name.length > 255) {
            throw new Error('Invalid name: Company name must be 255 characters or less');
        }
        company.name = data.name;
    }

    const result = await company.save();
    return new Company(result);
};

/**
 * Soft delete company
 * Checks if company has active employees or positions before deletion
 */
export const softDeleteCompany = async (id: number): Promise<void> => {
    const company = await Company.findOne(id, false);
    if (!company) {
        throw new NotFoundError('Company not found');
    }

    // Check if company can be deleted
    const canDelete = await canDeleteCompany(id);
    if (!canDelete) {
        throw new ForbiddenError(
            'Cannot delete company with active employees or positions. ' +
            'Please remove or reassign them first.'
        );
    }

    await company.softDelete();
};

/**
 * Restore soft-deleted company
 */
export const restoreCompany = async (id: number): Promise<void> => {
    const company = await Company.findOne(id, true);
    if (!company) {
        throw new NotFoundError('Company not found');
    }

    if (!company.deletedAt) {
        throw new Error('Company is not deleted');
    }

    await company.restore();
};

/**
 * Check if company can be deleted
 * Company can be deleted only if it has no active employees or positions
 */
export const canDeleteCompany = async (id: number): Promise<boolean> => {
    // Check for active employees
    const activeEmployees = await prisma.employee.count({
        where: {
            companyId: id,
            deletedAt: null
        }
    });

    if (activeEmployees > 0) {
        return false;
    }

    // Check for active positions
    const activePositions = await prisma.position.count({
        where: {
            companyId: id,
            deletedAt: null
        }
    });

    if (activePositions > 0) {
        return false;
    }

    return true;
};

/**
 * Get company with related data (employees and positions)
 */
export const getCompanyWithDetails = async (id: number) => {
    const companyData = await prisma.company.findUnique({
        where: { id, deletedAt: null },
        include: {
            employees: {
                where: { deletedAt: null },
                orderBy: { name: 'asc' }
            },
            positions: {
                where: { deletedAt: null },
                orderBy: { createdAt: 'desc' }
            }
        }
    });

    if (!companyData) {
        throw new NotFoundError('Company not found');
    }

    return companyData;
};
