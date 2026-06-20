import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class InterviewFlow {
    id?: number;
    description: string;
    createdAt?: Date;
    updatedAt?: Date;
    deletedAt?: Date | null;

    constructor(data: any) {
        this.id = data.id;
        this.description = data.description;
        this.createdAt = data.createdAt;
        this.updatedAt = data.updatedAt;
        this.deletedAt = data.deletedAt;
    }

    async save() {
        const flowData: any = {
            description: this.description
        };

        if (this.id) {
            // Update existing flow
            return await prisma.interviewFlow.update({
                where: { id: this.id },
                data: flowData
            });
        } else {
            // Create new flow
            return await prisma.interviewFlow.create({
                data: flowData
            });
        }
    }

    static async findOne(id: number, includeDeleted: boolean = false, includeSteps: boolean = false): Promise<any | null> {
        const data = await prisma.interviewFlow.findUnique({
            where: { 
                id,
                ...(includeDeleted ? {} : { deletedAt: null })
            },
            include: includeSteps ? {
                steps: {
                    include: {
                        interviewType: true
                    },
                    orderBy: { orderIndex: 'asc' }
                }
            } : undefined
        });
        if (!data) return null;
        return includeSteps ? data : new InterviewFlow(data);
    }

    static async findAll(includeDeleted: boolean = false, includeSteps: boolean = false): Promise<any[]> {
        const flows = await prisma.interviewFlow.findMany({
            where: includeDeleted ? {} : { deletedAt: null },
            include: includeSteps ? {
                steps: {
                    include: {
                        interviewType: true
                    },
                    orderBy: { orderIndex: 'asc' }
                }
            } : undefined,
            orderBy: { createdAt: 'desc' }
        });
        return includeSteps ? flows : flows.map(f => new InterviewFlow(f));
    }

    async softDelete(): Promise<void> {
        if (!this.id) throw new Error('Cannot delete unsaved interview flow');
        await prisma.interviewFlow.update({
            where: { id: this.id },
            data: { deletedAt: new Date() }
        });
    }

    async restore(): Promise<void> {
        if (!this.id) throw new Error('Cannot restore unsaved interview flow');
        await prisma.interviewFlow.update({
            where: { id: this.id },
            data: { deletedAt: null }
        });
    }
}
