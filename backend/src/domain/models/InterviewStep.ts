import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class InterviewStep {
    id?: number;
    interviewFlowId: number;
    interviewTypeId: number;
    name: string;
    orderIndex: number;
    createdAt?: Date;
    updatedAt?: Date;

    constructor(data: any) {
        this.id = data.id;
        this.interviewFlowId = data.interviewFlowId;
        this.interviewTypeId = data.interviewTypeId;
        this.name = data.name;
        this.orderIndex = data.orderIndex;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
    }

    async save() {
        const stepData: any = {
            interviewFlowId: this.interviewFlowId,
            interviewTypeId: this.interviewTypeId,
            name: this.name,
            orderIndex: this.orderIndex
        };

        if (this.id) {
            // Update existing step
            return await prisma.interviewStep.update({
                where: { id: this.id },
                data: stepData
            });
        } else {
            // Create new step
            return await prisma.interviewStep.create({
                data: stepData
            });
        }
    }

    static async findOne(id: number): Promise<InterviewStep | null> {
        const data = await prisma.interviewStep.findUnique({
            where: { id }
        });
        if (!data) return null;
        return new InterviewStep(data);
    }

    static async findByFlow(flowId: number): Promise<InterviewStep[]> {
        const steps = await prisma.interviewStep.findMany({
            where: { interviewFlowId: flowId },
            orderBy: { orderIndex: 'asc' }
        });
        return steps.map(s => new InterviewStep(s));
    }

    async delete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved interview step');
        await prisma.interviewStep.delete({
            where: { id: this.id }
        });
    }
}
