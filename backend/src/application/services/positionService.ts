import { Position } from '../../domain/models/Position';
import { PrismaClient, PositionStatus, EmploymentType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { NotFoundError, ForbiddenError, ValidationError } from '../../middleware/errorHandler';
import { validateSalaryRange, validateEnum } from '../validator';

const prisma = new PrismaClient();

interface CreatePositionData {
    companyId: number;
    interviewFlowId: number;
    hiringManagerId?: number;
    title: string;
    description?: string;
    status?: PositionStatus;
    isVisible?: boolean;
    location?: string;
    jobDescription?: string;
    requirements?: string;
    responsibilities?: string;
    salaryMin?: number;
    salaryMax?: number;
    employmentType?: EmploymentType;
    benefits?: string;
    companyDescription?: string;
    applicationDeadline?: Date;
    contactInfo?: string;
}

/**
 * Create a new position
 */
export const createPosition = async (data: CreatePositionData): Promise<Position> => {
    // Validate required fields
    if (!data.title || data.title.trim().length === 0) {
        throw new ValidationError('Position title is required');
    }
    if (data.title.length > 255) {
        throw new ValidationError('Position title must be 255 characters or less');
    }

    // Validate salary range if provided
    if (data.salaryMin !== undefined || data.salaryMax !== undefined) {
        validateSalaryRange(data.salaryMin, data.salaryMax);
    }

    // Validate status enum if provided
    if (data.status) {
        validateEnum(data.status, PositionStatus, 'status');
    }

    // Validate employment type if provided
    if (data.employmentType) {
        validateEnum(data.employmentType, EmploymentType, 'employment type');
    }

    // Check if company exists
    const company = await prisma.company.findUnique({
        where: { id: data.companyId, deletedAt: null }
    });
    if (!company) {
        throw new NotFoundError('Company not found');
    }

    // Check if interview flow exists
    const flow = await prisma.interviewFlow.findUnique({
        where: { id: data.interviewFlowId, deletedAt: null }
    });
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    // Check if hiring manager exists (if provided)
    if (data.hiringManagerId) {
        const manager = await prisma.employee.findUnique({
            where: { id: data.hiringManagerId, deletedAt: null }
        });
        if (!manager) {
            throw new NotFoundError('Hiring manager not found');
        }
        if (manager.companyId !== data.companyId) {
            throw new ValidationError('Hiring manager must belong to the same company');
        }
    }

    const position = new Position(data);
    const result = await position.save();
    return new Position(result);
};

/**
 * Get position by ID
 */
export const getPositionById = async (id: number, includeDeleted: boolean = false): Promise<Position> => {
    const position = await Position.findOne(id, includeDeleted);
    if (!position) {
        throw new NotFoundError('Position not found');
    }
    return position;
};

/**
 * Get positions by company
 */
export const getPositionsByCompany = async (
    companyId: number,
    filters?: {
        status?: PositionStatus;
        isVisible?: boolean;
        employmentType?: EmploymentType;
    },
    includeDeleted: boolean = false
): Promise<Position[]> => {
    const where: any = {
        companyId,
        ...(includeDeleted ? {} : { deletedAt: null })
    };

    if (filters?.status) {
        where.status = filters.status;
    }

    if (filters?.isVisible !== undefined) {
        where.isVisible = filters.isVisible;
    }

    if (filters?.employmentType) {
        where.employmentType = filters.employmentType;
    }

    const positions = await prisma.position.findMany({
        where,
        orderBy: { createdAt: 'desc' }
    });

    return positions.map(p => new Position(p));
};

/**
 * Get public positions (visible and open)
 */
export const getPublicPositions = async (filters?: {
    location?: string;
    employmentType?: EmploymentType;
}): Promise<Position[]> => {
    const where: any = {
        isVisible: true,
        status: 'OPEN',
        deletedAt: null
    };

    if (filters?.location) {
        where.location = {
            contains: filters.location,
            mode: 'insensitive'
        };
    }

    if (filters?.employmentType) {
        where.employmentType = filters.employmentType;
    }

    const positions = await prisma.position.findMany({
        where,
        include: {
            company: {
                select: {
                    id: true,
                    name: true
                }
            }
        },
        orderBy: { createdAt: 'desc' }
    });

    return positions.map(p => new Position(p));
};

/**
 * Update position
 */
export const updatePosition = async (id: number, data: Partial<CreatePositionData>): Promise<Position> => {
    const position = await Position.findOne(id, false);
    if (!position) {
        throw new NotFoundError('Position not found');
    }

    // Validate title if provided
    if (data.title !== undefined) {
        if (data.title.trim().length === 0) {
            throw new ValidationError('Position title cannot be empty');
        }
        if (data.title.length > 255) {
            throw new ValidationError('Position title must be 255 characters or less');
        }
        position.title = data.title;
    }

    // Validate and update salary range
    if (data.salaryMin !== undefined || data.salaryMax !== undefined) {
        const newMin = data.salaryMin !== undefined ? data.salaryMin : position.salaryMin;
        const newMax = data.salaryMax !== undefined ? data.salaryMax : position.salaryMax;
        validateSalaryRange(newMin, newMax);
        
        if (data.salaryMin !== undefined) position.salaryMin = new Decimal(data.salaryMin);
        if (data.salaryMax !== undefined) position.salaryMax = new Decimal(data.salaryMax);
    }

    // Update other fields
    if (data.description !== undefined) position.description = data.description;
    if (data.status !== undefined) {
        validateEnum(data.status, PositionStatus, 'status');
        position.status = data.status;
    }
    if (data.isVisible !== undefined) position.isVisible = data.isVisible;
    if (data.location !== undefined) position.location = data.location;
    if (data.jobDescription !== undefined) position.jobDescription = data.jobDescription;
    if (data.requirements !== undefined) position.requirements = data.requirements;
    if (data.responsibilities !== undefined) position.responsibilities = data.responsibilities;
    if (data.employmentType !== undefined) {
        if (data.employmentType) {
            validateEnum(data.employmentType, EmploymentType, 'employment type');
        }
        position.employmentType = data.employmentType;
    }
    if (data.benefits !== undefined) position.benefits = data.benefits;
    if (data.companyDescription !== undefined) position.companyDescription = data.companyDescription;
    if (data.applicationDeadline !== undefined) position.applicationDeadline = data.applicationDeadline;
    if (data.contactInfo !== undefined) position.contactInfo = data.contactInfo;

    // Validate hiring manager if provided
    if (data.hiringManagerId !== undefined) {
        if (data.hiringManagerId) {
            const manager = await prisma.employee.findUnique({
                where: { id: data.hiringManagerId, deletedAt: null }
            });
            if (!manager) {
                throw new NotFoundError('Hiring manager not found');
            }
            if (manager.companyId !== position.companyId) {
                throw new ValidationError('Hiring manager must belong to the same company');
            }
        }
        position.hiringManagerId = data.hiringManagerId;
    }

    const result = await position.save();
    return new Position(result);
};

/**
 * Update position status
 */
export const updatePositionStatus = async (id: number, status: PositionStatus): Promise<Position> => {
    validateEnum(status, PositionStatus, 'status');
    return await updatePosition(id, { status });
};

/**
 * Soft delete position
 * Can only delete if all applications are in closed status
 */
export const softDeletePosition = async (id: number): Promise<void> => {
    const position = await Position.findOne(id, false);
    if (!position) {
        throw new NotFoundError('Position not found');
    }

    // Check if can be deleted
    const canDelete = await canDeletePosition(id);
    if (!canDelete) {
        throw new ForbiddenError(
            'Cannot delete position with non-closed applications. ' +
            'All applications must be in ACCEPTED, REJECTED, or WITHDRAWN status.'
        );
    }

    await position.softDelete();
};

/**
 * Check if position can be deleted
 * Position can only be deleted if all applications are in closed status
 */
export const canDeletePosition = async (id: number): Promise<boolean> => {
    const openApplications = await prisma.application.count({
        where: {
            positionId: id,
            status: {
                in: ['PENDING', 'REVIEWING', 'INTERVIEWING', 'OFFER_EXTENDED']
            },
            deletedAt: null
        }
    });

    return openApplications === 0;
};

/**
 * Get position with all applications
 */
export const getPositionWithApplications = async (id: number) => {
    const position = await prisma.position.findUnique({
        where: { id, deletedAt: null },
        include: {
            company: true,
            interviewFlow: {
                include: {
                    steps: {
                        include: {
                            interviewType: true
                        },
                        orderBy: { orderIndex: 'asc' }
                    }
                }
            },
            hiringManager: true,
            applications: {
                where: { deletedAt: null },
                include: {
                    candidate: true,
                    recruiter: true,
                    interviews: {
                        where: { deletedAt: null },
                        include: {
                            interviewStep: {
                                include: {
                                    interviewType: true
                                }
                            },
                            interviewer: true
                        }
                    }
                },
                orderBy: { applicationDate: 'desc' }
            }
        }
    });

    if (!position) {
        throw new NotFoundError('Position not found');
    }

    return position;
};

/**
 * Get position statistics
 */
export const getPositionStatistics = async (id: number) => {
    const position = await Position.findOne(id, false);
    if (!position) {
        throw new NotFoundError('Position not found');
    }

    const stats = await prisma.application.groupBy({
        by: ['status'],
        where: {
            positionId: id,
            deletedAt: null
        },
        _count: true
    });

    const totalApplications = await prisma.application.count({
        where: { positionId: id, deletedAt: null }
    });

    return {
        position,
        totalApplications,
        applicationsByStatus: stats.reduce((acc, curr) => {
            acc[curr.status] = curr._count;
            return acc;
        }, {} as Record<string, number>)
    };
};
