import { Interview } from '../../domain/models/Interview';
import { PrismaClient, InterviewResult } from '@prisma/client';
import { NotFoundError, ForbiddenError, ValidationError } from '../../middleware/errorHandler';
import { validateScore, validateEnum } from '../validator';

const prisma = new PrismaClient();

interface CreateInterviewData {
    applicationId: number;
    interviewStepId: number;
    employeeId?: number;
    interviewDate: Date;
    result?: InterviewResult;
    score?: number;
    notes?: string;
}

/**
 * Schedule a new interview
 */
export const scheduleInterview = async (data: CreateInterviewData): Promise<Interview> => {
    // Validate application exists and is in INTERVIEWING status
    const application = await prisma.application.findUnique({
        where: { id: data.applicationId, deletedAt: null },
        include: { position: true }
    });
    if (!application) {
        throw new NotFoundError('Application not found');
    }

    if (!canScheduleInterview(application.status)) {
        throw new ForbiddenError(
            `Cannot schedule interview for application in ${application.status} status. ` +
            'Application must be in INTERVIEWING status.'
        );
    }

    // Validate interview step exists
    const step = await prisma.interviewStep.findUnique({
        where: { id: data.interviewStepId }
    });
    if (!step) {
        throw new NotFoundError('Interview step not found');
    }

    // Verify step belongs to the position's interview flow
    if (application.position.interviewFlowId !== step.interviewFlowId) {
        throw new ValidationError('Interview step does not belong to the position\'s interview flow');
    }

    // Validate interviewer if provided
    if (data.employeeId) {
        const interviewer = await prisma.employee.findUnique({
            where: { id: data.employeeId, deletedAt: null }
        });
        if (!interviewer) {
            throw new NotFoundError('Interviewer not found');
        }
        if (!interviewer.isActive) {
            throw new ValidationError('Interviewer is not active');
        }
        if (interviewer.companyId !== application.position.companyId) {
            throw new ValidationError('Interviewer must belong to the same company as the position');
        }
    }

    // Validate result if provided
    if (data.result) {
        validateEnum(data.result, InterviewResult, 'result');
    }

    // Validate score if provided
    if (data.score !== undefined && data.score !== null) {
        validateScore(data.score);
    }

    // Validate interview date
    if (data.interviewDate < application.applicationDate) {
        throw new ValidationError('Interview date cannot be before application date');
    }

    const interview = new Interview(data);
    const result = await interview.save();
    return new Interview(result);
};

/**
 * Get interview by ID
 */
export const getInterviewById = async (id: number, includeDeleted: boolean = false): Promise<Interview> => {
    const interview = await Interview.findOne(id, includeDeleted);
    if (!interview) {
        throw new NotFoundError('Interview not found');
    }
    return interview;
};

/**
 * Get interviews by application
 */
export const getInterviewsByApplication = async (
    applicationId: number,
    includeDeleted: boolean = false
): Promise<Interview[]> => {
    return await Interview.findByApplication(applicationId, includeDeleted);
};

/**
 * Get interviews by employee (interviewer)
 */
export const getInterviewsByEmployee = async (
    employeeId: number,
    dateRange?: { start: Date; end: Date },
    includeDeleted: boolean = false
): Promise<Interview[]> => {
    if (dateRange) {
        const interviews = await prisma.interview.findMany({
            where: {
                employeeId,
                interviewDate: {
                    gte: dateRange.start,
                    lte: dateRange.end
                },
                ...(includeDeleted ? {} : { deletedAt: null })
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
        return interviews.map(i => new Interview(i));
    }

    return await Interview.findByEmployee(employeeId, includeDeleted);
};

/**
 * Update interview
 */
export const updateInterview = async (
    id: number,
    data: {
        employeeId?: number;
        interviewDate?: Date;
        notes?: string;
    }
): Promise<Interview> => {
    const interview = await Interview.findOne(id, false);
    if (!interview) {
        throw new NotFoundError('Interview not found');
    }

    // Get application to validate against
    const application = await prisma.application.findUnique({
        where: { id: interview.applicationId },
        include: { position: true }
    });

    // Validate interviewer if provided
    if (data.employeeId !== undefined) {
        if (data.employeeId) {
            const interviewer = await prisma.employee.findUnique({
                where: { id: data.employeeId, deletedAt: null }
            });
            if (!interviewer) {
                throw new NotFoundError('Interviewer not found');
            }
            if (!interviewer.isActive) {
                throw new ValidationError('Interviewer is not active');
            }
            if (application && interviewer.companyId !== application.position.companyId) {
                throw new ValidationError('Interviewer must belong to the same company as the position');
            }
        }
        interview.employeeId = data.employeeId;
    }

    // Validate interview date if provided
    if (data.interviewDate !== undefined) {
        if (application && data.interviewDate < application.applicationDate) {
            throw new ValidationError('Interview date cannot be before application date');
        }
        interview.interviewDate = data.interviewDate;
    }

    if (data.notes !== undefined) {
        interview.notes = data.notes;
    }

    const result = await interview.save();
    return new Interview(result);
};

/**
 * Update interview result and score
 */
export const updateInterviewResult = async (
    id: number,
    result: InterviewResult,
    score?: number | null,
    notes?: string | null
): Promise<Interview> => {
    const interview = await Interview.findOne(id, false);
    if (!interview) {
        throw new NotFoundError('Interview not found');
    }

    // Validate result enum
    validateEnum(result, InterviewResult, 'result');

    // Validate score if provided
    if (score !== undefined && score !== null) {
        validateScore(score);
    }

    await interview.updateResult(result, score, notes);
    return interview;
};

/**
 * Soft delete interview
 */
export const softDeleteInterview = async (id: number): Promise<void> => {
    const interview = await Interview.findOne(id, false);
    if (!interview) {
        throw new NotFoundError('Interview not found');
    }

    await interview.softDelete();
};

/**
 * Check if interview can be scheduled for an application
 */
export const canScheduleInterview = (applicationStatus: string): boolean => {
    return applicationStatus === 'INTERVIEWING';
};

/**
 * Get interviewer's schedule (calendar view)
 */
export const getInterviewerSchedule = async (
    employeeId: number,
    date: Date
): Promise<any[]> => {
    // Get all interviews for the specified date
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const interviews = await prisma.interview.findMany({
        where: {
            employeeId,
            interviewDate: {
                gte: startOfDay,
                lte: endOfDay
            },
            deletedAt: null
        },
        include: {
            application: {
                include: {
                    candidate: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true
                        }
                    },
                    position: {
                        select: {
                            id: true,
                            title: true,
                            company: {
                                select: {
                                    id: true,
                                    name: true
                                }
                            }
                        }
                    }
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

/**
 * Get interview statistics
 */
export const getInterviewStatistics = async (filters?: {
    applicationId?: number;
    employeeId?: number;
    startDate?: Date;
    endDate?: Date;
}) => {
    const where: any = { deletedAt: null };

    if (filters?.applicationId) where.applicationId = filters.applicationId;
    if (filters?.employeeId) where.employeeId = filters.employeeId;
    
    if (filters?.startDate || filters?.endDate) {
        where.interviewDate = {};
        if (filters.startDate) where.interviewDate.gte = filters.startDate;
        if (filters.endDate) where.interviewDate.lte = filters.endDate;
    }

    const stats = await prisma.interview.groupBy({
        by: ['result'],
        where,
        _count: true,
        _avg: {
            score: true
        }
    });

    const total = await prisma.interview.count({ where });

    return {
        total,
        byResult: stats.reduce((acc, curr) => {
            acc[curr.result] = {
                count: curr._count,
                averageScore: curr._avg.score
            };
            return acc;
        }, {} as Record<string, { count: number; averageScore: number | null }>)
    };
};

/**
 * Get interview with full details
 */
export const getInterviewWithDetails = async (id: number) => {
    const interview = await prisma.interview.findUnique({
        where: { id, deletedAt: null },
        include: {
            application: {
                include: {
                    candidate: {
                        include: {
                            educations: true,
                            workExperiences: true,
                            resumes: true
                        }
                    },
                    position: {
                        include: {
                            company: true
                        }
                    },
                    recruiter: true
                }
            },
            interviewStep: {
                include: {
                    interviewType: true,
                    interviewFlow: true
                }
            },
            interviewer: true
        }
    });

    if (!interview) {
        throw new NotFoundError('Interview not found');
    }

    return interview;
};
