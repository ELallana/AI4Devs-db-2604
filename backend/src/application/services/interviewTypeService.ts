import { InterviewType } from '../../domain/models/InterviewType';
import { PrismaClient } from '@prisma/client';
import { NotFoundError, ConflictError, ForbiddenError, ValidationError } from '../../middleware/errorHandler';

const prisma = new PrismaClient();

interface CreateInterviewTypeData {
    name: string;
    description?: string;
}

/**
 * Create a new interview type
 */
export const createInterviewType = async (data: CreateInterviewTypeData): Promise<InterviewType> => {
    if (!data.name || data.name.trim().length === 0) {
        throw new ValidationError('Interview type name is required');
    }
    if (data.name.length > 100) {
        throw new ValidationError('Interview type name must be 100 characters or less');
    }

    // Check if name already exists
    const existing = await InterviewType.findByName(data.name);
    if (existing) {
        throw new ConflictError('An interview type with this name already exists');
    }

    const interviewType = new InterviewType(data);
    const result = await interviewType.save();
    return new InterviewType(result);
};

/**
 * Get interview type by ID
 */
export const getInterviewTypeById = async (id: number): Promise<InterviewType> => {
    const interviewType = await InterviewType.findOne(id);
    if (!interviewType) {
        throw new NotFoundError('Interview type not found');
    }
    return interviewType;
};

/**
 * Get all interview types
 */
export const getAllInterviewTypes = async (): Promise<InterviewType[]> => {
    return await InterviewType.findAll();
};

/**
 * Update interview type
 */
export const updateInterviewType = async (
    id: number,
    data: { name?: string; description?: string }
): Promise<InterviewType> => {
    const interviewType = await InterviewType.findOne(id);
    if (!interviewType) {
        throw new NotFoundError('Interview type not found');
    }

    if (data.name !== undefined) {
        if (data.name.trim().length === 0) {
            throw new ValidationError('Interview type name cannot be empty');
        }
        if (data.name.length > 100) {
            throw new ValidationError('Interview type name must be 100 characters or less');
        }

        // Check if new name already exists (excluding current type)
        const existing = await prisma.interviewType.findFirst({
            where: {
                name: data.name,
                id: { not: id }
            }
        });
        if (existing) {
            throw new ConflictError('An interview type with this name already exists');
        }

        interviewType.name = data.name;
    }

    if (data.description !== undefined) {
        interviewType.description = data.description;
    }

    const result = await interviewType.save();
    return new InterviewType(result);
};

/**
 * Delete interview type (hard delete)
 * Can only delete if not used in any interview steps
 */
export const deleteInterviewType = async (id: number): Promise<void> => {
    const interviewType = await InterviewType.findOne(id);
    if (!interviewType) {
        throw new NotFoundError('Interview type not found');
    }

    // Check if can be deleted
    const canDelete = await canDeleteInterviewType(id);
    if (!canDelete) {
        throw new ForbiddenError(
            'Cannot delete interview type that is used in interview steps. ' +
            'Please remove or reassign the steps first.'
        );
    }

    await interviewType.delete();
};

/**
 * Check if interview type can be deleted
 * Returns false if the type is used in any interview steps
 */
export const canDeleteInterviewType = async (id: number): Promise<boolean> => {
    const usageCount = await prisma.interviewStep.count({
        where: { interviewTypeId: id }
    });

    return usageCount === 0;
};

/**
 * Get interview type usage statistics
 */
export const getInterviewTypeUsage = async (id: number) => {
    const interviewType = await InterviewType.findOne(id);
    if (!interviewType) {
        throw new NotFoundError('Interview type not found');
    }

    const stepCount = await prisma.interviewStep.count({
        where: { interviewTypeId: id }
    });

    const interviewCount = await prisma.interview.count({
        where: {
            interviewStep: {
                interviewTypeId: id
            }
        }
    });

    return {
        interviewType,
        usedInSteps: stepCount,
        totalInterviews: interviewCount
    };
};
