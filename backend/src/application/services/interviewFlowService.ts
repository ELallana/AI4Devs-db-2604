import { InterviewFlow } from '../../domain/models/InterviewFlow';
import { InterviewStep } from '../../domain/models/InterviewStep';
import { PrismaClient } from '@prisma/client';
import { NotFoundError, ForbiddenError, ValidationError } from '../../middleware/errorHandler';

const prisma = new PrismaClient();

interface CreateInterviewFlowData {
    description: string;
    steps?: Array<{
        interviewTypeId: number;
        name: string;
        orderIndex: number;
    }>;
}

/**
 * Create a new interview flow
 */
export const createInterviewFlow = async (data: CreateInterviewFlowData): Promise<any> => {
    if (!data.description || data.description.trim().length === 0) {
        throw new ValidationError('Interview flow description is required');
    }
    if (data.description.length > 500) {
        throw new ValidationError('Interview flow description must be 500 characters or less');
    }

    // Create flow
    const flow = new InterviewFlow({ description: data.description });
    const savedFlow = await flow.save();

    // Create steps if provided
    if (data.steps && data.steps.length > 0) {
        for (const stepData of data.steps) {
            // Validate interview type exists
            const typeExists = await prisma.interviewType.findUnique({
                where: { id: stepData.interviewTypeId }
            });
            if (!typeExists) {
                throw new NotFoundError(`Interview type with ID ${stepData.interviewTypeId} not found`);
            }

            const step = new InterviewStep({
                interviewFlowId: savedFlow.id,
                ...stepData
            });
            await step.save();
        }
    }

    // Return flow with steps
    return await InterviewFlow.findOne(savedFlow.id, false, true);
};

/**
 * Get interview flow by ID
 */
export const getInterviewFlowById = async (
    id: number,
    includeSteps: boolean = true,
    includeDeleted: boolean = false
): Promise<any> => {
    const flow = await InterviewFlow.findOne(id, includeDeleted, includeSteps);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }
    return flow;
};

/**
 * Get all interview flows
 */
export const getAllInterviewFlows = async (
    includeSteps: boolean = false,
    includeDeleted: boolean = false
): Promise<any[]> => {
    return await InterviewFlow.findAll(includeDeleted, includeSteps);
};

/**
 * Update interview flow
 */
export const updateInterviewFlow = async (
    id: number,
    data: { description?: string }
): Promise<InterviewFlow> => {
    const flow = await InterviewFlow.findOne(id, false, false);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    if (data.description !== undefined) {
        if (data.description.trim().length === 0) {
            throw new ValidationError('Interview flow description cannot be empty');
        }
        if (data.description.length > 500) {
            throw new ValidationError('Interview flow description must be 500 characters or less');
        }
        flow.description = data.description;
    }

    const result = await flow.save();
    return new InterviewFlow(result);
};

/**
 * Soft delete interview flow
 * Can only delete if not used by any positions
 */
export const softDeleteInterviewFlow = async (id: number): Promise<void> => {
    const flow = await InterviewFlow.findOne(id, false, false);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    // Check if can be deleted
    const canDelete = await canDeleteFlow(id);
    if (!canDelete) {
        throw new ForbiddenError(
            'Cannot delete interview flow that is used by active positions. ' +
            'Please remove or reassign the positions first.'
        );
    }

    await flow.softDelete();
};

/**
 * Restore soft-deleted interview flow
 */
export const restoreInterviewFlow = async (id: number): Promise<void> => {
    const flow = await InterviewFlow.findOne(id, true, false);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    if (!flow.deletedAt) {
        throw new ValidationError('Interview flow is not deleted');
    }

    await flow.restore();
};

/**
 * Check if interview flow can be deleted
 */
export const canDeleteFlow = async (id: number): Promise<boolean> => {
    const usageCount = await prisma.position.count({
        where: {
            interviewFlowId: id,
            deletedAt: null
        }
    });

    return usageCount === 0;
};

/**
 * Clone an interview flow (with all its steps)
 */
export const cloneInterviewFlow = async (
    id: number,
    newDescription: string
): Promise<any> => {
    if (!newDescription || newDescription.trim().length === 0) {
        throw new ValidationError('New description is required for cloned flow');
    }

    const originalFlow = await InterviewFlow.findOne(id, false, true);
    if (!originalFlow) {
        throw new NotFoundError('Interview flow not found');
    }

    // Create new flow
    const newFlow = new InterviewFlow({ description: newDescription });
    const savedFlow = await newFlow.save();

    // Copy all steps
    if (originalFlow.steps && originalFlow.steps.length > 0) {
        for (const originalStep of originalFlow.steps) {
            const newStep = new InterviewStep({
                interviewFlowId: savedFlow.id,
                interviewTypeId: originalStep.interviewTypeId,
                name: originalStep.name,
                orderIndex: originalStep.orderIndex
            });
            await newStep.save();
        }
    }

    // Return new flow with steps
    return await InterviewFlow.findOne(savedFlow.id, false, true);
};

/**
 * Add a step to an interview flow
 */
export const addStepToFlow = async (
    flowId: number,
    stepData: { interviewTypeId: number; name: string; orderIndex: number }
): Promise<InterviewStep> => {
    const flow = await InterviewFlow.findOne(flowId, false, false);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    // Validate interview type exists
    const typeExists = await prisma.interviewType.findUnique({
        where: { id: stepData.interviewTypeId }
    });
    if (!typeExists) {
        throw new NotFoundError('Interview type not found');
    }

    const step = new InterviewStep({
        interviewFlowId: flowId,
        ...stepData
    });

    const result = await step.save();
    return new InterviewStep(result);
};

/**
 * Remove a step from an interview flow
 */
export const removeStepFromFlow = async (stepId: number): Promise<void> => {
    const step = await InterviewStep.findOne(stepId);
    if (!step) {
        throw new NotFoundError('Interview step not found');
    }

    // Check if step is used in any interviews
    const usageCount = await prisma.interview.count({
        where: { interviewStepId: stepId }
    });

    if (usageCount > 0) {
        throw new ForbiddenError(
            'Cannot delete interview step that has been used in interviews'
        );
    }

    await step.delete();
};

/**
 * Reorder steps in an interview flow
 */
export const reorderSteps = async (
    flowId: number,
    stepIdsInOrder: number[]
): Promise<void> => {
    const flow = await InterviewFlow.findOne(flowId, false, true);
    if (!flow) {
        throw new NotFoundError('Interview flow not found');
    }

    // Verify all step IDs belong to this flow
    const flowSteps = await InterviewStep.findByFlow(flowId);
    const flowStepIds = flowSteps.map(s => s.id);

    for (const stepId of stepIdsInOrder) {
        if (!flowStepIds.includes(stepId)) {
            throw new ValidationError(`Step ${stepId} does not belong to this flow`);
        }
    }

    // Update order index for each step
    for (let i = 0; i < stepIdsInOrder.length; i++) {
        await prisma.interviewStep.update({
            where: { id: stepIdsInOrder[i] },
            data: { orderIndex: i + 1 }
        });
    }
};
