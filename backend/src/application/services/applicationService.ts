import { Application } from '../../domain/models/Application';
import { PrismaClient, ApplicationStatus } from '@prisma/client';
import { NotFoundError, ForbiddenError, ValidationError } from '../../middleware/errorHandler';
import { validateEnum } from '../validator';

const prisma = new PrismaClient();

// Valid status transitions
const VALID_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
    PENDING: ['REVIEWING', 'REJECTED', 'WITHDRAWN'],
    REVIEWING: ['INTERVIEWING', 'REJECTED', 'WITHDRAWN'],
    INTERVIEWING: ['OFFER_EXTENDED', 'REJECTED', 'WITHDRAWN'],
    OFFER_EXTENDED: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'],
    ACCEPTED: [],  // Terminal state
    REJECTED: [],  // Terminal state
    WITHDRAWN: [], // Terminal state
};

interface CreateApplicationData {
    positionId: number;
    candidateId: number;
    recruiterId?: number;
    applicationDate?: Date;
    status?: ApplicationStatus;
    notes?: string;
}

/**
 * Create a new application
 */
export const createApplication = async (data: CreateApplicationData): Promise<Application> => {
    // Validate position exists and is OPEN
    const position = await prisma.position.findUnique({
        where: { id: data.positionId, deletedAt: null }
    });
    if (!position) {
        throw new NotFoundError('Position not found');
    }
    if (position.status !== 'OPEN') {
        throw new ForbiddenError('Cannot apply to a position that is not open');
    }

    // Validate candidate exists
    const candidate = await prisma.candidate.findUnique({
        where: { id: data.candidateId, deletedAt: null }
    });
    if (!candidate) {
        throw new NotFoundError('Candidate not found');
    }

    // Validate recruiter if provided
    if (data.recruiterId) {
        const recruiter = await prisma.employee.findUnique({
            where: { id: data.recruiterId, deletedAt: null }
        });
        if (!recruiter) {
            throw new NotFoundError('Recruiter not found');
        }
        if (recruiter.companyId !== position.companyId) {
            throw new ValidationError('Recruiter must belong to the same company as the position');
        }
    }

    // Validate status if provided
    if (data.status) {
        validateEnum(data.status, ApplicationStatus, 'status');
    }

    const application = new Application(data);
    const result = await application.save();
    return new Application(result);
};

/**
 * Get application by ID
 */
export const getApplicationById = async (id: number, includeDeleted: boolean = false): Promise<Application> => {
    const application = await Application.findOne(id, includeDeleted);
    if (!application) {
        throw new NotFoundError('Application not found');
    }
    return application;
};

/**
 * Get applications by position
 */
export const getApplicationsByPosition = async (
    positionId: number,
    filters?: { status?: ApplicationStatus },
    includeDeleted: boolean = false
): Promise<Application[]> => {
    const where: any = {
        positionId,
        ...(includeDeleted ? {} : { deletedAt: null })
    };

    if (filters?.status) {
        where.status = filters.status;
    }

    const applications = await prisma.application.findMany({
        where,
        include: {
            candidate: true,
            recruiter: true
        },
        orderBy: { applicationDate: 'desc' }
    });

    return applications.map(a => new Application(a));
};

/**
 * Get applications by candidate
 */
export const getApplicationsByCandidate = async (
    candidateId: number,
    includeDeleted: boolean = false
): Promise<Application[]> => {
    return await Application.findByCandidate(candidateId, includeDeleted);
};

/**
 * Update application
 */
export const updateApplication = async (
    id: number,
    data: { recruiterId?: number; notes?: string }
): Promise<Application> => {
    const application = await Application.findOne(id, false);
    if (!application) {
        throw new NotFoundError('Application not found');
    }

    // Validate recruiter if provided
    if (data.recruiterId !== undefined) {
        if (data.recruiterId) {
            const recruiter = await prisma.employee.findUnique({
                where: { id: data.recruiterId, deletedAt: null }
            });
            if (!recruiter) {
                throw new NotFoundError('Recruiter not found');
            }
            
            // Get position to check company
            const position = await prisma.position.findUnique({
                where: { id: application.positionId }
            });
            if (position && recruiter.companyId !== position.companyId) {
                throw new ValidationError('Recruiter must belong to the same company as the position');
            }
        }
        application.recruiterId = data.recruiterId;
    }

    if (data.notes !== undefined) {
        application.notes = data.notes;
    }

    const result = await application.save();
    return new Application(result);
};

/**
 * Update application status with validation
 */
export const updateApplicationStatus = async (
    id: number,
    newStatus: ApplicationStatus,
    notes?: string
): Promise<Application> => {
    const application = await Application.findOne(id, false);
    if (!application) {
        throw new NotFoundError('Application not found');
    }

    // Validate status enum
    validateEnum(newStatus, ApplicationStatus, 'status');

    // Validate status transition
    if (!validateStatusTransition(application.status, newStatus)) {
        throw new ForbiddenError(
            `Invalid status transition from ${application.status} to ${newStatus}. ` +
            `Valid transitions are: ${VALID_TRANSITIONS[application.status].join(', ') || 'none (terminal state)'}`
        );
    }

    await application.updateStatus(newStatus, notes);
    return application;
};

/**
 * Validate status transition
 */
export const validateStatusTransition = (
    currentStatus: ApplicationStatus,
    newStatus: ApplicationStatus
): boolean => {
    if (currentStatus === newStatus) {
        return true; // Same status is always valid
    }
    return VALID_TRANSITIONS[currentStatus].includes(newStatus);
};

/**
 * Soft delete application
 */
export const softDeleteApplication = async (id: number): Promise<void> => {
    const application = await Application.findOne(id, false);
    if (!application) {
        throw new NotFoundError('Application not found');
    }

    await application.softDelete();
};

/**
 * Get application with all interviews
 */
export const getApplicationWithInterviews = async (id: number) => {
    const application = await prisma.application.findUnique({
        where: { id, deletedAt: null },
        include: {
            position: {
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
                    }
                }
            },
            candidate: {
                include: {
                    educations: true,
                    workExperiences: true,
                    resumes: true
                }
            },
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
                },
                orderBy: { interviewDate: 'asc' }
            }
        }
    });

    if (!application) {
        throw new NotFoundError('Application not found');
    }

    return application;
};

/**
 * Bulk update application statuses
 */
export const bulkUpdateStatus = async (
    applicationIds: number[],
    newStatus: ApplicationStatus,
    notes?: string
): Promise<void> => {
    // Validate status enum
    validateEnum(newStatus, ApplicationStatus, 'status');

    // Validate all applications exist and transitions are valid
    for (const id of applicationIds) {
        const application = await Application.findOne(id, false);
        if (!application) {
            throw new NotFoundError(`Application ${id} not found`);
        }

        if (!validateStatusTransition(application.status, newStatus)) {
            throw new ForbiddenError(
                `Invalid status transition for application ${id} from ${application.status} to ${newStatus}`
            );
        }
    }

    // Update all applications
    await prisma.application.updateMany({
        where: {
            id: { in: applicationIds },
            deletedAt: null
        },
        data: {
            status: newStatus,
            ...(notes && { notes })
        }
    });
};

/**
 * Get application statistics by status
 */
export const getApplicationStatistics = async (filters?: {
    positionId?: number;
    candidateId?: number;
    recruiterId?: number;
}) => {
    const where: any = { deletedAt: null };

    if (filters?.positionId) where.positionId = filters.positionId;
    if (filters?.candidateId) where.candidateId = filters.candidateId;
    if (filters?.recruiterId) where.recruiterId = filters.recruiterId;

    const stats = await prisma.application.groupBy({
        by: ['status'],
        where,
        _count: true
    });

    const total = await prisma.application.count({ where });

    return {
        total,
        byStatus: stats.reduce((acc, curr) => {
            acc[curr.status] = curr._count;
            return acc;
        }, {} as Record<string, number>)
    };
};
